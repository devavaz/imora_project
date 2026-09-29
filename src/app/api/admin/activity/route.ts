import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getUser } from "@/lib/auth-server";
import { isAdminUser } from "@/lib/admin";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const user = await getUser({ checkRevoked: true });
    if (!isAdminUser(user)) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    // Fetch latest 100 practice sessions
    const sessionsSnap = await db
      .collection("practice_sessions")
      .orderBy("completed_at", "desc")
      .limit(100)
      .get();

    const sessions = sessionsSnap.docs.map((doc) => ({
      id: doc.id,
      ...doc.data(),
    })) as ({ id: string; user_id?: string } & Record<string, unknown>)[];

    // Collect unique user IDs
    const userIds = Array.from(new Set(sessions.map((s) => s.user_id).filter((u): u is string => Boolean(u))));

    // Resolve names and emails in one primary-key read. The chunks of 10 were
    // Firestore's `in` limit; on Neon `__name__ in` is `id = ANY($n)` with no
    // cap, so the loop only turned one round trip into up to ten serial ones.
    const userMap: Record<string, { displayName?: string; email?: string }> = {};
    if (userIds.length > 0) {
      const profilesSnap = await db
        .collection("profiles")
        .where("__name__", "in", userIds)
        .get();

      profilesSnap.docs.forEach((doc) => {
        const data = doc.data();
        userMap[doc.id] = {
          displayName: data.displayName,
          email: data.email,
        };
      });
    }

    // Attach user info to sessions
    const enrichedSessions = sessions.map((s) => ({
      ...s,
      user: (s.user_id && userMap[s.user_id]) || { displayName: "Unknown User", email: "unknown@example.com" },
    }));

    return NextResponse.json({ sessions: enrichedSessions });
  } catch (error) {
    console.error("Failed to fetch admin activity:", error);
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}
