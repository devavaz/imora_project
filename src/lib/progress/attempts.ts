import "server-only";
import { db } from "@/lib/db";
import { ATTEMPT_MODULES, ATTEMPTS_PAGE_SIZE, type AttemptModule } from "./constants";

export { ATTEMPTS_PAGE_SIZE, parseModule } from "./constants";
export type { AttemptModule } from "./constants";

export interface Attempt {
  id: string;
  module: AttemptModule;
  label: string;
  correct: number;
  total: number;
  pct: number | null;
  band: number | null;
  source: string | null;
  activityType: string | null;
  isDrill: boolean;
  incomplete: boolean;
  timeSpent: number;
  completedAt: string | null;
}

export interface AttemptsPage {
  attempts: Attempt[];
  pageSize: number;
  firstCursor: string | null;
  lastCursor: string | null;
}

export type AttemptCounts = Record<AttemptModule, number>;

/**
 * One indexed page of a user's sessions for one skill tab, newest first, via
 * cursor pagination on the denormalised `tab` field. `cursor` is the
 * `completed_at` of the current page's boundary row: the last row for
 * `dir=next`, the first for `dir=prev`.
 *
 * Shared by `GET /api/progress/attempts` and the `/progress` server page, so
 * the first page the reader sees and every page they click to come from the
 * same query — a second copy here would drift in exactly the fields the rows
 * are rendered from.
 */
export async function getAttemptsPage(
  uid: string,
  mod: AttemptModule,
  cursor: string | null = null,
  dir: "next" | "prev" = "next",
): Promise<AttemptsPage> {
  const base = db
    .collection("practice_sessions")
    .where("user_id", "==", uid)
    .where("tab", "==", mod)
    .orderBy("completed_at", "desc");

  const pageQuery =
    cursor && dir === "prev"
      ? base.endBefore(cursor).limitToLast(ATTEMPTS_PAGE_SIZE)
      : cursor
        ? base.startAfter(cursor).limit(ATTEMPTS_PAGE_SIZE)
        : base.limit(ATTEMPTS_PAGE_SIZE);

  const snap = await pageQuery.get();

  const attempts: Attempt[] = snap.docs.map((doc) => {
    const x = doc.data() as Record<string, unknown>;
    const total = typeof x.total_questions === "number" ? x.total_questions : 0;
    const correct = typeof x.correct_count === "number" ? x.correct_count : 0;
    return {
      id: doc.id,
      module: mod,
      // Listen & Write records its episode id as the topic; print the step's
      // name rather than `challenge-s1-…`.
      label:
        x.activity_type === "dictation" && x.topic === x.source
          ? "Listen & Write"
          : typeof x.topic === "string" && x.topic
            ? x.topic
            : `${mod} practice`,
      correct,
      total,
      pct: total > 0 ? Math.round((correct / total) * 100) : null,
      band: typeof x.band_estimate === "number" ? x.band_estimate : null,
      source: typeof x.source === "string" ? x.source : null,
      activityType: typeof x.activity_type === "string" ? x.activity_type : null,
      isDrill: (x.module ?? x.mode) === "drill",
      incomplete: x.incomplete === true,
      timeSpent: typeof x.time_spent_seconds === "number" ? x.time_spent_seconds : 0,
      completedAt: typeof x.completed_at === "string" ? x.completed_at : null,
    };
  });

  return {
    attempts,
    pageSize: ATTEMPTS_PAGE_SIZE,
    firstCursor: attempts[0]?.completedAt ?? null,
    lastCursor: attempts[attempts.length - 1]?.completedAt ?? null,
  };
}

/** Tab badge counts — four `count()` aggregations, ≈1 read each. */
export async function getAttemptCounts(uid: string): Promise<AttemptCounts> {
  const col = db.collection("practice_sessions");
  const snaps = await Promise.all(
    ATTEMPT_MODULES.map((t) =>
      col.where("user_id", "==", uid).where("tab", "==", t).count().get(),
    ),
  );
  const counts = { reading: 0, listening: 0, writing: 0, speaking: 0 } as AttemptCounts;
  ATTEMPT_MODULES.forEach((t, i) => {
    counts[t] = snaps[i].data().count;
  });
  return counts;
}
