import { NextResponse } from "next/server";
import { adminAuth, adminDb } from "@/lib/firebase/admin";
import { cookies } from "next/headers";
import type { PlanConfig, TaskMap } from "@/lib/planner/plan";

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

// GET /api/planner — the signed-in user's saved plan (tasks + config), or empty.
export async function GET() {
  const user = await getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  try {
    const [doc, profileSnap] = await Promise.all([
      adminDb.collection("study_plans").doc(user.uid).get(),
      adminDb.collection("profiles").doc(user.uid).get(),
    ]);
    const p = profileSnap.exists ? (profileSnap.data() as Record<string, unknown>) : {};
    const profile = {
      targetBand: typeof p.targetBand === "number" ? p.targetBand : null,
      examDate: typeof p.satTestDate === "string" ? p.satTestDate : null,
    };
    if (!doc.exists) return NextResponse.json({ config: null, tasks: {}, weakSkills: [], profile });
    const x = doc.data() as { config?: PlanConfig; tasks?: TaskMap; weakSkills?: string[] };
    return NextResponse.json({ config: x.config ?? null, tasks: x.tasks ?? {}, weakSkills: x.weakSkills ?? [], profile });
  } catch (error) {
    return NextResponse.json({ error: (error as Error).message }, { status: 500 });
  }
}

// PUT /api/planner — overwrite the user's plan (used after edits / drag-drop).
export async function PUT(req: Request) {
  const user = await getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  try {
    const body = (await req.json()) as { config?: PlanConfig | null; tasks?: TaskMap };
    const tasks = body.tasks ?? {};
    // Light sanity guard: cap total tasks so a bad client can't bloat the doc.
    const count = Object.values(tasks).reduce((a, t) => a + (Array.isArray(t) ? t.length : 0), 0);
    if (count > 1000) return NextResponse.json({ error: "Too many tasks" }, { status: 400 });
    await adminDb.collection("study_plans").doc(user.uid).set(
      { config: body.config ?? null, tasks, updated_at: new Date().toISOString() },
      { merge: true },
    );
    return NextResponse.json({ ok: true });
  } catch (error) {
    return NextResponse.json({ error: (error as Error).message }, { status: 500 });
  }
}
