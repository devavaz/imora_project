import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getUser } from "@/lib/auth-server";
import { AGGREGATES_COLLECTION, COMPLETED_TESTS_DOC } from "@/lib/aggregates";
import { callerKey, checkRateLimit } from "@/lib/rate-limit";

// GET /api/tests/completed — the current user's completed test keys, read from
// the single per-user aggregate doc. Used to hydrate "done" checkmarks on the
// /tests hub across devices. Anonymous callers get an empty set (not an error).
export async function GET(req: Request) {
  const user = await getUser();
  if (!user) return NextResponse.json({ keys: [], uid: null });
  const limited = await checkRateLimit(callerKey(req, user.uid), {
    scope: "tests.completed",
    limit: 60,
    windowMs: 60_000,
  });
  if (limited) return limited;

  try {
    const snap = await db
      .collection("profiles")
      .doc(user.uid)
      .collection(AGGREGATES_COLLECTION)
      .doc(COMPLETED_TESTS_DOC)
      .get();

    const keys = snap.exists ? snap.data()?.keys : [];
    return NextResponse.json({
      keys: Array.isArray(keys) ? keys.filter((k) => typeof k === "string") : [],
      // Whose list this is — see the note in /api/drills/completed.
      uid: user.uid,
    });
  } catch {
    // Best-effort: a read failure just means no checkmarks, never an error page.
    return NextResponse.json({ keys: [], uid: user.uid });
  }
}
