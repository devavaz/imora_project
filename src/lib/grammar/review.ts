/**
 * What a finished grammar exercise leaves behind, and what comes back later.
 *
 * `PracticeDeck` has always produced a full `ExerciseResult[]` — which exercise,
 * whether it landed first try, how many attempts, whether the answer was
 * revealed — and `/grammar` collapsed the whole array to one boolean on the way
 * out (`isFlawless`, worth ten XP) and dropped the rest in the same tick. So the
 * app knew a reader had failed the article gap twice and forgot it immediately:
 * no error bank, no second encounter, and 393 exercises each answered exactly
 * once, ever.
 *
 * This turns that array into a schedule, on the same Leitner core the
 * vocabulary review runs on (`lib/srs/leitner.ts`). Keys and queue-building are
 * here because they are grammar's own; the boxes and intervals are not.
 *
 * Pure — no I/O, no React. The route persists what these functions compute.
 */

import {
  applyRating,
  isDueForReview,
  type SrsEntry,
  type SrsMap,
  type SrsRating,
} from "@/lib/srs/leitner";
import {
  SELF_GRADED_KINDS,
  type Exercise,
  type ExerciseResult,
} from "@/lib/exercises/types";

/**
 * Progress key for one exercise.
 *
 * Node-scoped, because exercise ids are only unique *within* their file —
 * `exercises.test.ts` checks uniqueness per set and nothing enforces it across
 * the corpus. The convention is to prefix them with the node id, so most keys
 * read as `articles::articles-gap-population`; relying on that convention
 * instead of stating it is how two lessons end up sharing a schedule.
 */
export function reviewKey(nodeId: string, exerciseId: string): string {
  return `${nodeId}::${exerciseId}`;
}

/** The node half of a key, or null if it is not one of ours. */
export function nodeOfKey(key: string): string | null {
  const i = key.indexOf("::");
  return i > 0 ? key.slice(0, i) : null;
}

/**
 * How an answered exercise maps onto a rating.
 *
 * Three outcomes, not four. The vocabulary review offers *easy* because the
 * learner grades themselves and can say "I never need to see this again"; a
 * graded exercise produces no such signal — right first time is right first
 * time, and claiming it was easy would double the interval on evidence nobody
 * gave. So `easy` is deliberately unreachable from here.
 *
 * A revealed answer is `again` however few attempts preceded it: the reader
 * asked to be shown, which is the one outcome that proves they did not know it.
 */
export function ratingFor(result: ExerciseResult): SrsRating {
  if (result.revealed) return "again";
  if (result.firstTry) return "good";
  return result.attempts >= 3 ? "again" : "hard";
}

/**
 * The entries a finished set changes — a delta, not the whole map.
 *
 * Self-graded kinds are included on purpose, even though they earn no XP: a
 * flashcard is the one exercise here that *is* classic spaced repetition, and
 * scheduling it costs nothing. What its honesty must not buy is a score, and
 * that is `gradedScore`'s job, not this one's.
 */
export function applyResults(
  entries: Readonly<SrsMap>,
  nodeId: string,
  results: readonly ExerciseResult[],
  now: number = Date.now(),
): SrsMap {
  const delta: SrsMap = {};
  for (const result of results) {
    const key = reviewKey(nodeId, result.id);
    delta[key] = applyRating(entries[key] ?? null, ratingFor(result), now);
  }
  return delta;
}

/**
 * Correct-on-first-try over gradeable exercises.
 *
 * The same line `isFlawless` draws, for the same reason: a button labelled "I
 * knew it" is a claim, and a session's XP has to rest on answers the app can
 * check. A deck of nothing but flashcards therefore scores 0/0 and pays
 * nothing, which is the honest answer rather than a degenerate one.
 */
export function gradedScore(results: readonly ExerciseResult[]): {
  correct: number;
  total: number;
} {
  const graded = results.filter((r) => !SELF_GRADED_KINDS.includes(r.kind));
  return {
    correct: graded.filter((r) => r.firstTry && !r.revealed).length,
    total: graded.length,
  };
}

/** One node's exercises, as the queue builder wants them. */
export interface ReviewPoolEntry {
  nodeId: string;
  exercises: readonly Exercise[];
}

export interface ReviewCard {
  key: string;
  nodeId: string;
  exercise: Exercise;
  dueAt: number;
}

