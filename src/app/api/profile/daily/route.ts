import { NextResponse } from "next/server";
import { adminAuth, adminDb } from "@/lib/firebase/admin";
import { cookies } from "next/headers";
import { FieldValue } from "firebase-admin/firestore";
import { getDailyChallenges, CHALLENGE_COLLECTION, CHALLENGE_FIELD } from "@/lib/challenges";

async function getUser() {
  const cookieStore = await cookies();
  const sessionCookie = cookieStore.get("__session")?.value;
  if (!sessionCookie) return null;
  try {
    const decodedClaims = await adminAuth.verifySessionCookie(sessionCookie, true);
    return decodedClaims;
  } catch {
    return null;
  }
}

// ─── GET — returns daily activity + challenge state in one read ───────────────
export async function GET() {
  const user = await getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  try {
    const today = new Date().toISOString().split("T")[0];
    const profileRef = adminDb.collection("profiles").doc(user.uid);
    const activityRef = profileRef.collection("dailyActivity").doc(today);
    const challengeRef = profileRef.collection(CHALLENGE_COLLECTION).doc(today);

    // Parallel reads — activity for progress, challenge doc for completion state
    const [activityDoc, challengeDoc] = await Promise.all([activityRef.get(), challengeRef.get()]);

    const activityData = activityDoc.exists ? activityDoc.data()! : {};
    const problemsSolved: number = activityData.problemsSolved || 0;
    const lessonsCompleted: number = activityData.lessonsCompleted || 0;
    // Read completions from the canonical location (same as home/challenges routes)
    const completedChallengeIds: string[] = challengeDoc.exists
      ? challengeDoc.data()?.[CHALLENGE_FIELD] || []
      : [];

    const todaysChallenges = getDailyChallenges(today);

    const challenges = todaysChallenges.map((c) => {
      const progress = c.type === "solve"
        ? Math.min(problemsSolved, c.goal)
        : Math.min(lessonsCompleted, c.goal);
      return {
        ...c,
        progress,
        done: completedChallengeIds.includes(c.id),
        newlyCompleted: false,
      };
    });

    return NextResponse.json({
      problemsSolved,
      lessonsCompleted,
      completedChallengeIds,
      challenges,
      date: today,
    });
  } catch (error) {
    return NextResponse.json({ error: (error as Error).message }, { status: 500 });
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

// ─── POST — streak login tracking + daily reward claim ───────────────────────
export async function POST(request: Request) {
  const user = await getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  try {
    const body = await request.json();
    const { action } = body;

    const profileRef = adminDb.collection("profiles").doc(user.uid);
    const profileDoc = await profileRef.get();

    if (!profileDoc.exists) {
      return NextResponse.json({ error: "Profile not found" }, { status: 404 });
    }

    const data = profileDoc.data()!;
    const today = new Date().toISOString().split("T")[0];
    const lastLogin = data.lastLoginDate ? data.lastLoginDate.split("T")[0] : null;

    if (action === "login") {
      if (lastLogin === today) {
        return NextResponse.json({ streak: data.streak, message: "Already tracked today" });
      }

      const yesterday = new Date(Date.now() - 86_400_000).toISOString().split("T")[0];

      let lastActiveDayMet = true;
      if (lastLogin) {
        const activityDoc = await profileRef.collection("dailyActivity").doc(lastLogin).get();
        const ps = activityDoc.exists ? (activityDoc.data()?.problemsSolved || 0) : 0;
        lastActiveDayMet = ps >= 3;
      }

      let newStreak = data.streak || 0;
      let usedFreeze = false;
      let streakBrokenReason: string | null = null;

      const updates: Record<string, any> = {};

      if (lastLogin === yesterday && lastActiveDayMet) {
        newStreak += 1;
      } else if (lastLogin === yesterday && !lastActiveDayMet) {
        if ((data.streakFreezes || 0) > 0) {
          newStreak += 1;
          usedFreeze = true;
          updates.streakFreezes = FieldValue.increment(-1);
        } else {
          newStreak = 1;
          streakBrokenReason = "fewer than 3 problems solved";
        }
      } else if (lastLogin && lastLogin < yesterday && (data.streakFreezes || 0) > 0) {
        newStreak += 1;
        usedFreeze = true;
        updates.streakFreezes = FieldValue.increment(-1);
      } else {
        newStreak = 1;
        if (lastLogin && lastLogin < yesterday) streakBrokenReason = "missed a day";
      }

      updates.streak = newStreak;
      updates.longest_streak = Math.max(newStreak, data.longest_streak || 0);
      updates.lastLoginDate = new Date().toISOString();

      await profileRef.update(updates);

      return NextResponse.json({
        streak: newStreak,
        usedFreeze,
        streakBrokenReason,
        message: usedFreeze
          ? "Streak saved by freeze!"
          : streakBrokenReason
            ? `Streak reset: ${streakBrokenReason}`
            : "Streak updated",
      });
    }

    if (action === "claim") {
      const claimedRewards = data.claimedRewards || [];
      if (claimedRewards.includes(today)) {
        return NextResponse.json({ error: "Already claimed today" }, { status: 400 });
      }

      const streak = data.streak || 1;
      const dayOfCycle = ((streak - 1) % 7) + 1;
      const reward = DAILY_REWARDS[dayOfCycle] ?? { xp: 10 };

      const updates: Record<string, any> = {
        claimedRewards: FieldValue.arrayUnion(today),
      };
      if (reward.xp) updates.xp = FieldValue.increment(reward.xp);
      if (reward.freeze) updates.streakFreezes = FieldValue.increment(1);

      await profileRef.update(updates);
      return NextResponse.json({
        ok: true,
        xp_claimed: reward.xp ?? 0,
        freeze_granted: reward.freeze ?? false,
        message: reward.freeze ? "Streak freeze granted!" : `Claimed ${reward.xp} XP!`,
      });
    }

    return NextResponse.json({ error: "Invalid action" }, { status: 400 });
  } catch (error) {
    return NextResponse.json({ error: (error as Error).message }, { status: 500 });
  }
}
