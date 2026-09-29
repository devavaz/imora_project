import { NextResponse } from "next/server";
import { db, FieldValue, type DocRef, type Tx } from "@/lib/db";
import { getUser } from "@/lib/auth-server";
import { localDateString, profileTimeZone } from "@/lib/local-day";
import { apiError, apiUnauthorized } from "@/lib/api-error";
import {
  computeStreakAdvance,
  dailyRewardState,
  hasClaimedOn,
  STREAK_MIN_PROBLEMS,
  type ClaimData,
  type StreakData,
} from "@/lib/streak";
import {
  MAX_STREAK_FREEZES,
  rewardChipLabel,
  rewardForDay,
  rewardPhaseForStreak,
  resolveReward,
} from "@/lib/daily-rewards";
import { callerKey, checkRateLimit } from "@/lib/rate-limit";
import { invalidateHomePayload } from "@/lib/home-data";
import { dayXpIncrement } from "@/lib/daily-xp";

/**
 * Days of claim history kept on the profile. `lastClaimDate` is the
 * authoritative "did they claim today" flag; this array is only a short trail
 * for the UI. Left uncapped it grew one string per day forever inside the
 * hottest document in the product — read on every home load and inside every
 * session-write transaction.
 */
const CLAIM_HISTORY_LIMIT = 60;

function claimHistory(data: ClaimData, today: string): string[] {
  const prev = Array.isArray(data.claimedRewards)
    ? data.claimedRewards.filter((d): d is string => typeof d === "string")
    : [];
  return [...new Set([...prev, today])].sort().slice(-CLAIM_HISTORY_LIMIT);
}

// ─── GET — daily activity + the authoritative reward state in one read ───────
export async function GET(req: Request) {
  const user = await getUser();
  if (!user) return apiUnauthorized();
  const limited = await checkRateLimit(callerKey(req, user.uid), {
    scope: "profile.daily.get",
    limit: 60,
    windowMs: 60_000,
  });
  if (limited) return limited;

  try {
    const profileRef = db.collection("profiles").doc(user.uid);
    const profileDoc = await profileRef.get();
    const data = (profileDoc.exists ? profileDoc.data()! : {}) as ClaimData;
    const tz = profileTimeZone(profileDoc.exists ? profileDoc.data() : null);
    const today = localDateString(tz);

    const activityDoc = await profileRef
      .collection("dailyActivity")
      .doc(today)
      .get();
    const activityData = activityDoc.exists ? activityDoc.data()! : {};
    const problemsSolved: number = activityData.problemsSolved || 0;
    const lessonsCompleted: number = activityData.lessonsCompleted || 0;

    const state = dailyRewardState(data, tz, today, problemsSolved);
    // Preview the *actual* payout, freeze ceiling included, so the card never
    // advertises a freeze the bank has no room for.
    const payout = resolveReward(state.reward, (data.streakFreezes as number) || 0);

    return NextResponse.json({
      problemsSolved,
      lessonsCompleted,
      date: today,
      timezone: tz,
      streak: state.currentStreak,
      claimableStreak: state.claimableStreak,
      streakFreezes: (data.streakFreezes as number) || 0,
      maxStreakFreezes: MAX_STREAK_FREEZES,
      earnedToday: state.earnedToday,
      claimedToday: state.claimedToday,
      canClaim: state.canClaim,
      problemsRemaining: state.problemsRemaining,
      minProblems: STREAK_MIN_PROBLEMS,
      reward: {
        day: state.rewardDay,
        phaseLength: state.phase.length,
        phaseDay: state.phase.day,
        label: rewardChipLabel(state.reward),
        xp: payout.xp,
        freeze: payout.freeze,
        freezeConverted: payout.freezeConverted,
        special: payout.special,
      },
    });
  } catch (error) {
    return apiError(error, "Could not load daily activity");
  }
}

/**
 * Advance the daily streak once per local day. Driven by *today's* activity:
 * a day counts once the practice bar (one problem) is met, or `force` is set.
 * Idempotent within a day: if `lastLoginDate` is already today it returns
 * `alreadyTracked` with no writes, so practice-then-login-then-claim never
 * double-counts.
 */
