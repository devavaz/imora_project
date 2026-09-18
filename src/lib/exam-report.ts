/**
 * What a finished paper can be told about itself.
 *
 * Pure, so it is unit-tested rather than eyeballed through a modal: every
 * number the score report prints comes out of here, and none of it needs a
 * round trip. The inputs are what the exam component already holds — the
 * question groups off the `CambridgeTest` and a per-question verdict — so a
 * type breakdown costs nothing on the wire.
 *
 * The distinction the module exists to keep: a **tally is an accounting** and
 * must add up to every mark on the paper, while a **verdict is a judgment**
 * and needs enough questions behind it to be worth reading. So `tallyTypes`
 * returns every type, however few questions it carried, and only
 * `weakestTally` applies a floor. Pointing a reader at the type they went 1
 * of 2 on is worse than pointing them nowhere — the same rule
 * `/api/drills/accuracy` puts on the drills hub, at the threshold 40
 * questions can support.
 */

import type { QuestionType } from "@/data/cambridge/types";
import { DRILL_TYPES, LISTENING_DRILL_TYPES } from "@/lib/drills-wire";

export type ReportMark = "correct" | "wrong" | "blank";
export type ReportSkill = "reading" | "listening";

/** One numbered question, as the answer sheet draws it. */
export interface ReportQuestion {
  number: number;
  mark: ReportMark;
  /** Absent when no group claims the number — see `buildQuestions`. */
  type?: QuestionType;
}

/**
 * A run of numbers the paper itself groups: a passage, a listening section,
 * one drill in a set. Runs are what the answer sheet breaks its rows on.
 */
export interface ReportRun {
  label: string;
  range: [number, number];
  /**
   * A second fact for the run header — the drill runner puts the time spent
   * on that drill here. It is the one column the deleted "Marks by drill"
   * table carried that the answer sheet did not already print.
   */
  note?: string;
}

/** A ruled row in one of the sheet's two breakdown tables. */
export interface ReportTally {
  /** Stable React key; the question type where there is one. */
  key: string;
  label: string;
  correct: number;
  total: number;
}

/** The shape both `QuestionGroup` and a drill's group satisfy. */
export interface ReportTypeSource {
  type: QuestionType;
  range: [number, number];
}

const LISTENING_BY_TYPE = new Map(LISTENING_DRILL_TYPES.map((t) => [t.type, t]));
const READING_BY_TYPE = new Map(DRILL_TYPES.map((t) => [t.type, t]));

function typeMeta(type: QuestionType, skill: ReportSkill) {
  return skill === "listening"
    ? (LISTENING_BY_TYPE.get(type) ?? READING_BY_TYPE.get(type))
    : (READING_BY_TYPE.get(type) ?? LISTENING_BY_TYPE.get(type));
}

/**
 * The reader-facing name of a question type.
 *
 * Skill-aware because the two catalogues genuinely disagree on two types:
 * `note_completion` is "Form / Note Completion" on a listening paper and
 * "Note Completion" on a reading one, and `matching_information` is plain
 * "Matching" in listening. Falling back across the two rather than to a
 * prettified enum keeps a type that only one catalogue lists — `map_labeling`
 * is listening-only — from printing as `map_labeling`.
 */
export function questionTypeLabel(type: QuestionType, skill: ReportSkill): string {
  const meta = typeMeta(type, skill);
  if (meta) return meta.label;
  return type
    .split("_")
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(" ");
}

/**
 * The drill route that practises this type, or null where none does.
 *
 * Null is a real answer: a paper carries types the drill library has no slug
 * for, and a dead link on a score report is worse than no link.
 */
export function questionTypeSlug(type: QuestionType, skill: ReportSkill): string | null {
  return typeMeta(type, skill)?.slug ?? null;
}

/**
 * The drill route that practises this type, or null where none does.
 *
 * The `?skill=listening` query is not cosmetic: `/drills/[type]` resolves the
 * reading catalogue unless it is present, and six slugs (`note-completion`,
 * `multiple-choice`, `sentence-completion`, …) exist in both — so a listening
 * finding that dropped the query would hand the reader reading drills.
 */
export function drillHref(type: QuestionType, skill: ReportSkill): string | null {
  const slug = questionTypeSlug(type, skill);
  if (!slug) return null;
  return skill === "listening" ? `/drills/${slug}?skill=listening` : `/drills/${slug}`;
}

