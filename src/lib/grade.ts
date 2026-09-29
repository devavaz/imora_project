// IELTS Writing/Speaking grading via the Gemini API.
// Server-only — reads GEMINI_API_KEY. Returns a band + per-criterion feedback.
//
// The band descriptors live in `lib/ielts-rubric.ts` and are sent with every
// call. They used to not be: the prompt said "grade strictly on official band
// descriptors" and supplied none, which is how an AI examiner ends up rating
// every candidate 6.5-7.0. See that file's header for why that is the most
// expensive defect this product can ship.

import {
  GRAMMAR_TAG_TITLES,
  MAX_GRAMMAR_TAGS,
  grammarTagCatalogue,
  normalizeGrammarTags,
} from "@/lib/grammar/tags";
import {
  CALIBRATION,
  countWords,
  overallFromCriteria,
  rubricBlock,
  speakingCriteria,
  writingCriteria,
  writingLength,
  isIntroduction,
  assertCompleteRubric,
  clampBandValue as clampBand,
} from "@/lib/ielts-rubric";
import { geminiGenerate } from "@/lib/ai/gemini";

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
  /** Writing only: words as an examiner counts them. */
  wordCount?: number;
  /** Writing only: the minimum printed on this task (150 / 250). */
  wordMinimum?: number;
  /**
   * Grammar curriculum node ids for the errors actually seen in the response —
   * the link from a criterion comment to the lesson that fixes it.
   *
   * Validated against the real node list on the way out of the model
   * (`normalizeGrammarTags`), so a value here is always a node that exists.
   * Absent on grades produced before the field existed, and on any response
   * whose JSON was truncated — which is why it is last in the schema.
   */
  grammarTags?: string[];
  /**
   * The same tags with their lesson titles, joined on the server so the
   * panel that draws them never imports the curriculum. `grammarTags` stays
   * as the id list `flagGrammarNodes` reads.
   */
  grammarLinks?: Array<{ id: string; title: string }>;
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

/** Longest a grading call may run; `/api/grade` has `maxDuration = 60`. */
export const GRADE_TIMEOUT_MS = 45_000;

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

/**
 * Parse the model's JSON, surviving a response truncated by the output cap.
 * The old fallback sliced between the first `{` and the last `}`, which cannot
 * help when the cap landed mid-object — there is no closing brace to find, and
 * the throw cost the candidate a grade out of a six-a-day allowance. Closing
 * the open string and the open containers recovers every field that did
 * arrive, and the criteria come first in the schema, so a truncated report
 * still scores.
 */
export function parseGradeJson(raw: string): Record<string, unknown> {
  const attempt = (s: string): Record<string, unknown> | null => {
    try {
      const v = JSON.parse(s);
      return v && typeof v === "object" ? (v as Record<string, unknown>) : null;
    } catch {
      return null;
    }
  };

  const direct = attempt(raw);
  if (direct) return direct;

  const start = raw.indexOf("{");
  if (start === -1) throw new Error("Gemini returned no JSON");

  const body = raw.slice(start);
  const whole = attempt(body.slice(0, body.lastIndexOf("}") + 1));
  if (whole) return whole;

  // Truncated: walk the text tracking structure, then close what is open.
  let inString = false;
  let escaped = false;
  const stack: string[] = [];
  for (const ch of body) {
    if (escaped) {
      escaped = false;
      continue;
    }
    if (ch === "\\" && inString) {
      escaped = true;
      continue;
    }
    if (ch === '"') {
      inString = !inString;
      continue;
    }
    if (inString) continue;
    if (ch === "{" || ch === "[") stack.push(ch);
    else if (ch === "}" || ch === "]") stack.pop();
  }

  let repaired = body;
  if (inString) repaired += '"';
  // Drop a dangling `"key":` or trailing comma the cut may have left behind.
  repaired = repaired.replace(/,\s*"[^"]*"\s*:?\s*$/, "").replace(/,\s*$/, "");
  for (let i = stack.length - 1; i >= 0; i--) {
    repaired += stack[i] === "{" ? "}" : "]";
  }

  const fixed = attempt(repaired);
  if (fixed) return fixed;
  throw new Error("Gemini returned no parseable JSON");
}

/**
 * The examiner's brief for one response: the criteria in play, and the prompt
 * that carries them.
 *
 * Pure and exported so the shape of the brief can be asserted without a
 * Gemini key or a network call. What it decides is not cosmetic — an
 * introduction told it is an essay comes back marked as a failed one, which
 * is the defect `grade.test.ts` pins.
 */
