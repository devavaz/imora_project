/**
 * The coach note, spoken. Same recipe as `scripts/tts/synth.mjs`, cut down to
 * one voice and made to run inside a request:
 *
 *   one clip per sentence  → synthesised in parallel (synth.mjs does one clip
 *                            per turn, in series). Measured 2026-09-19: a
 *                            3-sentence note takes ~7s this way, ~15s as a
 *                            single request, same audio tokens either way
 *   each clip checked      → speaking rate and length, before it is kept — the
 *                            Gemini TTS failure mode is a 200 with no audio, or
 *                            a clip cut short (see synth.mjs's retry loop)
 *   stitched with gaps     → 250ms lead-in, 350ms between sentences, 400ms tail,
 *                            the same spacing synth.mjs puts between turns
 *   uploaded to R2         → `coach/<day>/<random>.wav`, public, long-cached
 *
 * WAV, not MP3: Gemini returns raw 24kHz PCM and the server has no ffmpeg, so
 * the file is the PCM with a 44-byte header — ~48KB per second, about 1MB for
 * a 20-second note. It is made only when someone asks to hear it (and ahead of
 * time only for students who have listened before), so nobody downloads audio
 * they did not want.
 *
 * Cost: ~$0.006 per note on gemini-2.5-flash-preview-tts (614 audio tokens
 * for 25 seconds, measured). One per student per day at most.
 *
 * Server-only.
 */

import "server-only";

import { randomBytes } from "node:crypto";
import { PutObjectCommand } from "@aws-sdk/client-s3";
import { db } from "@/lib/db";
import { getR2Client, R2_BUCKET } from "@/lib/r2";
import { COACH_COLLECTION, coachDocId, type CoachNoteDoc } from "@/lib/ai/coach";

/** Same default as scripts/tts/synth.mjs; GEMINI_COACH_TTS_MODEL or GEMINI_TTS_MODEL override it. */
const DEFAULT_TTS_MODEL = "gemini-2.5-flash-preview-tts";

export function coachTtsModelId(): string {
  return (
    process.env.GEMINI_COACH_TTS_MODEL || process.env.GEMINI_TTS_MODEL || DEFAULT_TTS_MODEL
  );
}

/** A Gemini prebuilt voice. "Sulafat" is the one Google lists as warm. */
export function coachVoice(): string {
  return process.env.COACH_VOICE || "Sulafat";
}

const MAX_AUDIO_ATTEMPTS = 2;
const STALE_AUDIO_MS = 90_000;
const GAP_MS = 350;
const LEAD_MS = 250;
const TAIL_MS = 400;

// ── Pure pieces ────────────────────────────────────────────────────────────

/** Sentences to voice one by one. A fragment under four words joins the one before. */
export function splitSentences(text: string): string[] {
  const out: string[] = [];
  for (const raw of text.replace(/\s+/g, " ").trim().split(/(?<=[.!?])\s+/)) {
    const s = raw.trim();
    if (!s) continue;
    if (out.length > 0 && s.split(" ").length < 4) out[out.length - 1] += ` ${s}`;
    else out.push(s);
  }
  // Six requests at once is the most one note should ask of the TTS quota.
  while (out.length > 6) {
    const last = out.pop() as string;
    out[out.length - 1] += ` ${last}`;
  }
  return out;
}

/**
 * Is this clip the sentence, spoken? Checks length against word count: speech
 * runs ~2–3 words a second, so a clip far outside 0.8–5 is silence, a cut, or
 * the instruction read out as well.
 */
export function checkClip(pcmBytes: number, rate: number, sentence: string): string | null {
  const seconds = pcmBytes / 2 / rate;
  const words = sentence.split(/\s+/).filter(Boolean).length;
  if (seconds < 0.6) return `clip too short (${seconds.toFixed(1)}s)`;
  if (seconds > 30) return `clip too long (${seconds.toFixed(1)}s)`;
  const wps = words / seconds;
  if (wps < 0.8 || wps > 5) return `${wps.toFixed(1)} words/s for ${words} words`;
  return null;
}

function silence(ms: number, rate: number): Buffer {
  return Buffer.alloc(Math.round((ms / 1000) * rate) * 2);
}

/** 16-bit mono PCM clips → one PCM buffer with the lead, gaps and tail. */
export function stitch(clips: Buffer[], rate: number): Buffer {
  const parts: Buffer[] = [silence(LEAD_MS, rate)];
  clips.forEach((c, i) => {
    parts.push(c);
    parts.push(silence(i === clips.length - 1 ? TAIL_MS : GAP_MS, rate));
  });
  return Buffer.concat(parts);
}

