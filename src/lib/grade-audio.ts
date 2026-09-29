// IELTS Speaking grading from a recording, via the Gemini API.
// Server-only — reads GEMINI_API_KEY.
//
// The difference from `lib/grade.ts` is the input: that file grades a
// transcript the browser's speech recognition produced, so it cannot score
// Pronunciation at all and no longer pretends to. Here the model *hears* the
// candidate — one call returns both a verbatim transcript and a band report in
// which Pronunciation is assessed from the audio itself. Shipping the audio
// turned out to be the better product, not a workaround: a client with no free
// speech-to-text can be graded at all, and one that has it is graded better.

import type { GradeResult, CriterionScore } from "@/lib/grade";
import { parseGradeJson } from "@/lib/grade";
import { geminiGenerate } from "@/lib/ai/gemini";
import {
  CALIBRATION,
  overallFromCriteria,
  rubricBlock,
  speakingCriteria,
  assertCompleteRubric,
  clampBandValue as clampBand,
} from "@/lib/ielts-rubric";

export interface SpeakingAudioInput {
  /** e.g. "Speaking Part 2". */
  taskType?: string;
  /** The cue card the candidate responded to. */
  prompt?: string;
  /** The recording, base64-encoded. */
  audioBase64: string;
  /** e.g. "audio/mp4" for the m4a both mobile platforms record. */
  mimeType: string;
}

export interface SpeakingAudioResult {
  /** What the model heard, verbatim. Empty-ish when the clip is silence. */
  transcript: string;
  grade: GradeResult;
}

/** Audio grading model — override with GEMINI_SPEAKING_MODEL. Must accept audio input. */
export function speakingModelId(): string {
  return (
    process.env.GEMINI_SPEAKING_MODEL ||
    process.env.GEMINI_GRADE_MODEL ||
    process.env.GEMINI_MODEL ||
    "gemini-3.5-flash-lite"
  );
}

/**
 * The longest recording the grader will listen to. The recorder stops at two
 * minutes; the extra thirty seconds is slack for container padding.
 */
export const MAX_SPEAKING_AUDIO_SECONDS = 150;

/** Gemini bills audio at a flat 32 tokens a second, whatever the bitrate. */
const AUDIO_TOKENS_PER_SECOND = 32;

/**
 * How long a recording is, as Gemini will bill it — asked of Gemini's own
 * `countTokens`, which is free.
 *
 * The byte cap alone does not bound the bill. Audio is billed by *duration*,
 * and 4MB of low-bitrate Opus is over an hour of it: a two-minute answer is
 * ~3,800 tokens, an hour is ~115,000, for the same one grade off the
 * allowance. Parsing duration ourselves would mean a parser per container, and
 * MediaRecorder's WebM famously omits it; the model's own count cannot
 * disagree with the invoice.
 */
