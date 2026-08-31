/**
 * Per-user "recent sessions" cache — a materialised view of a learner's last
 * N practice sessions, stored as one doc so the home dashboard reads a SINGLE
 * document instead of running a 50-row `practice_sessions` query on every load.
 *
 * It holds the same fields the dashboard already derives from, in the same
 * newest-first order, so the computed output (skill bands, last-N accuracy,
 * weekly/daily stats, today's challenge filter) is byte-for-byte identical to
 * the old query path — just far cheaper and faster.
 *
 * Maintained on write in POST /api/sessions; backfilled lazily by /api/home the
 * first time a user with no cache doc loads the dashboard.
 */

export const RECENT_SESSIONS_LIMIT = 50;
export const AGGREGATES_COLLECTION = "aggregates";
export const RECENT_DOC = "recent"; // profiles/{uid}/aggregates/recent
// profiles/{uid}/aggregates/skills — rolling skill bands + overall (write-on-session).
export const SKILLS_DOC = "skills";
// profiles/{uid}/aggregates/completed_drills — { ids: string[] }. One doc so the
// drills list hydrates completion in a single read; written via arrayUnion.
export const COMPLETED_DRILLS_DOC = "completed_drills";
// profiles/{uid}/aggregates/completed_tests — { keys: string[] }. Same idea for
// the /tests hub; keys are `${module}:${source}:${activity_type}`.
export const COMPLETED_TESTS_DOC = "completed_tests";
// Session modules that map to a /tests card (drives the completed_tests write).
export const TEST_COMPLETION_MODULES = new Set(["reading", "listening", "writing", "speaking"]);
// profiles/{uid}/aggregates/completed_episodes — { ids: string[] }. Podcast
// episodes the learner has finished (dictation to the last sentence, or the
// practice paper marked). Unlike drills and tests this is NOT derived from a
// practice session: dictation records a session every few sentences, so "has a
// podcast session" would light the check a third of the way in. The clients
// post the id at the same moment they show the finish screen — see
// POST /api/podcast/completed.
export const COMPLETED_EPISODES_DOC = "completed_episodes";
/** Soft cap on episode ids retained in the aggregate doc. */
export const MAX_COMPLETED_EPISODE_IDS = 500;

/** The subset of a practice_sessions doc the home dashboard derives from. */
export interface SessionFingerprint {
  module?: string | null;
  mode?: string | null;
  /** Real skill for drills ("reading"/"listening") — skill-tab + personalisation. */
  skill?: string | null;
  band_estimate?: number | null;
  activity_type?: string | null;
  correct_count?: number | null;
  total_questions?: number | null;
  criteria?: { name: string; band: number }[] | null;
  completed_at?: string | null;
  time_spent_seconds?: number | null;
  xp_earned?: number | null;
  topic?: string | null;
  source?: string | null;
  /** Partial drill abandon — excluded from accuracy aggregates. */
  incomplete?: boolean | null;
}

const FIELDS: (keyof SessionFingerprint)[] = [
  "module",
  "mode",
  "skill",
  "band_estimate",
  "activity_type",
  "correct_count",
  "total_questions",
  "criteria",
  "completed_at",
  "time_spent_seconds",
  "xp_earned",
  "topic",
  "source",
  "incomplete",
];

/**
 * Pick only the fields the dashboard needs (keeps the cache doc small) and drop
 * `undefined` so Firestore accepts the write.
 */
export function toFingerprint(s: Record<string, unknown>): SessionFingerprint {
  const fp: Record<string, unknown> = {};
  for (const k of FIELDS) {
    if (s[k] !== undefined) fp[k] = s[k];
  }
  return fp as SessionFingerprint;
}

/** Prepend the newest fingerprint, drop the oldest beyond the cap. */
export function prependCapped(
  existing: SessionFingerprint[],
  next: SessionFingerprint,
  limit = RECENT_SESSIONS_LIMIT,
): SessionFingerprint[] {
  return [next, ...existing].slice(0, limit);
}
