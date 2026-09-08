import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getUser } from "@/lib/auth-server";
import {
  AGGREGATES_COLLECTION,
  COMPLETED_DRILLS_DOC,
  COMPLETED_EPISODES_DOC,
  COMPLETED_TESTS_DOC,
} from "@/lib/aggregates";
import { callerKey, checkRateLimit } from "@/lib/rate-limit";

function asStrings(raw: unknown): string[] {
  return Array.isArray(raw) ? raw.filter((v): v is string => typeof v === "string") : [];
}

/**
 * GET /api/completion — drills, tests, and podcast episodes finished on this
 * account, in one round trip. The three dedicated routes stay for older
 * clients; asking here is what keeps Explore from firing three syncs.
 *
 * Anonymous callers get empty lists (not an error) so hubs still render.
 */
export async function GET(req: Request) {
  const user = await getUser();
  if (!user) {
    return NextResponse.json({ ids: [], keys: [], episodeIds: [], uid: null });
  }
  const limited = await checkRateLimit(callerKey(req, user.uid), {
    scope: "completion.get",
    limit: 60,
    windowMs: 60_000,
  });
  if (limited) return limited;

  try {
    const agg = db.collection("profiles").doc(user.uid).collection(AGGREGATES_COLLECTION);
    const [drills, tests, episodes] = await Promise.all([
      agg.doc(COMPLETED_DRILLS_DOC).get(),
      agg.doc(COMPLETED_TESTS_DOC).get(),
      agg.doc(COMPLETED_EPISODES_DOC).get(),
    ]);
    return NextResponse.json({
      ids: asStrings(drills.exists ? drills.data()?.ids : []),
      keys: asStrings(tests.exists ? tests.data()?.keys : []),
      episodeIds: asStrings(episodes.exists ? episodes.data()?.ids : []),
      uid: user.uid,
    });
  } catch (err) {
    // Hubs still render; a 500 here would blank Explore on a blip.
    console.error("[completion] failed:", err);
    return NextResponse.json({ ids: [], keys: [], episodeIds: [], uid: user.uid });
  }
}
