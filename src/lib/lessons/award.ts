/**
 * The one place a completed lesson turns into XP.
 *
 * Before this module, `/api/courses/lesson-progress` was the only lesson that
 * paid anything, and it paid *less* than the rest of the app understood: XP and
 * a `completedLessons` counter, but no streak day, no ranked XP, and no home
 * cache invalidation — so finishing three lessons could leave the streak at
 * zero and the leaderboard blind. Admission package lessons, the `/grammar`
 * grammar nodes and The Road paid nothing at all.
 *
 * Everything a lesson is worth now lands in one transaction:
 *
 *   - profile `xp` + `completedLessons`, once per lesson key, forever
 *   - the day's `dailyActivity` row (lessons, study seconds, problems solved)
 *   - the streak, through the same `computeStreakAdvance` a practice session uses
 *   - ranked (leaderboard) XP, under the same per-day cap
 *
 * Idempotency is the completion map, not a client flag: a key already in
 * `courseProgress` is a no-op that reports `firstTime: false`. Clearing
 * localStorage, replaying the request, or opening the lesson on a second
 * device all hit that same guard.
 */

import { db, FieldValue } from "@/lib/db";
import { localDateString, profileTimeZone } from "@/lib/local-day";
import { computeStreakAdvance, STREAK_MIN_PROBLEMS, type StreakData } from "@/lib/streak";
import { applyRankedXp } from "@/lib/leaderboard/record";
import { currentSeason, SEASON_TZ } from "@/lib/leaderboard/season";
import { DEFAULT_TIER } from "@/lib/leaderboard/leagues";
import { invalidateHomePayload } from "@/lib/home-data";
import { XP_PER_LESSON } from "@/lib/curriculum-core";
import { isValidLessonKey } from "@/lib/lessons/keys";
import { dayXpIncrement } from "@/lib/daily-xp";

/**
 * Study time credited when a lesson does not declare its own. Lessons are not
 * timed yet, so the declared `minutes` stands in — this is what feeds the home
 * "Studied · 7 days" graph.
 */
export const FALLBACK_LESSON_MINUTES = 10;

/** A lesson cannot claim more study time than a long sitting. */
const MAX_LESSON_MINUTES = 90;

export interface AwardLessonInput {
  uid: string;
  /** Namespaced completion key — build it with `@/lib/lessons/keys`. */
  key: string;
  /** Declared reading time; clamped, and only credited on the first completion. */
  minutes?: number | null;
  /** Override the payout. Defaults to the shared per-lesson rate. */
  xp?: number;
}

export interface AwardLessonResult {
  /** False when the lesson was already completed — nothing was written. */
  firstTime: boolean;
  xpEarned: number;
  /** Profile XP after the write (what the client should animate toward). */
  xp: number;
  streak: number;
  /**
   * The learner's local calendar day, as this write computed it.
   *
   * Returned rather than recomputed by the caller: the study-plan tick has to
   * probe the same day this completion was filed under, and deriving it a
   * second time means a second profile read for the timezone — and a chance
   * for the two to disagree across a midnight boundary.
   */
  day: string;
}

export function lessonMinutes(minutes?: number | null): number {
  const n = Math.round(Number(minutes) || FALLBACK_LESSON_MINUTES);
  return Math.min(Math.max(1, n), MAX_LESSON_MINUTES);
}