export async function speakingAudioSeconds(input: {
  audioBase64: string;
  mimeType: string;
}): Promise<number> {
  const key = process.env.GEMINI_API_KEY;
  if (!key) throw new Error("GEMINI_API_KEY not configured");
  const res = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${speakingModelId()}:countTokens`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-goog-api-key": key },
      body: JSON.stringify({
        contents: [
          { parts: [{ inlineData: { mimeType: input.mimeType, data: input.audioBase64 } }] },
        ],
      }),
      signal: AbortSignal.timeout(10_000),
    },
  );
  if (!res.ok) {
    const t = await res.text();
    throw new Error(`Gemini countTokens ${res.status}: ${t.slice(0, 200)}`);
  }
  const data = (await res.json()) as { totalTokens?: unknown };
  const tokens = Number(data.totalTokens);
  if (!Number.isFinite(tokens) || tokens < 0) throw new Error("Gemini countTokens: no count");
  return tokens / AUDIO_TOKENS_PER_SECOND;
}

export async function gradeSpeakingAudio(
  input: SpeakingAudioInput,
): Promise<SpeakingAudioResult> {
  const key = process.env.GEMINI_API_KEY;
  if (!key) throw new Error("GEMINI_API_KEY not configured");

  const model = speakingModelId();
  // Hearing the candidate is exactly what makes Pronunciation assessable here.
  const criteria = speakingCriteria(true);

  const promptText = `You are a certified IELTS speaking examiner. Listen to the candidate's recorded answer and score it against the band descriptors given. Be evidence-based and concise.

${input.taskType ? `Task: ${input.taskType}\n` : ""}${input.prompt ? `Prompt:\n${input.prompt}\n` : ""}
Transcribe first, verbatim, fillers included ("um", repetitions, false starts); the transcript is your evidence for Fluency.
If the audio contains no intelligible English speech, return an empty transcript and band 0 throughout.

BAND DESCRIPTORS
${rubricBlock(criteria, "speaking")}

${CALIBRATION}
- Pronunciation is scored from the audio: intelligibility, individual sounds, word and sentence stress, intonation, chunking. A strong accent is not itself a low band — only loss of intelligibility is.
${
  input.prompt
    ? "- If the answer does not address the prompt, Fluency & Coherence is capped at 5 for failing to develop the topic asked.\n"
    : ""
}
Each comment must quote or name specific evidence from the answer — the actual word, error or feature — never a generic verdict.

JSON only (no markdown):
{"transcript":"","criteria":[${criteria
    .map((c) => `{"name":"${c}","band":0,"comment":""}`)
    .join(",")}],"summary":"","improvements":["","",""]}
Rules: comment <=30 words each; summary <=50 words; exactly 3 improvements, specific to this answer.`;

  // Thinking off for every model — see `lib/ai/gemini.ts`.
  const res = await geminiGenerate(
    model,
    {
      contents: [
        {
          parts: [
            { text: promptText },
            { inlineData: { mimeType: input.mimeType, data: input.audioBase64 } },
          ],
        },
      ],
      generationConfig: {
        responseMimeType: "application/json",
        // Same reproducibility argument as lib/grade.ts: one recording, one band.
        temperature: 0,
        // A two-minute answer transcribes to ~500 tokens; the report is ~700
        // more with evidence-carrying comments. The cap prevents runaway bills.
        maxOutputTokens: 2000,
      },
    },
    // Under the route's 60s `maxDuration` with the countTokens call in front:
    // a timeout throws where the route can hand the grade back, a platform
    // kill does not.
    { key, signal: AbortSignal.timeout(40_000) },
  );

  if (!res.ok) {
    const t = await res.text();
    throw new Error(`Gemini ${res.status}: ${t.slice(0, 200)}`);
  }

  const data = await res.json();
  const raw: string = data?.candidates?.[0]?.content?.parts?.[0]?.text ?? "";
  const parsed = parseGradeJson(raw);

  const scored: CriterionScore[] = (
    Array.isArray(parsed.criteria) ? parsed.criteria : []
  )
    .slice(0, criteria.length)
    .map((entry) => {
      const c = (entry ?? {}) as Record<string, unknown>;
      return {
        name: String(c.name ?? ""),
        band: clampBand(Number(c.band)),
        comment: String(c.comment ?? "").slice(0, 280),
      };
    });

  // See `assertCompleteRubric` — a partial rubric must not become a cached
  // "Band 0.0" the candidate can never get replaced.
  assertCompleteRubric(scored, criteria.length);

  return {
    transcript: String(parsed.transcript ?? "").slice(0, 6000),
    grade: {
      // Derived, not the model's own overall — see lib/ielts-rubric.ts.
      band: overallFromCriteria(scored.map((c) => c.band)),
      criteria: scored,
      summary: String(parsed.summary ?? "").slice(0, 500),
      improvements: (Array.isArray(parsed.improvements) ? parsed.improvements : [])
        .map((s) => String(s).slice(0, 200))
        .filter(Boolean)
        .slice(0, 3),
    },
  };
}