/**
 * Where each sentence starts in the stitched file, in seconds.
 *
 * Free, and exact: `stitch` lays the clips down in order with known silences
 * between them, so the offsets are arithmetic on lengths this process already
 * has. The listening pages pay Whisper to recover timings from a finished
 * file (`scripts/bbc/align-timings.mjs`); here the file is being built, so
 * there is nothing to recover. Sentence-level is as fine as this needs to be
 * — the note is four sentences, not a transcript.
 */
export function sentenceMarks(clips: Buffer[], rate: number): number[] {
  const bytesFor = (ms: number) => Math.round((ms / 1000) * rate) * 2;
  const marks: number[] = [];
  let at = bytesFor(LEAD_MS);
  for (const c of clips) {
    marks.push(Math.round((at / 2 / rate) * 100) / 100);
    at += c.length + bytesFor(GAP_MS);
  }
  return marks;
}

/** Wrap 16-bit mono PCM in a WAV header. */
export function pcmToWav(pcm: Buffer, rate: number): Buffer {
  const h = Buffer.alloc(44);
  h.write("RIFF", 0);
  h.writeUInt32LE(36 + pcm.length, 4);
  h.write("WAVE", 8);
  h.write("fmt ", 12);
  h.writeUInt32LE(16, 16); // fmt chunk size
  h.writeUInt16LE(1, 20); // PCM
  h.writeUInt16LE(1, 22); // mono
  h.writeUInt32LE(rate, 24);
  h.writeUInt32LE(rate * 2, 28); // byte rate
  h.writeUInt16LE(2, 32); // block align
  h.writeUInt16LE(16, 34); // bits per sample
  h.write("data", 36);
  h.writeUInt32LE(pcm.length, 40);
  return Buffer.concat([h, pcm]);
}

// ── Gemini TTS ─────────────────────────────────────────────────────────────

interface Clip {
  pcm: Buffer;
  rate: number;
  tokens: number;
}

async function speakSentence(sentence: string, model: string, voice: string, key: string): Promise<Clip> {
  // Worded like synth.mjs's first prompt variant: the instruction steers the
  // delivery and "speak only the line" keeps it from being read out.
  const prompt = `Read the following line aloud as a warm, encouraging study coach talking to one student, at a clear and measured pace. Speak only the line, nothing else:\n\n${sentence}`;
  let last = "";
  for (let attempt = 1; attempt <= 3; attempt++) {
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-goog-api-key": key },
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }],
          generationConfig: {
            responseModalities: ["AUDIO"],
            speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: voice } } },
          },
        }),
        signal: AbortSignal.timeout(25_000),
      },
    );
    if (res.ok) {
      const data = (await res.json()) as {
        candidates?: { content?: { parts?: { inlineData?: { data?: string; mimeType?: string } }[] } }[];
        usageMetadata?: { candidatesTokenCount?: number };
      };
      const inline = data.candidates?.[0]?.content?.parts?.find((p) => p.inlineData?.data)?.inlineData;
      if (inline?.data) {
        const pcm = Buffer.from(inline.data, "base64");
        const rate = Number(/rate=(\d+)/.exec(inline.mimeType ?? "")?.[1] ?? 24000);
        const bad = checkClip(pcm.length, rate, sentence);
        if (!bad) return { pcm, rate, tokens: data.usageMetadata?.candidatesTokenCount ?? 0 };
        last = bad;
      } else {
        last = "no audio in reply";
      }
    } else {
      last = `${res.status}: ${(await res.text()).slice(0, 160)}`;
      if (![429, 500, 503].includes(res.status)) break;
    }
    await new Promise((r) => setTimeout(r, 1500 * attempt));
  }
  throw new Error(`TTS failed for a sentence — ${last}`);
}

export interface CoachAudio {
  wav: Buffer;
  seconds: number;
  /** The sentences as they were voiced, and where each one starts. */
  cues: { at: number; text: string }[];
  tokens: number;
  model: string;
  voice: string;
}