export async function awardLessonCompletion(
  input: AwardLessonInput,
): Promise<AwardLessonResult> {
  if (!isValidLessonKey(input.key)) {
    throw new Error(`awardLessonCompletion: unusable lesson key "${input.key}"`);
  }
  const xpAward = Math.max(0, Math.round(input.xp ?? XP_PER_LESSON));
  const seconds = lessonMinutes(input.minutes) * 60;
  const profileRef = db.collection("profiles").doc(input.uid);

  const result = await db.runTransaction<AwardLessonResult>(async (tx) => {
    const snap = await tx.get(profileRef);
    const profile = (snap.exists ? snap.data() : null) ?? {};
    const progress = (profile.courseProgress as Record<string, unknown> | undefined) ?? {};
    const currentXp = Number(profile.xp) || 0;
    const currentStreak = Number(profile.streak) || 0;

    // Local calendar day, not UTC: home reads dailyActivity by the profile's
    // timezone, so a UTC key would park UZ evening study on the wrong bar.
    // Computed before the idempotence check, because a re-finish still has to
    // tell its caller which day to look at.
    const tz = profileTimeZone(profile);
    const today = localDateString(tz);

    if (progress[input.key]) {
      return {
        firstTime: false,
        xpEarned: 0,
        xp: currentXp,
        streak: currentStreak,
        day: today,
      };
    }

    const dailyRef = profileRef.collection("dailyActivity").doc(today);

    // Every read first — the store forbids reads after writes in a transaction.
    const dailySnap = await tx.get(dailyRef);
    const problemsToday =
      (dailySnap.exists ? Number(dailySnap.data()?.problemsSolved) || 0 : 0) + 1;

    // A finished lesson is a day's work: it earns the streak day on the same
    // bar (`STREAK_MIN_PROBLEMS`) a drill or an exam does. Before this, a
    // learner could read four lessons and still be told they had done nothing.
    const streakOutcome = computeStreakAdvance(
      profile as StreakData,
      tz,
      today,
      problemsToday >= STREAK_MIN_PROBLEMS,
    );

    // Ranked XP shares the practice-session path (and its daily cap), so
    // lessons cannot outrun papers on the board. The day key is the *season's*
    // timezone — the season is a shared object.
    if (xpAward > 0) {
      await applyRankedXp(tx, {
        uid: input.uid,
        displayName: String(profile.displayName || "Student"),
        tier: String(profile.leagueTier || DEFAULT_TIER),
        seasonId: currentSeason().id,
        xpEarned: xpAward,
        today: localDateString(SEASON_TZ),
        nowIso: new Date().toISOString(),
      });
    }

    const profileUpdate: Record<string, unknown> = {
      // Dotted path, NOT `{ courseProgress: { [key]: true } }`. The document
      // store's set-with-merge replaces top-level keys instead of deep-merging
      // maps (`lib/db/patch.ts`), so the object form overwrote the whole
      // completion map with a single entry on every lesson — losing the
      // learner's progress *and* re-arming the XP guard for every lesson they
      // had already been paid for. The dotted form writes one field.
      [`courseProgress.${input.key}`]: true,
      completedLessons: FieldValue.increment(1),
      last_active_date: today,
    };
    if (xpAward > 0) profileUpdate.xp = FieldValue.increment(xpAward);
    // Empty {} when today was already earned.
    Object.assign(profileUpdate, streakOutcome.updates);
    if (streakOutcome.freezeDelta) {
      profileUpdate.streakFreezes = FieldValue.increment(streakOutcome.freezeDelta);
    }
    tx.set(profileRef, profileUpdate, { merge: true });

    tx.set(
      dailyRef,
      {
        lessonsCompleted: FieldValue.increment(1),
        lessonSeconds: FieldValue.increment(seconds),
        problemsSolved: FieldValue.increment(1),
        // The dashboard's "XP this week" reads this counter, not the practice
        // session list a lesson never joins — without it, a week of lessons
        // moved the XP total and left the weekly bar at zero.
        ...(xpAward > 0 ? dayXpIncrement(xpAward) : {}),
        date: today,
        timezone: tz,
      },
      { merge: true },
    );

    return {
      firstTime: true,
      xpEarned: xpAward,
      xp: currentXp + xpAward,
      streak: streakOutcome.streak,
      day: today,
    };
  });

  // The home payload caches XP, the study graph and the streak together — all
  // three just moved.
  if (result.firstTime) invalidateHomePayload(input.uid);
  return result;
}
