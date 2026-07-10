import { NextResponse } from "next/server";
import { adminDb } from "@/lib/firebase/admin";
import { getUser } from "@/lib/auth-server";
import { AGGREGATES_COLLECTION, COMPLETED_DRILLS_DOC } from "@/lib/aggregates";

// GET /api/drills/completed — the current user's completed drill ids, read from
// the single per-user aggregate doc. Used to hydrate "done" checkmarks on the
// drills list across devices. Anonymous callers get an empty set (not an error)
// so the list renders normally without auth.
export async function GET() {
  const user = await getUser();
  if (!user) return NextResponse.json({ ids: [] });

  try {
    const snap = await adminDb
      .collection("profiles")
      .doc(user.uid)
      .collection(AGGREGATES_COLLECTION)
      .doc(COMPLETED_DRILLS_DOC)
      .get();

    const ids = snap.exists ? snap.data()?.ids : [];
    return NextResponse.json({
      ids: Array.isArray(ids) ? ids.filter((d) => typeof d === "string") : [],
    });
  } catch {
    // Best-effort: a read failure just means no checkmarks, never an error page.
    return NextResponse.json({ ids: [] });
  }
}
