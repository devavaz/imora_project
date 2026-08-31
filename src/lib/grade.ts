// IELTS Writing/Speaking grading via the Gemini API.
// Server-only — reads GEMINI_API_KEY. Returns a band + per-criterion feedback.
// Tuned for cost: short system prompt, cheap default model, capped output.

import { clampBand } from "@/lib/ielts-bands";

export interface CriterionScore {
  name: string;
  band: number;
  comment: string;
}

export interface GradeResult {
  band: number;
  criteria: CriterionScore[];
  summary: string;
  improvements: string[];
}

export interface GradeInput {
  module: "writing" | "speaking";
  /** e.g. "Academic Writing Task 2" or "Speaking Part 2". */
  taskType?: string;
  /** The question / cue card the candidate responded to. */
  prompt?: string;
  /** The candidate's essay text or speaking transcript. */
  text: string;
}

function writingCriteria(taskType?: string): string[] {
  const firstCriterion = /task\s*2/i.test(taskType ?? "")
    ? "Task Response"
    : "Task Achievement";
  return [
    firstCriterion,
    "Coherence & Cohesion",
    "Lexical Resource",
    "Grammatical Range & Accuracy",
  ];
}

const SPEAKING_CRITERIA = [
  "Fluency & Coherence",
  "Lexical Resource",
  "Grammatical Range & Accuracy",
  "Pronunciation",
];

/** Default grading model — override with GEMINI_GRADE_MODEL. Prefer Flash-Lite class. */
export function gradeModelId(): string {
  return (
    process.env.GEMINI_GRADE_MODEL ||
    process.env.GEMINI_MODEL ||
    // Cost-efficient structured JSON scoring (override if unavailable on your key).
    // 2.5-flash-lite now 404s for this project's key ("no longer available to
    // new users") — verified against the live API when the audio path shipped.
    "gemini-3.5-flash-lite"
  );
}

export async function gradeWithGemini(input: GradeInput): Promise<GradeResult> {
  const key = process.env.GEMINI_API_KEY;
  if (!key) throw new Error("GEMINI_API_KEY not configured");

  const model = gradeModelId();
  const criteria =
    input.module === "writing" ? writingCriteria(input.taskType) : SPEAKING_CRITERIA;

  // Compact examiner brief — fewer input tokens than a long system essay.
  const promptText = `IELTS examiner. Grade strictly on official band descriptors (0–9, 0.5 steps). Evidence-based, concise.

Module: ${input.module}
${input.taskType ? `Task: ${input.taskType}\n` : ""}${input.prompt ? `Prompt:\n${input.prompt}\n\n` : ""}Response:
"""
${input.text}
"""

Criteria: ${criteria.join("; ")}.
${input.module === "speaking" ? "Pronunciation: estimate from transcript only; say estimated.\n" : ""}
JSON only (no markdown):
{"band":0,"criteria":[${criteria.map((c) => `{"name":"${c}","band":0,"comment":""}`).join(",")}],"summary":"","improvements":["","",""]}
Rules: comment ≤25 words each; summary ≤50 words; exactly 3 improvements, specific.`;

  const res = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-goog-api-key": key },
      body: JSON.stringify({
        contents: [{ parts: [{ text: promptText }] }],
        generationConfig: {
          responseMimeType: "application/json",
          temperature: 0.15,
          // Band report is small; hard cap prevents runaway bills.
          maxOutputTokens: 550,
          ...(model.includes("2.5")
            ? { thinkingConfig: { thinkingBudget: 0 } }
            : {}),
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

  let parsed: GradeResult;
  try {
    parsed = JSON.parse(raw);
  } catch {
    const a = raw.indexOf("{");
    const b = raw.lastIndexOf("}");
    if (a === -1 || b === -1) throw new Error("Gemini returned no JSON");
    parsed = JSON.parse(raw.slice(a, b + 1));
  }

  return {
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
  };
}