interface QueueOptions {
  pool: readonly ReviewPoolEntry[];
  entries: Readonly<SrsMap>;
  now?: number;
  /** Hard ceiling on one sitting. */
  limit?: number;
  /** Restrict to these nodes — how a chapter checkpoint is scoped. */
  nodeIds?: ReadonlySet<string>;
  /**
   * Nodes the AI examiner named in a graded response.
   *
   * These are the one exception to "only what has been answered before": a
   * flagged node's *unanswered* exercises become eligible, because the point of
   * the flag is that the reader has an error the road has not asked them about
   * yet — often in a lesson they have never opened.
   */
  flagged?: ReadonlySet<string>;
}

/** A sitting, not a backlog. Same argument as the vocabulary session cap. */
export const REVIEW_SESSION_SIZE = 12;

/**
 * How many unanswered exercises a single flag is worth.
 *
 * Not the whole lesson. One essay can flag three nodes, and three whole sets is
 * up to 24 items — a backlog presented as a to-do list, which is the "1,186
 * words due today" failure again with better provenance. Three each is nine:
 * one sitting, and enough to tell whether the examiner was right.
 */
export const FLAGGED_PER_NODE = 3;

/**
 * Everything genuinely due, hardest-overdue first, interleaved across lessons.
 *
 * **Only exercises that have been answered before.** An unseen exercise is not
 * a review, and counting one as due is the exact mistake that once had the
 * vocabulary hub greeting a first-time visitor with "1,186 words due today" —
 * a number that is not a task, just a total.
 *
 * The interleave is the pedagogy rather than presentation. Ten items from one
 * lesson in a row is that lesson's practice set again, and blocked practice is
 * what makes a rule feel learned without being retrievable; mixing them forces
 * the reader to work out *which* rule applies before applying it, which is the
 * thing an exam actually asks. Nodes are visited in order of their most
 * overdue card, so the reader still meets the oldest debt first.
 */
export function buildReviewQueue({
  pool,
  entries,
  now = Date.now(),
  limit = REVIEW_SESSION_SIZE,
  nodeIds,
  flagged,
}: QueueOptions): ReviewCard[] {
  const byNode = new Map<string, ReviewCard[]>();
  /**
   * A review deck mixes lessons, and `PracticeDeck` keys its state — and its
   * reported results — by `exercise.id`. Ids are only unique *within* a file
   * (`reviewKey` exists for that reason), so two lessons that happened to name
   * an exercise the same way would collide into one card here and land their
   * results on whichever the map hit last. Cheap to prevent, invisible if not.
   */
  const seenIds = new Set<string>();

  for (const { nodeId, exercises } of pool) {
    if (nodeIds && !nodeIds.has(nodeId)) continue;
    for (const exercise of exercises) {
      const key = reviewKey(nodeId, exercise.id);
      const entry: SrsEntry | undefined = entries[key];
      if (!entry || !isDueForReview(entry, now)) continue;
      if (seenIds.has(exercise.id)) continue;
      const cards = byNode.get(nodeId) ?? [];
      cards.push({ key, nodeId, exercise, dueAt: entry.dueAt });
      byNode.set(nodeId, cards);
      seenIds.add(exercise.id);
    }
  }

  const lanes = [...byNode.values()];
  for (const lane of lanes) lane.sort((a, b) => a.dueAt - b.dueAt);
  // Oldest debt leads, but every lesson gets a turn before any lesson gets two.
  lanes.sort((a, b) => a[0].dueAt - b[0].dueAt);

  const out: ReviewCard[] = [];
  for (let round = 0; out.length < limit; round++) {
    let placed = false;
    for (const lane of lanes) {
      if (round >= lane.length) continue;
      out.push(lane[round]);
      placed = true;
      if (out.length >= limit) break;
    }
    if (!placed) break;
  }

  // Flagged nodes come after everything genuinely overdue: an error the reader
  // has already met and forgotten outranks one an examiner has just named.
  if (flagged && flagged.size > 0 && out.length < limit) {
    const freshLanes: ReviewCard[][] = [];
    for (const { nodeId, exercises } of pool) {
      if (!flagged.has(nodeId)) continue;
      if (nodeIds && !nodeIds.has(nodeId)) continue;
      const lane: ReviewCard[] = [];
      for (const exercise of exercises) {
        if (lane.length >= FLAGGED_PER_NODE) break;
        if (seenIds.has(exercise.id)) continue;
        const key = reviewKey(nodeId, exercise.id);
        // Answered already? Then it is on the schedule and was handled above.
        if (entries[key]) continue;
        seenIds.add(exercise.id);
        lane.push({ key, nodeId, exercise, dueAt: now });
      }
      if (lane.length > 0) freshLanes.push(lane);
    }
    for (let round = 0; out.length < limit; round++) {
      let placed = false;
      for (const lane of freshLanes) {
        if (round >= lane.length) continue;
        out.push(lane[round]);
        placed = true;
        if (out.length >= limit) break;
      }
      if (!placed) break;
    }
  }

  return out;
}

