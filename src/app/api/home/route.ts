import { NextResponse } from "next/server";
import { adminAuth, adminDb } from "@/lib/firebase/admin";
import { cookies } from "next/headers";
import { FieldValue } from "firebase-admin/firestore";
import { getCourse, getLesson, getAdjacentLessons } from "@/lib/courses";
import { getCachedLeaderboard } from "@/lib/leaderboard-cache";
import { getDailyChallenges, CHALLENGE_COLLECTION, CHALLENGE_FIELD } from "@/lib/challenges";

export const dynamic = "force-dynamic";

async function getUser() {
  const cookieStore = await cookies();
  const sessionCookie = cookieStore.get("__session")?.value;
  if (!sessionCookie) return null;
  try {
    return await adminAuth.verifySessionCookie(sessionCookie, true);
  } catch {
    return null;
  }
}


// ─── GET /api/home ────────────────────────────────────────────────────────────
export async function GET() {
  const user = await getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  try {
    const today = new Date().toISOString().split("T")[0];
    const uid = user.uid;

    const profileRef = adminDb.collection("profiles").doc(uid);
    const activityRef = profileRef.collection("dailyActivity").doc(today);
    const challengeRef = profileRef.collection(CHALLENGE_COLLECTION).doc(today);

    // ── 3 parallel reads + leaderboard (cached) ───────────────────────────────
    const [profileDoc, activityDoc, challengeDoc, courseSnapshot, leaderboard] =
      await Promise.all([
        profileRef.get(),
        activityRef.get(),
        challengeRef.get(),
        adminDb.collection("users").doc(uid).collection("courses")
          .orderBy("lastAccessedAt", "desc").limit(1).get(),
        getCachedLeaderboard(uid),
      ]);

    // ── Profile ───────────────────────────────────────────────────────────────
    let profileData = profileDoc.exists ? profileDoc.data()! : null;
    if (!profileData) {
      // Fetch the latest Auth user record to get the displayName
      // (session cookie may not have it yet if profile was just created)
      const freshUser = await adminAuth.getUser(uid);
      const now = new Date().toISOString();
      profileData = {
        displayName: freshUser.displayName || user.name || "Student",
        email: user.email || "",
        xp: 0, coins: 0, streak: 0, longest_streak: 0, level: 1,
        joined_date: now, lastLoginDate: now, completedLessons: 0, claimedRewards: [],
      };
      await profileRef.set(profileData);
    } else if (profileData.displayName === "Student") {
      // Fix profiles that were created before displayName was available
      const freshUser = await adminAuth.getUser(uid);
      if (freshUser.displayName) {
        profileData.displayName = freshUser.displayName;
        await profileRef.update({ displayName: freshUser.displayName });
      }
    }

    // ── Daily activity ────────────────────────────────────────────────────────
    const activityData = activityDoc.exists ? activityDoc.data()! : {};
    const problemsSolved: number = activityData.problemsSolved || 0;
    const lessonsCompleted: number = activityData.lessonsCompleted || 0;

    // ── Challenges ────────────────────────────────────────────────────────────
    const completedIds: string[] = challengeDoc.exists
      ? challengeDoc.data()?.[CHALLENGE_FIELD] || []
      : [];

    const todaysChallenges = getDailyChallenges(today);
    const newlyCompletedIds: string[] = [];

    // Only run transaction if user has done any activity today
    if (problemsSolved > 0 || lessonsCompleted > 0) {
      const toCheck = todaysChallenges.filter(c => !completedIds.includes(c.id));
      const canGrant = toCheck.filter(c => {
        const p = c.type === "solve" ? problemsSolved : lessonsCompleted;
        return p >= c.goal;
      });

      if (canGrant.length > 0) {
        await adminDb.runTransaction(async (tx) => {
          const fresh = await tx.get(challengeRef);
          const stored: string[] = fresh.exists ? fresh.data()?.[CHALLENGE_FIELD] || [] : [];
          const stillNew = canGrant.filter(c => !stored.includes(c.id));
          if (!stillNew.length) return;

          const totalXp = stillNew.reduce((sum, c) => sum + c.xp, 0);
          const newIds = stillNew.map(c => c.id);

          tx.set(challengeRef, { [CHALLENGE_FIELD]: FieldValue.arrayUnion(...newIds) }, { merge: true });
          tx.update(profileRef, { xp: FieldValue.increment(totalXp) });
          newlyCompletedIds.push(...newIds);
        });

        newlyCompletedIds.forEach(id => {
          if (!completedIds.includes(id)) completedIds.push(id);
        });
      }
    }

    const challenges = todaysChallenges.map(c => ({
      ...c,
      progress: c.type === "solve"
        ? Math.min(problemsSolved, c.goal)
        : Math.min(lessonsCompleted, c.goal),
      done: completedIds.includes(c.id),
      newlyCompleted: newlyCompletedIds.includes(c.id),
    }));

    // ── Active course ─────────────────────────────────────────────────────────
    let activeCourse = null;
    if (!courseSnapshot.empty) {
      const pd = courseSnapshot.docs[0].data();
      const course = getCourse(pd.courseSlug);
      if (course) {
        const currentLesson = getLesson(pd.courseSlug, pd.lastLessonSlug);
        const adjacent = getAdjacentLessons(pd.courseSlug, pd.lastLessonSlug);
        const completedCount = pd.completedLessons?.length || 0;
        const totalCount = course.lessons.length;
        activeCourse = {
          ...pd,
          courseTitle: course.title,
          lessonTitle: currentLesson?.title || "Next Lesson",
          lessonDuration: currentLesson?.duration || null,
          progressPercent: Math.round((completedCount / totalCount) * 100),
          completedCount,
          totalCount,
          remainingLessons: totalCount - completedCount,
          lastAccessedAt: pd.lastAccessedAt?.toDate?.()?.toISOString() ?? null,
          nextLesson: adjacent.next ? { slug: adjacent.next.lessonSlug, title: adjacent.next.title } : null,
        };
      } else {
        activeCourse = pd;
      }
    }

    return NextResponse.json({
      profile: profileData,
      activeCourse,
      leaderboard,
      dailyActivity: { problemsSolved, lessonsCompleted },
      challenges,
    });
  } catch (error) {
    return NextResponse.json({ error: (error as Error).message }, { status: 500 });
  }
}
