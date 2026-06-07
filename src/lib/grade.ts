// IELTS Writing/Speaking grading via the Gemini API.
// Server-only — reads GEMINI_API_KEY. Returns a band + per-criterion feedback.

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

const WRITING_CRITERIA = [
  "Task Achievement",
  "Coherence & Cohesion",
  "Lexical Resource",
  "Grammatical Range & Accuracy",
];
const SPEAKING_CRITERIA = [
  "Fluency & Coherence",
  "Lexical Resource",
  "Grammatical Range & Accuracy",
  "Pronunciation",
];

function clampBand(n: number): number {
  if (!Number.isFinite(n)) return 0;
  return Math.max(0, Math.min(9, Math.round(n * 2) / 2));
}

export async function gradeWithGemini(input: GradeInput): Promise<GradeResult> {
  const key = process.env.GEMINI_API_KEY;
  if (!key) throw new Error("GEMINI_API_KEY not configured");

  const model = process.env.GEMINI_MODEL || "gemini-2.0-flash";
  const criteria = input.module === "writing" ? WRITING_CRITERIA : SPEAKING_CRITERIA;

  const role =
    input.module === "writing"
      ? "the candidate's written response"
      : "the candidate's spoken response (provided as a transcript)";

  const promptText = `You are a certified IELTS examiner. Grade ${role} strictly against the official IELTS band descriptors. Bands are 0-9 in 0.5 steps. Be fair but rigorous and base every score on evidence in the response.

${input.taskType ? `TASK: ${input.taskType}\n` : ""}${input.prompt ? `QUESTION / PROMPT:\n${input.prompt}\n\n` : ""}CANDIDATE RESPONSE:
"""
${input.text}
"""

Assess these four criteria: ${criteria.join(", ")}.
${input.module === "speaking" ? "For Pronunciation, judge only what a transcript can reveal (e.g. likely word-stress / connected-speech issues) and say it is estimated.\n" : ""}
Return ONLY valid JSON in exactly this shape (no markdown):
{
  "band": <overall band 0-9, half steps>,
  "criteria": [
    ${criteria.map((c) => `{ "name": "${c}", "band": <0-9>, "comment": "<1-2 sentence justification>" }`).join(",\n    ")}
  ],
  "summary": "<2-3 sentence overall assessment addressed to the candidate>",
  "improvements": ["<specific, actionable next step>", "<another>", "<another>"]
}`;

  const res = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${key}`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        contents: [{ parts: [{ text: promptText }] }],
        generationConfig: { responseMimeType: "application/json", temperature: 0.2 },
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
      comment: String(c.comment ?? ""),
    })),
    summary: String(parsed.summary ?? ""),
    improvements: (parsed.improvements ?? []).map((s) => String(s)).slice(0, 5),
  };
}