/**
 * Schedule a finished *review* sitting, whose cards come from several lessons.
 *
 * `applyResults` takes one node because a lesson's own practice set is one
 * lesson's; here each result has to find its way back to the node it was dealt
 * from, which is what the card carries. A result with no matching card is
 * dropped rather than guessed at.
 */
export function applyReviewResults(
  entries: Readonly<SrsMap>,
  cards: readonly ReviewCard[],
  results: readonly ExerciseResult[],
  now: number = Date.now(),
): SrsMap {
  const nodeOf = new Map(cards.map((c) => [c.exercise.id, c.nodeId]));
  const delta: SrsMap = {};
  for (const result of results) {
    const nodeId = nodeOf.get(result.id);
    if (!nodeId) continue;
    const key = reviewKey(nodeId, result.id);
    delta[key] = applyRating(entries[key] ?? null, ratingFor(result), now);
  }
  return delta;
}

/** A chapter checkpoint deals this many. */
export const CHECKPOINT_SIZE = 10;

/**
 * A chapter checkpoint: mixed practice over everything the chapter taught.
 *
 * **Not the review queue with a filter.** A review asks what has come round; a
 * checkpoint asks whether the chapter holds together, so it deals regardless of
 * schedule — a reader who finished the chapter yesterday has nothing due and
 * still deserves the test. What it does borrow from the schedule is the
 * *ordering*: weakest box first, so the ten it deals are the ten the reader has
 * least evidence of knowing, rather than ten at random.
 *
 * Unanswered exercises rank above everything (box treated as -1). Normally
 * there are none — a checkpoint unlocks only once its chapter is finished — but
 * a set that grew after the reader passed through would otherwise be the one
 * thing never asked about.
 */
export function buildCheckpointQueue({
  pool,
  entries,
  nodeIds,
  size = CHECKPOINT_SIZE,
}: Omit<QueueOptions, "limit" | "now"> & { size?: number }): ReviewCard[] {
  const byNode = new Map<string, ReviewCard[]>();
  const seenIds = new Set<string>();
  const boxOf = new Map<string, number>();

  for (const { nodeId, exercises } of pool) {
    if (nodeIds && !nodeIds.has(nodeId)) continue;
    for (const exercise of exercises) {
      if (seenIds.has(exercise.id)) continue;
      seenIds.add(exercise.id);
      const key = reviewKey(nodeId, exercise.id);
      const entry = entries[key];
      const cards = byNode.get(nodeId) ?? [];
      cards.push({ key, nodeId, exercise, dueAt: entry?.dueAt ?? 0 });
      byNode.set(nodeId, cards);
      boxOf.set(key, entry ? entry.box : -1);
    }
  }

  const rank = (c: ReviewCard) => boxOf.get(c.key) ?? -1;
  const lanes = [...byNode.values()];
  for (const lane of lanes) lane.sort((a, b) => rank(a) - rank(b) || a.dueAt - b.dueAt);
  lanes.sort((a, b) => rank(a[0]) - rank(b[0]));

  const out: ReviewCard[] = [];
  for (let round = 0; out.length < size; round++) {
    let placed = false;
    for (const lane of lanes) {
      if (round >= lane.length) continue;
      out.push(lane[round]);
      placed = true;
      if (out.length >= size) break;
    }
    if (!placed) break;
  }
  return out;
}

/** How many are due — the number on the rail. Uncapped, unlike a sitting. */
export function dueCount(
  options: Omit<QueueOptions, "limit">,
): number {
  return buildReviewQueue({ ...options, limit: Number.MAX_SAFE_INTEGER }).length;
}

/**
 * When the next card comes round, for the rail to say so when nothing is due.
 * Null when the reader has answered nothing yet — there is no schedule to name.
 */
export function nextDueAt({
  pool,
  entries,
  nodeIds,
}: Omit<QueueOptions, "limit" | "now">): number | null {
  let soonest: number | null = null;
  for (const { nodeId, exercises } of pool) {
    if (nodeIds && !nodeIds.has(nodeId)) continue;
    for (const exercise of exercises) {
      const entry = entries[reviewKey(nodeId, exercise.id)];
      if (!entry) continue;
      if (soonest === null || entry.dueAt < soonest) soonest = entry.dueAt;
    }
  }
  return soonest;
}