async function advanceStreak(
  profileRef: DocRef,
  data: StreakData,
  tz: string,
  today: string,
  force = false,
) {
  let todayGoalMet = force;
  if (!todayGoalMet) {
    const activityDoc = await profileRef.collection("dailyActivity").doc(today).get();
    const ps = activityDoc.exists ? activityDoc.data()?.problemsSolved || 0 : 0;
    todayGoalMet = ps >= STREAK_MIN_PROBLEMS;
  }

  return computeStreakAdvance(data, tz, today, todayGoalMet);
}

type ClaimResult =
  | { ok: false; status: number; body: Record<string, unknown> }
  | { ok: true; body: Record<string, unknown> };

/**
 * Claim runs inside a transaction: the profile row is taken `FOR UPDATE`, so the
 * already-claimed check and the XP/freeze increments cannot interleave. Read as
 * a plain get-then-update (what this used to be), two concurrent POSTs — a
 * double-click, or a client retry on a slow response — both saw an unclaimed
 * profile and both incremented XP.
 */
async function claimDailyReward(
  profileRef: DocRef,
  tz: string,
  today: string,
): Promise<ClaimResult> {
  return db.runTransaction(async (tx: Tx) => {
    const snap = await tx.get(profileRef);
    if (!snap.exists) {
      return { ok: false as const, status: 404, body: { error: "Profile not found" } };
    }
    const data = snap.data()! as ClaimData;

    if (hasClaimedOn(data, tz, today)) {
      return {
        ok: false as const,
        status: 409,
        body: { error: "Already claimed today" },
      };
    }

    // All reads must precede writes inside the transaction.
    const activityRef = profileRef.collection("dailyActivity").doc(today);
    const activitySnap = await tx.get(activityRef);
    const problemsSolved: number = activitySnap.exists
      ? activitySnap.data()?.problemsSolved || 0
      : 0;
    if (problemsSolved < STREAK_MIN_PROBLEMS) {
      return {
        ok: false as const,
        status: 400,
        body: {
          error: "Practice first",
          remaining: STREAK_MIN_PROBLEMS - problemsSolved,
        },
      };
    }

    // The practice bar is met, so the day is earned by definition — force the
    // advance instead of re-reading the activity doc we just read.
    const outcome = computeStreakAdvance(data, tz, today, true);

    const streak = Math.max(1, outcome.streak);
    const phase = rewardPhaseForStreak(streak);
    // Freezes still on the profile *after* any rescue this advance spent —
    // that is the balance the ceiling applies to.
    const freezesHeld = Math.max(
      0,
      ((data.streakFreezes as number) || 0) + outcome.freezeDelta,
    );
    const reward = resolveReward(rewardForDay(phase.rewardDay), freezesHeld);

    const updates: Record<string, unknown> = {
      ...outcome.updates,
      lastClaimDate: today,
      claimedRewards: claimHistory(data, today),
    };
    if (reward.xp) updates.xp = FieldValue.increment(reward.xp);

    // Fold the reward freeze (+1) into any streak-rescue delta (−n) so a single
    // increment is written rather than one clobbering the other.
    const freezeDelta = outcome.freezeDelta + (reward.freeze ? 1 : 0);
    if (freezeDelta) updates.streakFreezes = FieldValue.increment(freezeDelta);

    tx.set(profileRef, updates, { merge: true });

    // The claim is XP the learner earned today, so it belongs on the day's row
    // beside practice and lessons — that counter is what the dashboard sums for
    // "XP this week" (`lib/daily-xp.ts`). The row is guaranteed to exist here:
    // the claim is gated on it already holding `STREAK_MIN_PROBLEMS`.
    if (reward.xp) {
      tx.set(
        activityRef,
        { ...dayXpIncrement(reward.xp), date: today, timezone: tz },
        { merge: true },
      );
    }

    return {
      ok: true as const,
      body: {
        ok: true,
        xp_claimed: reward.xp,
        freeze_granted: reward.freeze,
        freeze_converted: reward.freezeConverted,
        streak,
        streakFreezes: Math.max(0, freezesHeld + (reward.freeze ? 1 : 0)),
        maxStreakFreezes: MAX_STREAK_FREEZES,
        dayOfCycle: phase.rewardDay,
        phaseLength: phase.length,
        phaseDay: phase.day,
        usedFreeze: outcome.usedFreeze,
        freezesUsed: outcome.freezesUsed,
        streakBrokenReason: outcome.streakBrokenReason,
        message: reward.freeze
          ? `Streak freeze granted${reward.xp ? ` +${reward.xp} XP` : ""}!`
          : reward.freezeConverted
            ? `Freeze bank full — took ${reward.xp} XP instead!`
            : `Claimed ${reward.xp} XP!`,
      },
    };
  });
}

