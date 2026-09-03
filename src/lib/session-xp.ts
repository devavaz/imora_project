/**
 * Pure XP policy for practice sessions (no I/O).
 * Used by session-write and unit tests.
 */

export const MAX_TOTAL_BY_MODULE: Record<string, number> = {
  reading: 40,
  listening: 40,
  writing: 2,
  speaking: 4,
  drill: 50,
};

/** Server-scored Reading/Listening exams (trusted). */
export const XP_PER_CORRECT_SERVER = 10;
export const MAX_XP_PER_SESSION = 200;
/**
 * Client-reported scores (drills until fully receipt-bound, …).
 * Lower rate + hard cap limits leaderboard farming.
 */
export const XP_PER_CORRECT_CLIENT = 5;
export const MAX_XP_CLIENT_SCORED = 50;
/** Writing/Speaking: band-based award, not client correct_count. */
export const MAX_XP_WRITING_SPEAKING = 40;
const XP_WRITING_SPEAKING_PARTICIPATION = 15;

export function maxTotalFor(module: string): number {
  return MAX_TOTAL_BY_MODULE[module] ?? 40;
}

/** @deprecated Prefer computeSessionXp */
export function computeXp(correct: number): number {
  return Math.min(Math.max(0, correct) * XP_PER_CORRECT_SERVER, MAX_XP_PER_SESSION);
}

/**
 * Authoritative XP for a practice session.
 * - server_scored: full rate (exams/submit)
 * - writing/speaking: from band (ignores client correct_count)
 * - everything else client-reported: reduced rate + hard cap
 */
export function computeSessionXp(input: {
  module: string;
  correct_count: number;
  total_questions: number;
  server_scored?: boolean;
  incomplete?: boolean;
  band_estimate?: number | null;
}): number {
  if (input.incomplete) return 0;

  if (input.server_scored) {
    return Math.min(
      Math.max(0, input.correct_count) * XP_PER_CORRECT_SERVER,
      MAX_XP_PER_SESSION,
    );
  }

  const activityModule = input.module || "drill";
  if (activityModule === "writing" || activityModule === "speaking") {
    const band = input.band_estimate;
    if (typeof band === "number" && Number.isFinite(band) && band > 0) {
      return Math.min(Math.round(band * 4), MAX_XP_WRITING_SPEAKING);
    }
    return XP_WRITING_SPEAKING_PARTICIPATION;
  }

  const maxTotal = maxTotalFor(activityModule);
  const cappedCorrect = Math.min(
    Math.max(0, input.correct_count),
    Math.max(0, input.total_questions),
    maxTotal,
  );
  return Math.min(cappedCorrect * XP_PER_CORRECT_CLIENT, MAX_XP_CLIENT_SCORED);
}

/**
 * What a repeat attempt at the same test or drill pays, as a fraction of the
 * first.
 *
 * The dedupe window above only stops a double-click; past three minutes the
 * same paper paid full price again, and `/api/exams/submit` hands the answer
 * key back in its own response — so one honest attempt yielded the answers and
 * every replay after it yielded another 200 XP. Retakes still pay, because
 * re-sitting a paper is real practice and a product that pays nothing for it
 * teaches people not to, but they no longer out-earn new work.
 */
export const RETAKE_XP_FACTOR = 0.25;
