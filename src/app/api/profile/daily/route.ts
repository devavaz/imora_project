import { NextResponse } from "next/server";
import { adminDb } from "@/lib/firebase/admin";
import { getUser } from "@/lib/auth-server";
import { FieldValue } from "firebase-admin/firestore";
import { localDateString, profileTimeZone } from "@/lib/local-day";
import { apiError, apiUnauthorized } from "@/lib/api-error";
import {
  computeStreakAdvance,
  normalizeLoginDay,
  type StreakData,
} from "@/lib/streak";
import {
  rewardForDay,
  rewardPhaseForStreak,
} from "@/lib/daily-rewards";

// ─── GET — returns daily activity + challenge state in one read ───────────────
export async function GET() {
  const user = await getUser();
  if (!user) return apiUnauthorized();

  try {
    const profileRef = adminDb.collection("profiles").doc(user.uid);
    const profileDoc = await profileRef.get();
    const tz = profileTimeZone(profileDoc.exists ? profileDoc.data() : null);
    const today = localDateString(tz);
    const activityRef = profileRef.collection("dailyActivity").doc(today);

    const activityDoc = await activityRef.get();
    const activityData = activityDoc.exists ? activityDoc.data()! : {};
    const problemsSolved: number = activityData.problemsSolved || 0;
    const lessonsCompleted: number = activityData.lessonsCompleted || 0;

    return NextResponse.json({
      problemsSolved,
      lessonsCompleted,
      date: today,
      timezone: tz,
    });
  } catch (error) {
    return apiError(error, "Could not load daily activity");
  }
}

/**
 * Advance the daily streak once per local day. Shared by the `login` and
 * `claim` actions so that either "showing up" signal keeps the streak alive.
 * Idempotent within a day: if `lastLoginDate` is already today it returns
 * `alreadyTracked` with no writes, so login-then-claim never double-counts.
 */
async function advanceStreak(
  profileRef: FirebaseFirestore.DocumentReference,
  data: StreakData,
  tz: string,
  today: string,
) {
  const lastLogin = normalizeLoginDay(data.lastLoginDate, tz);

  // Whether the previous tracked day met the practice goal (≥3 problems).
  let lastActiveDayMet = true;
  if (lastLogin && lastLogin !== today) {
    const activityDoc = await profileRef.collection("dailyActivity").doc(lastLogin).get();
    const ps = activityDoc.exists ? activityDoc.data()?.problemsSolved || 0 : 0;
    lastActiveDayMet = ps >= 3;
  }

  return computeStreakAdvance(data, tz, today, lastActiveDayMet);
}

// ─── POST — streak login tracking + daily reward claim ───────────────────────
export async function POST(request: Request) {
  const user = await getUser();
  if (!user) return apiUnauthorized();

  try {
    const body = await request.json();
    const { action } = body;

    const profileRef = adminDb.collection("profiles").doc(user.uid);
    const profileDoc = await profileRef.get();

    if (!profileDoc.exists) {
      return NextResponse.json({ error: "Profile not found" }, { status: 404 });
    }

    const data = profileDoc.data()!;
    const tz = profileTimeZone(data);
    const today = localDateString(tz);

    if (action === "login") {
      const outcome = await advanceStreak(profileRef, data, tz, today);
      if (outcome.alreadyTracked) {
        return NextResponse.json({ streak: outcome.streak, message: "Already tracked today" });
      }

      const updates: Record<string, unknown> = { ...outcome.updates };
      if (outcome.freezeDelta) updates.streakFreezes = FieldValue.increment(outcome.freezeDelta);

      await profileRef.update(updates);

      return NextResponse.json({
        streak: outcome.streak,
        usedFreeze: outcome.usedFreeze,
        streakBrokenReason: outcome.streakBrokenReason,
        message: outcome.usedFreeze
          ? "Streak saved by freeze!"
          : outcome.streakBrokenReason
            ? `Streak reset: ${outcome.streakBrokenReason}`
            : "Streak updated",
      });
    }

    if (action === "claim") {
      const claimedRewards: string[] = data.claimedRewards || [];
      // claimedRewards store local YYYY-MM-DD; also accept legacy ISO prefixes.
      const alreadyClaimed = claimedRewards.some((d) => {
        if (d === today) return true;
        // legacy: full ISO stored by mistake
        return normalizeLoginDay(d, tz) === today;
      });
      if (alreadyClaimed) {
        return NextResponse.json({ error: "Already claimed today" }, { status: 400 });
      }

      // Claiming the daily bonus also counts as showing up: advance the streak
      // (idempotent if `login` already ran today) so the reward and streak stay
      // in sync even when the background login ping never fired.
      const outcome = await advanceStreak(profileRef, data, tz, today);

      const streak = outcome.streak || 1;
      const phase = rewardPhaseForStreak(streak);
      const reward = rewardForDay(phase.rewardDay);

      const updates: Record<string, unknown> = {
        ...outcome.updates,
        claimedRewards: FieldValue.arrayUnion(today),
      };
      if (reward.xp) updates.xp = FieldValue.increment(reward.xp);

      // Fold the reward freeze (+1) into any streak-rescue freeze delta (−1) so
      // a single increment is written rather than one clobbering the other.
      const freezeDelta = outcome.freezeDelta + (reward.freeze ? 1 : 0);
      if (freezeDelta) updates.streakFreezes = FieldValue.increment(freezeDelta);

      await profileRef.update(updates);
      return NextResponse.json({
        ok: true,
        xp_claimed: reward.xp ?? 0,
        freeze_granted: reward.freeze ?? false,
        streak,
        dayOfCycle: phase.rewardDay,
        phaseLength: phase.length,
        phaseDay: phase.day,
        usedFreeze: outcome.usedFreeze,
        streakBrokenReason: outcome.streakBrokenReason,
        message: reward.freeze ? "Streak freeze granted!" : `Claimed ${reward.xp} XP!`,
      });
    }

    return NextResponse.json({ error: "Invalid action" }, { status: 400 });
  } catch (error) {
    return apiError(error, "Could not update daily progress");
  }
}
