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

export async function GET() {
  const user = await getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  try {
    const today = new Date().toISOString().split("T")[0];

    const activityRef = adminDb.collection("profiles").doc(user.uid).collection("dailyActivity").doc(today);
    const challengeRef = adminDb.collection("profiles").doc(user.uid).collection(CHALLENGE_COLLECTION).doc(today);

    // Parallel reads — one round trip
    const [activityDoc, challengeDoc] = await Promise.all([activityRef.get(), challengeRef.get()]);

    const activityData = activityDoc.exists ? activityDoc.data() : {};
    const problemsSolved: number = activityData?.problemsSolved || 0;
    const lessonsCompleted: number = activityData?.lessonsCompleted || 0;
    const completedIds: string[] = challengeDoc.exists ? challengeDoc.data()?.[CHALLENGE_FIELD] || [] : [];

    const todaysChallenges = getDailyChallenges(today);

    // Skip transaction entirely if user has done nothing today — no challenge can be newly complete
    if (problemsSolved === 0 && lessonsCompleted === 0) {
      const mergedChallenges = todaysChallenges.map((challenge) => ({
        ...challenge,
        progress: 0,
        done: completedIds.includes(challenge.id),
        newlyCompleted: false,
      }));
      return NextResponse.json({ challenges: mergedChallenges });
    }

    // Atomically detect newly-completed challenges and grant XP — transaction
    // prevents double-granting when React Query fires concurrent requests.
    const actuallyNewIds: string[] = [];
    await adminDb.runTransaction(async (tx) => {
      const freshChallenge = await tx.get(challengeRef);
      const storedIds: string[] = freshChallenge.exists
        ? freshChallenge.data()?.[CHALLENGE_FIELD] || []
        : [];

      const toGrant = todaysChallenges.filter((c) => {
        if (storedIds.includes(c.id)) return false;
        const progress = c.type === "solve" ? problemsSolved : lessonsCompleted;
        return progress >= c.goal;
      });

      if (toGrant.length === 0) return;

      const totalXp = toGrant.reduce((sum, c) => sum + c.xp, 0);
      const newIds = toGrant.map((c) => c.id);

      tx.set(challengeRef, { [CHALLENGE_FIELD]: FieldValue.arrayUnion(...newIds) }, { merge: true });
      tx.update(adminDb.collection("profiles").doc(user.uid), {
        xp: FieldValue.increment(totalXp),
      });

      actuallyNewIds.push(...newIds);
    });

    // Merge actuallyNewIds into our local completedIds for the response
    actuallyNewIds.forEach((id) => {
      if (!completedIds.includes(id)) completedIds.push(id);
    });

    const mergedChallenges = todaysChallenges.map((challenge) => {
      const progress = challenge.type === "solve"
        ? Math.min(problemsSolved, challenge.goal)
        : Math.min(lessonsCompleted, challenge.goal);
      const done = completedIds.includes(challenge.id);
      return {
        ...challenge,
        progress,
        done,
        newlyCompleted: actuallyNewIds.includes(challenge.id),
      };
    });

    return NextResponse.json({ challenges: mergedChallenges });
  } catch (error) {
    return NextResponse.json({ error: (error as Error).message }, { status: 500 });
  }
}
