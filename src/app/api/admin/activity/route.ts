import { NextResponse } from "next/server";
import { adminDb } from "@/lib/firebase/admin";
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
    const sessionsSnap = await adminDb
      .collection("practice_sessions")
      .orderBy("completed_at", "desc")
      .limit(100)
      .get();

    const sessions = sessionsSnap.docs.map((doc) => ({
      id: doc.id,
      ...doc.data(),
    })) as ({ id: string; user_id?: string } & FirebaseFirestore.DocumentData)[];

    // Collect unique user IDs
    const userIds = Array.from(new Set(sessions.map((s) => s.user_id).filter((u): u is string => Boolean(u))));

    // Fetch user profiles in chunks of 10 to resolve names and emails
    const userMap: Record<string, { displayName?: string; email?: string }> = {};
    const chunkSize = 10;
    for (let i = 0; i < userIds.length; i += chunkSize) {
      const chunk = userIds.slice(i, i + chunkSize);
      const profilesSnap = await adminDb
        .collection("profiles")
        .where("__name__", "in", chunk)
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
