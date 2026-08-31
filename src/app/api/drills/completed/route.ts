import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getUser } from "@/lib/auth-server";
import { AGGREGATES_COLLECTION, COMPLETED_DRILLS_DOC } from "@/lib/aggregates";
import { callerKey, checkRateLimit } from "@/lib/rate-limit";

// GET /api/drills/completed — the current user's completed drill ids, read from
// the single per-user aggregate doc. Used to hydrate "done" checkmarks on the
// drills list across devices. Anonymous callers get an empty set (not an error)
// so the list renders normally without auth.
export async function GET(req: Request) {
  const user = await getUser();
  if (!user) return NextResponse.json({ ids: [], uid: null });
  const limited = await checkRateLimit(callerKey(req, user.uid), {
    scope: "drills.completed",
    limit: 60,
    windowMs: 60_000,
  });
  if (limited) return limited;

  try {
    const snap = await db
      .collection("profiles")
      .doc(user.uid)
      .collection(AGGREGATES_COLLECTION)
      .doc(COMPLETED_DRILLS_DOC)
      .get();

    const ids = snap.exists ? snap.data()?.ids : [];
    return NextResponse.json({
      ids: Array.isArray(ids) ? ids.filter((d) => typeof d === "string") : [],
      // Whose list this is. A shared browser keeps one local set under one key,
      // so without this the marks of whoever signed in first stay on screen for
      // whoever signs in next — and, for a list that pushes, get written to
      // their account. See `createCompletionStore`.
      uid: user.uid,
    });
  } catch {
    // Best-effort: a read failure just means no checkmarks, never an error page.
    return NextResponse.json({ ids: [], uid: user.uid });
  }
}
