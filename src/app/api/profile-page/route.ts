import { NextResponse } from "next/server";
import { adminAuth, adminDb } from "@/lib/firebase/admin";
import { cookies } from "next/headers";
import { getCourse } from "@/lib/courses";
import { getCachedLeaderboard, getUserRankFromCache } from "@/lib/leaderboard-cache";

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

export async function GET() {
  const user = await getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  try {
    const uid = user.uid;
    const profileRef = adminDb.collection("profiles").doc(uid);

    // ── 2 parallel reads ──────────────────────────────────────────────────────
    const [profileDoc, coursesSnapshot] = await Promise.all([
      profileRef.get(),
      adminDb.collection("users").doc(uid).collection("courses").get(),
    ]);

    // ── Profile ───────────────────────────────────────────────────────────────
    let profileData = profileDoc.exists ? profileDoc.data()! : null;
    if (!profileData) {
      const freshUser = await adminAuth.getUser(uid);
      const now = new Date().toISOString();
      profileData = {
        displayName: freshUser.displayName || user.name || "Student",
        email: user.email || "",
        xp: 0, coins: 0, streak: 0, longest_streak: 0, level: 1,
        joined_date: now, lastLoginDate: now, completedLessons: 0,
        claimedRewards: [], bookmarks: [], todos: [], notes: "", satTestDate: "",
      };
      await profileRef.set(profileData);
    }

    // Bookmarks live in the profile doc — no extra read needed
    const bookmarks: any[] = profileData.bookmarks || [];

    // ── Courses ───────────────────────────────────────────────────────────────
    const courses = coursesSnapshot.docs.map(doc => {
      const data = doc.data();
      const courseDef = getCourse(data.courseSlug);
      const totalCount = courseDef?.lessons.length || 1;
      const completedCount = data.completedLessons?.length || 0;
      return {
        courseSlug: data.courseSlug,
        name: courseDef?.title || data.courseSlug,
        progress: Math.round((completedCount / totalCount) * 100),
        completedCount,
        totalCount,
      };
    });

    // ── Rank — try cache first, warm it if cold ───────────────────────────────
    let rank: number | null = getUserRankFromCache(uid);
    if (rank === null) {
      // Cache is cold — warm it (one collection scan, then cached 10 min)
      const leaderboard = await getCachedLeaderboard(uid);
      rank = leaderboard.find(e => e.isYou)?.rank ?? null;
    }

    return NextResponse.json({ profile: profileData, courses, bookmarks, rank });
  } catch (error) {
    return NextResponse.json({ error: (error as Error).message }, { status: 500 });
  }
}