// ─── POST — streak login tracking + daily reward claim ───────────────────────
export async function POST(request: Request) {
  const user = await getUser();
  if (!user) return apiUnauthorized();
  const limited = await checkRateLimit(callerKey(request, user.uid), {
    scope: "profile.daily.post",
    limit: 20,
    windowMs: 60_000,
  });
  if (limited) return limited;

  try {
    const body = await request.json();
    const { action } = body;

    const profileRef = db.collection("profiles").doc(user.uid);

    if (action === "claim") {
      // Resolve the timezone off a cheap read; the transaction re-reads the
      // profile under a lock, so this value is only used to pick the local day.
      const tzDoc = await profileRef.get();
      if (!tzDoc.exists) {
        return NextResponse.json({ error: "Profile not found" }, { status: 404 });
      }
      const tz = profileTimeZone(tzDoc.data());
      const today = localDateString(tz);
      const result = await claimDailyReward(profileRef, tz, today);
      invalidateHomePayload(user.uid);
      return result.ok
        ? NextResponse.json(result.body)
        : NextResponse.json(result.body, { status: result.status });
    }

    const profileDoc = await profileRef.get();
    if (!profileDoc.exists) {
      return NextResponse.json({ error: "Profile not found" }, { status: 404 });
    }

    const data = profileDoc.data()!;
    const tz = profileTimeZone(data);
    const today = localDateString(tz);

    if (action === "login") {
      // Unlocked pre-check keeps the common case (already counted, or not yet
      // earned) at two plain reads. Anything to write is recomputed under the
      // profile lock: the rescue's `freezeDelta` is an increment, so two tabs
      // logging in at once — or a login racing a session submit, which advances
      // the same streak in its own transaction — each spent the freezes again.
      const precheck = await advanceStreak(profileRef, data, tz, today);
      const outcome =
        precheck.alreadyTracked || Object.keys(precheck.updates).length === 0
          ? precheck
          : await db.runTransaction(async (tx: Tx) => {
              const snap = await tx.get(profileRef);
              const locked = (snap.exists ? snap.data() : data) as StreakData;
              const activitySnap = await tx.get(profileRef.collection("dailyActivity").doc(today));
              const ps = activitySnap.exists ? activitySnap.data()?.problemsSolved || 0 : 0;
              const next = computeStreakAdvance(locked, tz, today, ps >= STREAK_MIN_PROBLEMS);
              if (!next.alreadyTracked && Object.keys(next.updates).length > 0) {
                const updates: Record<string, unknown> = { ...next.updates };
                if (next.freezeDelta) updates.streakFreezes = FieldValue.increment(next.freezeDelta);
                tx.update(profileRef, updates);
              }
              return next;
            });
      // Nothing to write when the day is already counted, or not yet earned
      // (fewer than the daily bar) — the streak advances when practice hits the
      // goal or the reward is claimed, not merely on page load.
      if (outcome.alreadyTracked || Object.keys(outcome.updates).length === 0) {
        return NextResponse.json({
          streak: outcome.streak,
          message: outcome.alreadyTracked
            ? "Already tracked today"
            : "Streak pending today's practice",
        });
      }

      invalidateHomePayload(user.uid);

      return NextResponse.json({
        streak: outcome.streak,
        usedFreeze: outcome.usedFreeze,
        freezesUsed: outcome.freezesUsed,
        streakBrokenReason: outcome.streakBrokenReason,
        message: outcome.usedFreeze
          ? outcome.freezesUsed > 1
            ? `Streak saved by ${outcome.freezesUsed} freezes!`
            : "Streak saved by freeze!"
          : outcome.streakBrokenReason
            ? `Streak reset: ${outcome.streakBrokenReason}`
            : "Streak updated",
      });
    }

    return NextResponse.json({ error: "Invalid action" }, { status: 400 });
  } catch (error) {
    return apiError(error, "Could not update daily progress");
  }
}
