// IELTS Speaking grading from a recording, via the Gemini API.
// Server-only — reads GEMINI_API_KEY.
//
// The difference from `lib/grade.ts` is the input: that file grades a
// transcript the browser's speech recognition produced, so its Pronunciation
// band is an estimate and says so. Here the model *hears* the candidate —
// one call returns both a verbatim transcript and a band report in which
// Pronunciation is assessed from the audio itself. The mobile app is the
// consumer; a phone has no free speech-to-text, and shipping the audio turned
// out to be the better product, not a workaround.

import { clampBand } from "@/lib/ielts-bands";
import type { GradeResult } from "@/lib/grade";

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

const CRITERIA = [
  "Fluency & Coherence",
  "Lexical Resource",
  "Grammatical Range & Accuracy",
  "Pronunciation",
];

/** Audio grading model — override with GEMINI_SPEAKING_MODEL. Must accept audio input. */
export function speakingModelId(): string {
  return (
    process.env.GEMINI_SPEAKING_MODEL ||
    process.env.GEMINI_GRADE_MODEL ||
    process.env.GEMINI_MODEL ||
    "gemini-3.5-flash-lite"
  );
}

export async function gradeSpeakingAudio(
  input: SpeakingAudioInput,
): Promise<SpeakingAudioResult> {
  const key = process.env.GEMINI_API_KEY;
  if (!key) throw new Error("GEMINI_API_KEY not configured");

  const model = speakingModelId();

  const promptText = `IELTS speaking examiner. Listen to the candidate's recorded answer. Grade strictly on official band descriptors (0-9, 0.5 steps). Evidence-based, concise.

${input.taskType ? `Task: ${input.taskType}\n` : ""}${input.prompt ? `Prompt:\n${input.prompt}\n` : ""}
Criteria: ${CRITERIA.join("; ")}.
Pronunciation: assess from the audio — intelligibility, individual sounds, stress, intonation, chunking.
Transcribe first, verbatim, fillers included ("um", repetitions); the transcript is evidence for Fluency.
If the audio contains no intelligible English speech, return an empty transcript and band 0 throughout.

JSON only (no markdown):
{"transcript":"","band":0,"criteria":[${CRITERIA.map((c) => `{"name":"${c}","band":0,"comment":""}`).join(",")}],"summary":"","improvements":["","",""]}
Rules: comment <=25 words each; summary <=50 words; exactly 3 improvements, specific to this answer.`;

  const res = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-goog-api-key": key },
      body: JSON.stringify({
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
          temperature: 0.15,
          // A two-minute answer transcribes to ~500 tokens; the report is ~500
          // more. The cap prevents runaway bills, same as lib/grade.ts.
          maxOutputTokens: 1800,
          ...(model.includes("2.5") ? { thinkingConfig: { thinkingBudget: 0 } } : {}),
        },
      }),
    },
  );

  if (!res.ok) {
    const t = await res.text();
    throw new Error(`Gemini ${res.status}: ${t.slice(0, 200)}`);
  }

  const data = await res.json();
  const raw: string = data?.candidates?.[0]?.content?.parts?.[0]?.text ?? "";

  let parsed: SpeakingAudioResult["grade"] & { transcript?: string };
  try {
    parsed = JSON.parse(raw);
  } catch {
    const a = raw.indexOf("{");
    const b = raw.lastIndexOf("}");
    if (a === -1 || b === -1) throw new Error("Gemini returned no JSON");
    parsed = JSON.parse(raw.slice(a, b + 1));
  }

  return {
    transcript: String(parsed.transcript ?? "").slice(0, 6000),
    grade: {
      band: clampBand(Number(parsed.band)),
      criteria: (parsed.criteria ?? []).slice(0, 4).map((c) => ({
        name: String(c.name ?? ""),
        band: clampBand(Number(c.band)),
        comment: String(c.comment ?? "").slice(0, 280),
      })),
      summary: String(parsed.summary ?? "").slice(0, 500),
      improvements: (parsed.improvements ?? [])
        .map((s) => String(s).slice(0, 200))
        .filter(Boolean)
        .slice(0, 3),
    },
  };
}