/** Voice the whole note. Throws when any sentence fails its check three times. */
export async function synthesizeCoachAudio(text: string): Promise<CoachAudio> {
  const key = process.env.GEMINI_API_KEY;
  if (!key) throw new Error("GEMINI_API_KEY not configured");
  const model = coachTtsModelId();
  const voice = coachVoice();
  const sentences = splitSentences(text);
  if (sentences.length === 0) throw new Error("nothing to say");

  const clips = await Promise.all(sentences.map((s) => speakSentence(s, model, voice, key)));
  const rate = clips[0].rate;
  if (clips.some((c) => c.rate !== rate)) throw new Error("clips came back at different sample rates");

  const pcms = clips.map((c) => c.pcm);
  const pcm = stitch(pcms, rate);
  // Paired here, from the same array in the same order, so a sentence and its
  // offset cannot drift apart later: the card highlights whichever line the
  // voice is on, and a mismatch would light the wrong one.
  const marks = sentenceMarks(pcms, rate);
  return {
    wav: pcmToWav(pcm, rate),
    seconds: Math.round((pcm.length / 2 / rate) * 10) / 10,
    cues: sentences.map((text, i) => ({ at: marks[i], text })),
    tokens: clips.reduce((n, c) => n + c.tokens, 0),
    model,
    voice,
  };
}

// ── Storage ────────────────────────────────────────────────────────────────

function publicUrl(key: string): string {
  const base = (process.env.NEXT_PUBLIC_R2_PUBLIC_URL ?? "").replace(/\/+$/, "");
  if (!base) throw new Error("NEXT_PUBLIC_R2_PUBLIC_URL is not set");
  return `${base}/${key}`;
}

export type CoachCue = { at: number; text: string };

export type CoachAudioResult =
  | { status: "ready"; url: string; seconds: number | null; cues: CoachCue[] | null }
  | { status: "pending" }
  | { status: "unavailable"; reason: "no-note" | "capped" | "failed" };

/**
 * The audio for today's note, making it if nobody has yet. One per student
 * per day: the first caller claims the job on the note's row, a second caller
 * meanwhile gets `pending` and asks again, and after `MAX_AUDIO_ATTEMPTS`
 * failures the day's answer is `capped`.
 */
export async function ensureCoachAudio(uid: string, day: string): Promise<CoachAudioResult> {
  const ref = db.collection(COACH_COLLECTION).doc(coachDocId(uid, day));
  const now = Date.now();

  type Claim =
    | { state: "ready"; url: string; seconds: number | null; cues: CoachCue[] | null }
    | { state: "pending" | "no-note" | "capped" }
    | { state: "claimed"; text: string; attempts: number };

  const claim = await db.runTransaction<Claim>(async (tx) => {
    const snap = await tx.get(ref);
    const d = snap.exists ? (snap.data() as CoachNoteDoc) : undefined;
    if (!d || d.status !== "ready" || !d.text) return { state: "no-note" };
    const a = d.audio;
    if (a?.status === "ready" && a.url)
      return { state: "ready", url: a.url, seconds: a.seconds ?? null, cues: a.cues ?? null };
    if (a?.status === "pending" && now - (a.claimedAt ?? 0) < STALE_AUDIO_MS) return { state: "pending" };
    const attempts = (a?.attempts ?? 0) + 1;
    if (attempts > MAX_AUDIO_ATTEMPTS) return { state: "capped" };
    tx.set(ref, { audio: { status: "pending", attempts, claimedAt: now } }, { merge: true });
    return { state: "claimed", text: d.text, attempts };
  });

  if (claim.state === "ready")
    return { status: "ready", url: claim.url, seconds: claim.seconds, cues: claim.cues };
  if (claim.state !== "claimed") {
    return claim.state === "pending"
      ? { status: "pending" }
      : { status: "unavailable", reason: claim.state };
  }

  try {
    const audio = await synthesizeCoachAudio(claim.text);
    const key = `coach/${day}/${randomBytes(12).toString("hex")}.wav`;
    await getR2Client().send(
      new PutObjectCommand({
        Bucket: R2_BUCKET,
        Key: key,
        Body: audio.wav,
        ContentType: "audio/wav",
        // The key is new every time, so the object never changes under it.
        CacheControl: "public, max-age=604800, immutable",
      }),
    );
    const url = publicUrl(key);
    await ref.set(
      {
        audio: {
          status: "ready",
          attempts: claim.attempts,
          claimedAt: now,
          url,
          key,
          seconds: audio.seconds,
          cues: audio.cues,
          tokens: audio.tokens,
          model: audio.model,
          voice: audio.voice,
        },
      },
      { merge: true },
    );
    return { status: "ready", url, seconds: audio.seconds, cues: audio.cues };
  } catch (e) {
    const error = e instanceof Error ? e.message : String(e);
    console.error("[coach] audio failed:", error);
    await ref
      .set(
        { audio: { status: "failed", attempts: claim.attempts, claimedAt: now, error: error.slice(0, 300) } },
        { merge: true },
      )
      .catch(() => {});
    return { status: "unavailable", reason: "failed" };
  }
}
