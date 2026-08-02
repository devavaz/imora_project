import { NextResponse } from "next/server";
import { adminDb } from "@/lib/firebase/admin";
import { getUser } from "@/lib/auth-server";
import type { PlanConfig, TaskMap } from "@/lib/planner/plan";
import { isUnavailablePlanTaskHref } from "@/data/cambridge/retired";

export const dynamic = "force-dynamic";

/** Drop tasks that deep-link to retired books (e.g. removed "101" packs). */
function scrubRetiredTasks(tasks: TaskMap): TaskMap {
  const out: TaskMap = {};
  for (const [day, list] of Object.entries(tasks ?? {})) {
    if (!Array.isArray(list)) continue;
    const kept = list.filter((t) => !isUnavailablePlanTaskHref(t?.href));
    if (kept.length > 0) out[day] = kept;
  }
  return out;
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
    if (!doc.exists) return NextResponse.json({ config: null, tasks: {}, weakSkills: [], path: null, profile });
    const x = doc.data() as {
      config?: PlanConfig;
      tasks?: TaskMap;
      weakSkills?: string[];
      path?: Record<string, unknown>;
    };
    return NextResponse.json({
      config: x.config ?? null,
      tasks: scrubRetiredTasks(x.tasks ?? {}),
      weakSkills: x.weakSkills ?? [],
      path: x.path ?? null,
      profile,
    });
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
