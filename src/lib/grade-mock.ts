/**
 * The stand-in examiner — a grade produced without calling a model.
 *
 * It exists so the whole submit flow can be walked end to end with the AI
 * switched off: the report modal, the Task 1 / Task 2 tabs, the meters, the
 * grammar chips, the XP a finished session awards. Everything downstream of
 * `gradeWithGemini` sees the shape it expects and nothing is billed.
 *
 * **This is not a fallback.** It never runs unless `GRADE_MOCK` is set, and a
 * grade it produces is flagged `mock: true` all the way to the panel, which
 * labels it as a sample rather than a band. The one thing worse than an
 * outage on a grading product is a confident fake number, so the two rules
 * below are not optional:
 *
 *   - **A mock grade is never persisted.** `/api/grade` skips the durable
 *     cache on this path. A cached mock would be keyed by the essay's hash and
 *     served to the real grader's next caller — the fake would outlive the
 *     flag by however long the TTL is.
 *   - **A mock grade never writes to the reader's record.** No quota is spent
 *     (nothing was), and no grammar node is flagged (the reader did not make
 *     those mistakes; the review deck would be teaching fiction).
 *
 * The numbers are derived from the response itself rather than random, so the
 * same text scores the same twice and two different answers look different —
 * which is what makes the tabs, the tone colours and the weakest-criterion
 * logic actually exercisable.
 */

import type { CriterionScore, GradeInput, GradeResult } from "@/lib/grade";
import { GRAMMAR_TAG_TITLES } from "@/lib/grammar/tags";
import {
  countWords,
  overallFromCriteria,
  speakingCriteria,
  writingCriteria,
  writingWordMinimum,
} from "@/lib/ielts-rubric";

/**
 * Is the stand-in examiner switched on?
 *
 * Read per call, not captured at module load: `.env.local` is reloaded by the
 * dev server without a restart, and a flag cached in a module binding would
 * stay stale until the next cold start.
 */
export function gradeMockEnabled(): boolean {
  // Never in production, whatever the env says. `.env.local` carries
  // GRADE_MOCK=1, and the Vercel env is imported from a file — pasted from the
  // wrong one, every paying reader would get sample bands instead of grades.
  if (process.env.VERCEL_ENV === "production") return false;
  const v = process.env.GRADE_MOCK;
  return v === "1" || v === "true";
}

/** A small stable hash, so the same response always scores the same. */
function hash(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

/**
 * Bands in the range a real candidate actually lands in.
 *
 * 4.5 to 7.5 rather than 0-9: the point is to exercise the report, and the
 * report's three tone bands (green from 6.5, amber from 5, red below) all need
 * to be reachable. A spread this wide gets every colour on screen across a
 * couple of submissions without ever printing a band that would read as a bug.
 */
function bandFrom(seed: number, offset: number): number {
  const steps = (seed >> offset) % 7; // 0-6
  return 4.5 + steps * 0.5; // 4.5 … 7.5
}

const WRITING_COMMENTS: Record<string, string> = {
  "Task Achievement":
    "Sample comment: the overview states the main trend; some supporting figures are not compared directly.",
  "Task Response":
    "Sample comment: a position is present throughout, though one body paragraph drifts from the question.",
  "Coherence & Cohesion":
    "Sample comment: paragraphing is logical; linking words repeat across consecutive sentences.",
  "Lexical Resource":
    "Sample comment: vocabulary is adequate for the task with occasional imprecise word choice.",
  "Grammatical Range & Accuracy":
    "Sample comment: a mix of simple and complex sentences; errors are noticeable but rarely impede meaning.",
};

const SPEAKING_COMMENTS: Record<string, string> = {
  "Fluency & Coherence":
    "Sample comment: speech flows with occasional self-correction; ideas are connected but sometimes repeated.",
  "Lexical Resource":
    "Sample comment: enough range to discuss the topic; paraphrase is attempted with mixed success.",
  "Grammatical Range & Accuracy":
    "Sample comment: simple structures are accurate; complex forms appear less consistently.",
  Pronunciation:
    "Sample comment: generally clear and easy to follow; a few individual sounds reduce clarity.",
};

/** Two real curriculum nodes, so the chips go somewhere. */
const MOCK_GRAMMAR_NODES = ["agreement", "relative-clauses"] as const;

const IMPROVEMENTS = [
  "Sample suggestion: name a specific figure in every body paragraph rather than describing the shape of the data.",
  "Sample suggestion: replace repeated linking words with a reference back to the previous sentence's noun.",
  "Sample suggestion: write two complex sentences per paragraph and check each one's main verb.",
];

/**
 * A grade for the report to draw, computed from the response and nothing else.
 *
 * `grammarLinks` are populated so the "Fix this" chips can be seen, and their
 * titles are read off the real curriculum so a chip cannot link at a node that
 * does not exist. `grammarTags` is deliberately absent: it is the field the
 * route acts on, and a mocked grade must not put lessons in anyone's review
 * deck for mistakes they did not make.
 */
export function gradeMock(input: GradeInput): GradeResult {
  const isWriting = input.module === "writing";
  const seed = hash(`${input.module}|${input.taskType ?? ""}|${input.text}`);

  const names: string[] = isWriting
    ? writingCriteria(input.taskType)
    : speakingCriteria(false);

  const criteria: CriterionScore[] = names.map((name, i) => ({
    name,
    band: bandFrom(seed, i * 3),
    comment: (isWriting ? WRITING_COMMENTS : SPEAKING_COMMENTS)[name] ?? "Sample comment.",
  }));

  const wordCount = isWriting ? countWords(input.text) : undefined;
  const wordMinimum = isWriting ? writingWordMinimum(input.taskType) : undefined;

  return {
    band: overallFromCriteria(criteria.map((c) => c.band)),
    criteria,
    summary:
      "Sample summary — AI grading is switched off, so these numbers are placeholders shown to exercise the report. Nothing here was read by an examiner.",
    improvements: IMPROVEMENTS,
    wordCount,
    wordMinimum,
    grammarLinks: MOCK_GRAMMAR_NODES.map((id) => ({
      id,
      title: GRAMMAR_TAG_TITLES[id] ?? id,
    })),
  };
}

/** The transcript half of a mocked speaking grade. */
export function speakingTranscriptMock(): string {
  return "Sample transcript — AI grading is switched off, so the recording was not transcribed.";
}
