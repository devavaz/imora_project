import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getUser } from "@/lib/auth-server";
import { callerKey, checkRateLimit } from "@/lib/rate-limit";
import { apiUnauthorized } from "@/lib/api-error";

export const dynamic = "force-dynamic";

const MODULES = ["reading", "listening", "writing", "speaking"] as const;
type Module = (typeof MODULES)[number];
const PAGE_SIZE = 8;

// GET /api/progress/attempts?module=reading&cursor=<completed_at>&dir=next|prev
//
// One indexed page (≤PAGE_SIZE reads) of a user's sessions for one skill tab,
// newest first, via cursor pagination on the denormalised `tab` field. Tab
// badge counts come from `count()` aggregation queries (≈1 read each) — neither
// path scans the collection. `cursor` is the `completed_at` of the current
// page's boundary row: the last row for `dir=next`, the first for `dir=prev`.
export async function GET(req: Request) {
  const user = await getUser();
  if (!user) return apiUnauthorized();
  const limited = await checkRateLimit(callerKey(req, user.uid), {
    scope: "progress.attempts",
    limit: 40,
    windowMs: 60_000,
  });
  if (limited) return limited;

  const url = new URL(req.url);
  const moduleParam = url.searchParams.get("module") ?? "reading";
  const mod: Module = (MODULES as readonly string[]).includes(moduleParam)
    ? (moduleParam as Module)
    : "reading";
  const cursor = url.searchParams.get("cursor");
  const dir = url.searchParams.get("dir") === "prev" ? "prev" : "next";

  try {
    const col = db.collection("practice_sessions");

    // ?counts=1 → tab badge counts only (4 aggregation reads). The client
    // caches these separately so pagination clicks don't re-pay for them.
    if (url.searchParams.get("counts") === "1") {
      const countSnaps = await Promise.all(
        MODULES.map((t) =>
          col.where("user_id", "==", user.uid).where("tab", "==", t).count().get(),
        ),
      );
      const counts: Record<string, number> = { reading: 0, listening: 0, writing: 0, speaking: 0 };
      MODULES.forEach((t, i) => {
        counts[t] = countSnaps[i].data().count;
      });
      return NextResponse.json({ counts, pageSize: PAGE_SIZE });
    }

    const base = col
      .where("user_id", "==", user.uid)
      .where("tab", "==", mod)
      .orderBy("completed_at", "desc");

    const pageQuery =
      cursor && dir === "prev"
        ? base.endBefore(cursor).limitToLast(PAGE_SIZE)
        : cursor
          ? base.startAfter(cursor).limit(PAGE_SIZE)
          : base.limit(PAGE_SIZE);

    const snap = await pageQuery.get();

    const attempts = snap.docs.map((doc) => {
      const x = doc.data() as Record<string, unknown>;
      const total = typeof x.total_questions === "number" ? x.total_questions : 0;
      const correct = typeof x.correct_count === "number" ? x.correct_count : 0;
      return {
        id: doc.id,
        module: mod,
        label: typeof x.topic === "string" && x.topic ? x.topic : `${mod} practice`,
        correct,
        total,
        pct: total > 0 ? Math.round((correct / total) * 100) : null,
        band: typeof x.band_estimate === "number" ? x.band_estimate : null,
        source: typeof x.source === "string" ? x.source : null,
        activityType: typeof x.activity_type === "string" ? x.activity_type : null,
        isDrill: (x.module ?? x.mode) === "drill",
        incomplete: x.incomplete === true,
        timeSpent: typeof x.time_spent_seconds === "number" ? x.time_spent_seconds : 0,
        completedAt: typeof x.completed_at === "string" ? x.completed_at : null,
      };
    });

    return NextResponse.json({
      attempts,
      pageSize: PAGE_SIZE,
      firstCursor: attempts[0]?.completedAt ?? null,
      lastCursor: attempts[attempts.length - 1]?.completedAt ?? null,
    });
  } catch (error) {
    return NextResponse.json({ error: (error as Error).message }, { status: 500 });
  }
}
