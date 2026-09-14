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

/**
 * Server-scored Reading/Listening exams (trusted).
 *
 * The rate is 5 and the cap is 200, so the cap binds at **40 correct** — a
 * perfect paper. It was 10 against the same 200, which binds at 20 of 40:
 * every answer past halfway paid nothing, so a band 5.5 candidate and a band 9
 * candidate earned exactly the same 200 for the same paper and the level
 * became a count of sittings. A paper is worth the same at the top as before;
 * everything below it now costs what it is worth.
 */
export const XP_PER_CORRECT_SERVER = 5;
export const MAX_XP_PER_SESSION = 200;
/**
 * Client-reported scores (drills until fully receipt-bound, …).
 * Lower rate + hard cap limits leaderboard farming.
 *
 * 3 against a cap of 40 binds at 14 correct — about one full drill group, so
 * the cap rewards finishing one rather than paying out halfway through.
 */
export const XP_PER_CORRECT_CLIENT = 3;
export const MAX_XP_CLIENT_SCORED = 40;
/**
 * Writing/Speaking: band-based award, not client correct_count.
 *
 * `XP_PER_BAND` x the highest band there is, so the cap is the band-9 award
 * rather than a number above every reachable one — it was 40 against a band
 * validated at 9 or under, which is 36, so the cap could never bind and was
 * guarding nothing. It still guards: `computeSessionXp` is called directly by
 * tests and by any future caller that has not validated its input.
 */
export const XP_PER_BAND = 4;
export const MAX_XP_WRITING_SPEAKING = XP_PER_BAND * 9;
/**
 * What an attempt with no usable band is worth.
 *
 * A **floor**, not an alternative. It was applied as an alternative — the
 * banded branch returned `band x 4` and this only ran when there was no band —
 * so the two crossed at band 3.75 and a graded band 3 essay paid 12 against
 * the 15 an ungraded one paid. Submitting work and being told it was weak
 * cannot earn less than submitting work and never hearing back.
 */
export const XP_WRITING_SPEAKING_PARTICIPATION = 15;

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
      return Math.max(
        Math.min(Math.round(band * XP_PER_BAND), MAX_XP_WRITING_SPEAKING),
        XP_WRITING_SPEAKING_PARTICIPATION,
      );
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
