/**
 * Per–question-type accuracy, folded out of the sessions a learner already has.
 *
 * The drills hub listed how many drills exist and nothing about the person
 * looking at it: the same grid of counts for a band 5 and a band 8. Yet every
 * drill submission already writes `activity_type` (the question type) with its
 * correct/total, so the weakest type is derivable — and derivable from the
 * *recent* aggregate doc, which is one document read rather than a query.
 *
 * Pure: `sessionsToTypeAccuracy` takes the fingerprints and returns the map.
 * `GET /api/drills/accuracy` does the single read and calls it.
 */
import type { SessionFingerprint } from "@/lib/aggregates";
import type { QuestionType } from "@/lib/drills-wire";

export interface TypeAccuracy {
  correct: number;
  total: number;
  /** How many sessions contributed — a 1-session verdict is not a verdict. */
  sessions: number;
  /** 0–1. */
  accuracy: number;
}

export type TypeAccuracyMap = Partial<Record<QuestionType, TypeAccuracy>>;

/**
 * Below this a type has not been practised enough to say anything about, and
 * pointing a learner at the type they happened to get 1 of 2 on is worse than
 * pointing them nowhere.
 */
export const MIN_QUESTIONS_FOR_VERDICT = 10;

/**
 * **Scoped by skill, because a question type is not one room.**
 *
 * Eleven of the twelve listening drill types share a `QuestionType` with a
 * reading type — multiple choice, note completion, matching, the lot — so
 * folding on `activity_type` alone showed a learner who has only ever done
 * *reading* Multiple Choice a "58%" badge and a "your weakest type" ring on
 * the **Listening** hub, under the words "Your last 24 questions of this
 * type", for a room they have never entered. `SessionFingerprint.skill`
 * exists for exactly this and was simply not read.
 *
 * A session with no skill recorded is counted under neither. Older
 * fingerprints predate the field, and guessing which hub they belong to is how
 * the bug comes back quietly.
 */
export function sessionsToTypeAccuracy(
  sessions: SessionFingerprint[],
  skill?: string,
): TypeAccuracyMap {
  const out: TypeAccuracyMap = {};
  for (const s of sessions) {
    if (s.module !== "drill") continue;
    if (skill && s.skill !== skill) continue;
    // An abandoned set carries a real score for the drills that were marked,
    // but not for the ones that were not — counting it would read as a slump.
    if (s.incomplete) continue;
    const type = s.activity_type;
    if (!type) continue;
    const total = Number(s.total_questions ?? 0);
    const correct = Number(s.correct_count ?? 0);
    if (!Number.isFinite(total) || total <= 0) continue;
    const key = type as QuestionType;
    const acc = out[key] ?? { correct: 0, total: 0, sessions: 0, accuracy: 0 };
    acc.correct += Math.max(0, Math.min(correct, total));
    acc.total += total;
    acc.sessions += 1;
    acc.accuracy = acc.correct / acc.total;
    out[key] = acc;
  }
  return out;
}

/**
 * The type worth practising next: the lowest accuracy among those with enough
 * questions behind them to mean something. Ties break on the larger sample,
 * because more evidence of the same weakness is the stronger case.
 */
export function weakestType(map: TypeAccuracyMap): QuestionType | null {
  let best: { type: QuestionType; acc: TypeAccuracy } | null = null;
  for (const [type, acc] of Object.entries(map) as [QuestionType, TypeAccuracy][]) {
    if (acc.total < MIN_QUESTIONS_FOR_VERDICT) continue;
    if (
      !best ||
      acc.accuracy < best.acc.accuracy ||
      (acc.accuracy === best.acc.accuracy && acc.total > best.acc.total)
    ) {
      best = { type, acc };
    }
  }
  return best?.type ?? null;
}
