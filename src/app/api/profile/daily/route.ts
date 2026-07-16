import { NextResponse } from "next/server";
import { adminDb } from "@/lib/firebase/admin";
import { getUser } from "@/lib/auth-server";
import { FieldValue } from "firebase-admin/firestore";
import { localDateString, localYesterday, profileTimeZone } from "@/lib/local-day";
import { apiError, apiUnauthorized } from "@/lib/api-error";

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

// Reward schedule — must match client-side display in home/page.tsx
const DAILY_REWARDS: Record<number, { xp?: number; freeze?: boolean }> = {
  1: { xp: 10 },
  2: { xp: 15 },
  3: { xp: 20 },
  4: { freeze: true },
  5: { xp: 30 },
  6: { xp: 40 },
  7: { xp: 100 },
};

type StreakData = {
  streak?: number;
  longest_streak?: number;
  streakFreezes?: number;
  lastLoginDate?: unknown;
};

type StreakOutcome = {
  /** Streak was already advanced for `today` — no writes needed. */
  alreadyTracked: boolean;
  streak: number;
  /** Profile fields to write (streak/longest_streak/lastLoginDate); excludes streakFreezes. */
  updates: Record<string, unknown>;
  /** Net change to apply to streakFreezes (−1 when a freeze rescued the streak). */
  freezeDelta: number;
  usedFreeze: boolean;
  streakBrokenReason: string | null;
};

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
): Promise<StreakOutcome> {
  const lastLogin = data.lastLoginDate ? String(data.lastLoginDate).slice(0, 10) : null;
  if (lastLogin === today) {
    return {
      alreadyTracked: true,
      streak: data.streak || 0,
      updates: {},
      freezeDelta: 0,
      usedFreeze: false,
      streakBrokenReason: null,
    };
  }

  const yesterday = localYesterday(tz);

  let lastActiveDayMet = true;
  if (lastLogin) {
    const activityDoc = await profileRef.collection("dailyActivity").doc(lastLogin).get();
    const ps = activityDoc.exists ? activityDoc.data()?.problemsSolved || 0 : 0;
    lastActiveDayMet = ps >= 3;
  }

  let newStreak = data.streak || 0;
  let freezeDelta = 0;
  let usedFreeze = false;
  let streakBrokenReason: string | null = null;

  if (lastLogin === yesterday && lastActiveDayMet) {
    newStreak += 1;
  } else if (lastLogin === yesterday && !lastActiveDayMet) {
    if ((data.streakFreezes || 0) > 0) {
      newStreak += 1;
      usedFreeze = true;
      freezeDelta = -1;
    } else {
      newStreak = 1;
      streakBrokenReason = "fewer than 3 problems solved";
    }
  } else if (lastLogin && lastLogin < yesterday && (data.streakFreezes || 0) > 0) {
    newStreak += 1;
    usedFreeze = true;
    freezeDelta = -1;
  } else {
    newStreak = 1;
    if (lastLogin && lastLogin < yesterday) streakBrokenReason = "missed a day";
  }

  return {
    alreadyTracked: false,
    streak: newStreak,
    updates: {
      streak: newStreak,
      longest_streak: Math.max(newStreak, data.longest_streak || 0),
      lastLoginDate: new Date().toISOString(),
    },
    freezeDelta,
    usedFreeze,
    streakBrokenReason,
  };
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
      const claimedRewards = data.claimedRewards || [];
      if (claimedRewards.includes(today)) {
        return NextResponse.json({ error: "Already claimed today" }, { status: 400 });
      }

      // Claiming the daily bonus also counts as showing up: advance the streak
      // (idempotent if `login` already ran today) so the reward and streak stay
      // in sync even when the background login ping never fired.
      const outcome = await advanceStreak(profileRef, data, tz, today);

      const streak = outcome.streak || 1;
      const dayOfCycle = ((streak - 1) % 7) + 1;
      const reward = DAILY_REWARDS[dayOfCycle] ?? { xp: 10 };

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