/**
 * The answer sheet's cells, in paper order.
 *
 * `type` is left undefined where no group claims a number rather than guessed
 * from a neighbour: an unclaimed number means the group ranges and the
 * question count disagree, and inventing a type there would quietly file a
 * mark under the wrong heading in the breakdown. `tallyTypes` drops those, so
 * the type table can legitimately total less than the paper — the run table
 * and the mark counts are the ones that must add up.
 */
export function buildQuestions({
  start,
  count,
  groups = [],
  markOf,
}: {
  start: number;
  count: number;
  groups?: readonly ReportTypeSource[];
  markOf: (qNum: number) => ReportMark;
}): ReportQuestion[] {
  const typeAt = new Map<number, QuestionType>();
  for (const g of groups) {
    const [from, to] = g.range;
    for (let q = from; q <= to; q += 1) typeAt.set(q, g.type);
  }
  return Array.from({ length: Math.max(0, count) }, (_, i) => {
    const number = start + i;
    const type = typeAt.get(number);
    return type ? { number, mark: markOf(number), type } : { number, mark: markOf(number) };
  });
}

export function countMarks(questions: readonly ReportQuestion[]): {
  correct: number;
  wrong: number;
  blank: number;
} {
  let correct = 0;
  let wrong = 0;
  let blank = 0;
  for (const q of questions) {
    if (q.mark === "correct") correct += 1;
    else if (q.mark === "wrong") wrong += 1;
    else blank += 1;
  }
  return { correct, wrong, blank };
}

/** The questions inside one run, for an answer-sheet row. */
export function questionsInRun(
  questions: readonly ReportQuestion[],
  run: ReportRun,
): ReportQuestion[] {
  return questions.filter((q) => q.number >= run.range[0] && q.number <= run.range[1]);
}

/**
 * One row per run, in paper order — never sorted. A passage table reads as an
 * account of the paper, and Passage 3 moving to the top because it went
 * badly would make the shape of the run unreadable.
 */
export function tallyRuns(
  questions: readonly ReportQuestion[],
  runs: readonly ReportRun[],
): ReportTally[] {
  return runs
    .map((run) => {
      const inRun = questionsInRun(questions, run);
      return {
        key: run.label,
        label: run.label,
        correct: inRun.filter((q) => q.mark === "correct").length,
        total: inRun.length,
      };
    })
    .filter((t) => t.total > 0);
}

/**
 * One row per question type, **worst first** — the opposite ordering to
 * `tallyRuns`, and for the opposite reason. This table is not an account of
 * the paper's shape, it is the answer to "what do I lose marks on", so the
 * row the reader needs is the first one.
 *
 * Ties break toward the bigger pool, so 4/8 is read as a worse finding than
 * 2/4 — the same ratio over twice the evidence.
 */
export function tallyTypes(
  questions: readonly ReportQuestion[],
  skill: ReportSkill,
): ReportTally[] {
  const byType = new Map<QuestionType, { correct: number; total: number }>();
  for (const q of questions) {
    if (!q.type) continue;
    const row = byType.get(q.type) ?? { correct: 0, total: 0 };
    row.total += 1;
    if (q.mark === "correct") row.correct += 1;
    byType.set(q.type, row);
  }
  return Array.from(byType, ([type, row]) => ({
    key: type,
    label: questionTypeLabel(type, skill),
    correct: row.correct,
    total: row.total,
  })).sort((a, b) => {
    const ra = a.correct / a.total;
    const rb = b.correct / b.total;
    if (ra !== rb) return ra - rb;
    if (a.total !== b.total) return b.total - a.total;
    return a.label.localeCompare(b.label);
  });
}

/**
 * How many questions a type needs before the sheet is willing to name it as
 * the reader's weakness. Three, not the drills hub's ten: a paper carries 40
 * questions across five or six types, so a ten-question floor would find
 * nothing to say on most papers, and two is a coin toss.
 */
export const MIN_QUESTIONS_FOR_VERDICT = 3;

/**
 * The type to point the reader at, or null when there is nothing honest to
 * say — a clean paper, or every miss sitting in a pool too small to judge.
 * `tallyTypes` is already worst-first, so this is its first eligible row.
 */
export function weakestTally(
  tallies: readonly ReportTally[],
  minQuestions = MIN_QUESTIONS_FOR_VERDICT,
): ReportTally | null {
  return (
    tallies.find((t) => t.total >= minQuestions && t.correct < t.total) ?? null
  );
}
