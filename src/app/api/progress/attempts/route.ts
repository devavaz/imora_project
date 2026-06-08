import { NextResponse } from "next/server";
import { adminAuth, adminDb } from "@/lib/firebase/admin";
import { cookies } from "next/headers";

export const dynamic = "force-dynamic";

const MODULES = ["reading", "listening", "writing", "speaking"] as const;
type Module = (typeof MODULES)[number];
const PAGE_SIZE = 8;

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

function moduleOf(d: Record<string, unknown>): string {
  const m = (d.module ?? d.mode) as string | undefined;
  return typeof m === "string" ? m : "";
}

// GET /api/progress/attempts?module=reading&page=1
// Paginated history of a user's practice sessions for one skill, newest first.
export async function GET(req: Request) {
  const user = await getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const url = new URL(req.url);
  const moduleParam = url.searchParams.get("module") ?? "reading";
  const mod: Module = (MODULES as readonly string[]).includes(moduleParam)
    ? (moduleParam as Module)
    : "reading";
  const page = Math.max(1, Number(url.searchParams.get("page")) || 1);

  try {
    const snap = await adminDb
      .collection("practice_sessions")
      .where("user_id", "==", user.uid)
      .orderBy("completed_at", "desc")
      .limit(300)
      .get();

    const all = snap.docs
      .filter((doc) => moduleOf(doc.data()) === mod)
      .map((doc) => {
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
          timeSpent: typeof x.time_spent_seconds === "number" ? x.time_spent_seconds : 0,
          completedAt: typeof x.completed_at === "string" ? x.completed_at : null,
        };
      });

    const total = all.length;
    const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
    const safePage = Math.min(page, totalPages);
    const attempts = all.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

    // Per-skill counts for the tab badges.
    const counts: Record<string, number> = { reading: 0, listening: 0, writing: 0, speaking: 0 };
    snap.docs.forEach((doc) => {
      const m = moduleOf(doc.data());
      if (m in counts) counts[m] += 1;
    });

    return NextResponse.json({ attempts, page: safePage, totalPages, total, counts });
  } catch (error) {
    return NextResponse.json({ error: (error as Error).message }, { status: 500 });
  }
}