export function gradePrompt(input: GradeInput): {
  promptText: string;
  criteria: readonly string[];
  /** Reported back on the grade so the report can print "142 / 250 words". */
  wordCount?: number;
  wordMinimum?: number;
} {
  const isWriting = input.module === "writing";

  // Pronunciation is not assessable from a transcript. The old prompt asked
  // for it anyway with "estimate from transcript only; say estimated" — an
  // honest hedge attached to a number that was still drawn as a band and
  // still averaged into the overall. A criterion that cannot be evidenced is
  // dropped rather than guessed; `POST /api/speaking/grade-audio` is the path
  // that actually hears the candidate and does score it.
  const criteria = isWriting
    ? writingCriteria(input.taskType)
    : speakingCriteria(false);

  const wordCount = isWriting ? countWords(input.text) : undefined;
  const length = isWriting ? writingLength(input.taskType) : undefined;
  const wordMinimum = length?.min;

  // An introduction submitted on its own is not an essay that stopped early,
  // and the model will mark it as one unless it is told otherwise — no body,
  // no examples, no conclusion, band 4. This says what it is looking at and
  // what the paragraph is for, and it is the reason the sprint could not
  // simply be pointed at the route the exam uses.
  const introNote =
    isWriting && isIntroduction(input.taskType)
      ? `\nThis is the OPENING PARAGRAPH of a Task 2 essay, written against a three-minute clock — not a complete essay. Judge only what an introduction is for: does it paraphrase the task instead of copying it, state a position the reader cannot mistake, and say what the essay will go on to do? Do NOT penalise the absence of body paragraphs, examples or a conclusion; they were not asked for.\n`
      : "";

  const lengthNote =
    isWriting && wordCount !== undefined && length !== undefined
      ? length.max !== undefined
        ? `\nLength: an introduction should run ${length.min}–${length.max} words; the candidate wrote ${wordCount}.${
            wordCount < length.min
              ? " It is SHORT for an introduction — say which of the three jobs is missing."
              : wordCount > length.max
                ? " It is LONG for an introduction — say what could be cut without losing the position."
                : ""
          }\n`
        : `\nLength: the candidate wrote ${wordCount} words; this task requires at least ${length.min}.${
            wordCount < length.min
              ? ` It is UNDER-LENGTH — penalise ${criteria[0]}, which cannot be met by a response too short to develop its ideas, and say so in that comment.`
              : ""
          }\n`
      : "";

  const promptText = `You are a certified IELTS examiner. Score the response below against the band descriptors given. Be evidence-based and concise.

Module: ${input.module}${isWriting ? "" : " (transcript — you cannot hear the candidate)"}
${input.taskType ? `Task: ${input.taskType}\n` : ""}${input.prompt ? `Prompt:\n${input.prompt}\n` : ""}${introNote}${lengthNote}
Response:
"""
${input.text}
"""

BAND DESCRIPTORS
${rubricBlock(criteria, input.module)}

${CALIBRATION}
${
  input.prompt
    ? `- If the response does not answer the prompt above, ${criteria[0]} is 4 or below however well written it is.\n`
    : ""
}
Each comment must quote or name specific evidence from the response — the actual error, phrase or missing element — never a generic verdict.

JSON only (no markdown):
{"criteria":[${criteria
    .map((c) => `{"name":"${c}","band":0,"comment":""}`)
    .join(",")}],"summary":"","improvements":["","",""],"grammarTags":[]}
Rules: comment <=30 words each; summary <=50 words; exactly 3 improvements, each naming a concrete change to make next time.

Finally, "grammarTags": up to ${MAX_GRAMMAR_TAGS} ids from this list, naming grammar errors you actually saw in the response. Copy ids exactly; use [] if none. Do not let this change any band.
${grammarTagCatalogue()}`;


  return { promptText, criteria, wordCount, wordMinimum };
}

export async function gradeWithGemini(input: GradeInput): Promise<GradeResult> {
  const key = process.env.GEMINI_API_KEY;
  if (!key) throw new Error("GEMINI_API_KEY not configured");

  const model = gradeModelId();
  const { promptText, criteria, wordCount, wordMinimum } = gradePrompt(input);

  // Thinking is switched off inside `geminiGenerate`, for every model — see
  // `lib/ai/gemini.ts` for why a version check on the name was not enough.
  const res = await geminiGenerate(
    model,
    {
      contents: [{ parts: [{ text: promptText }] }],
      generationConfig: {
        responseMimeType: "application/json",
        // Scoring must be reproducible: the same essay resubmitted has to
        // come back with the same band, or the number reads as a lottery.
        temperature: 0,
        // Four evidence-carrying comments + summary + 3 improvements. Raised
        // from 550 because the evidence requirement lengthened the comments
        // and a cap hit mid-JSON used to throw the grade away.
        // Three slugs is ~15 tokens; the rest is headroom that also protects
        // the fields above them. `grammarTags` is last in the schema, so a
        // cap hit costs the links rather than a band.
        maxOutputTokens: 1000,
      },
    },
    // Bounded so a hung call throws inside the route — which hands the
    // reserved grade back — instead of being killed at the platform deadline
    // with the grade already spent. Kept under the route's `maxDuration`.
    { key, signal: AbortSignal.timeout(GRADE_TIMEOUT_MS) },
  );

  if (!res.ok) {
    const t = await res.text();
    throw new Error(`Gemini ${res.status}: ${t.slice(0, 200)}`);
  }

  const data = await res.json();
  const raw: string = data?.candidates?.[0]?.content?.parts?.[0]?.text ?? "";
  const parsed = parseGradeJson(raw);
  // Never trusted: anything that is not a real node id is dropped rather than
  // matched fuzzily. A wrong link teaches the reader the links are noise.
  const tags = normalizeGrammarTags(parsed.grammarTags);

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

  // A partial rubric is a failed parse, not a low grade — and this response is
  // about to be cached durably against the essay's hash. See
  // `assertCompleteRubric`.
  assertCompleteRubric(scored, criteria.length);

  return {
    // The overall is derived, never taken from the model — see
    // `overallFromCriteria`. Asked for five numbers, a model does not check
    // that the fifth is the mean of the other four, and the overall is the
    // one the candidate actually reads.
    band: overallFromCriteria(scored.map((c) => c.band)),
    criteria: scored,
    summary: String(parsed.summary ?? "").slice(0, 500),
    improvements: (Array.isArray(parsed.improvements) ? parsed.improvements : [])
      .map((s) => String(s).slice(0, 200))
      .filter(Boolean)
      .slice(0, 3),
    ...(wordCount !== undefined ? { wordCount } : {}),
    ...(wordMinimum !== undefined ? { wordMinimum } : {}),
    ...(tags.length > 0
      ? {
          grammarTags: tags,
          grammarLinks: tags.map((id) => ({ id, title: GRAMMAR_TAG_TITLES[id] ?? id })),
        }
      : {}),
  };
}
