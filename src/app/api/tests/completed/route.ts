import { NextResponse } from "next/server";
import { adminDb } from "@/lib/firebase/admin";
import { getUser } from "@/lib/auth-server";
import { AGGREGATES_COLLECTION, COMPLETED_TESTS_DOC } from "@/lib/aggregates";

// GET /api/tests/completed — the current user's completed test keys, read from
// the single per-user aggregate doc. Used to hydrate "done" checkmarks on the
// /tests hub across devices. Anonymous callers get an empty set (not an error).
export async function GET() {
  const user = await getUser();
  if (!user) return NextResponse.json({ keys: [] });

  try {
    const snap = await adminDb
      .collection("profiles")
      .doc(user.uid)
      .collection(AGGREGATES_COLLECTION)
      .doc(COMPLETED_TESTS_DOC)
      .get();

    const keys = snap.exists ? snap.data()?.keys : [];
    return NextResponse.json({
      keys: Array.isArray(keys) ? keys.filter((k) => typeof k === "string") : [],
    });
  } catch {
    // Best-effort: a read failure just means no checkmarks, never an error page.
    return NextResponse.json({ keys: [] });
  }
}
