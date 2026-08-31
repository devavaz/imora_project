import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getUser } from "@/lib/auth-server";
import type { PlanConfig, PlanTask, TaskMap } from "@/lib/planner/plan";
import { isUnavailablePlanTaskHref } from "@/data/cambridge/retired";
import { apiError, apiUnauthorized, apiBadRequest } from "@/lib/api-error";
import { callerKey, checkRateLimit } from "@/lib/rate-limit";
import { planStamp } from "@/lib/planner/stamp";
import { invalidateHomePayload } from "@/lib/home-data";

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
export async function GET(req: Request) {
  const user = await getUser();
  if (!user) return apiUnauthorized();
  const limited = await checkRateLimit(callerKey(req, user.uid), {
    scope: "planner.get",
    limit: 60,
    windowMs: 60_000,
  });
  if (limited) return limited;
  try {
    const [doc, profileSnap] = await Promise.all([
      db.collection("study_plans").doc(user.uid).get(),
      db.collection("profiles").doc(user.uid).get(),
    ]);
    const p = profileSnap.exists ? (profileSnap.data() as Record<string, unknown>) : {};
    const profile = {
      targetBand: typeof p.targetBand === "number" ? p.targetBand : null,
      examDate: typeof p.satTestDate === "string" ? p.satTestDate : null,
    };
    if (!doc.exists) {
      return NextResponse.json({
        config: null,
        tasks: {},
        weakSkills: [],
        path: null,
        profile,
        updatedAt: null,
      });
    }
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
      // The stamp the caller keeps, so its next version check can tell "another
      // device moved this" from "this is the copy I already have".
      updatedAt: planStamp(x as Record<string, unknown>),
    });
  } catch (error) {
    return apiError(error, "Could not load plan");
  }
}

// PUT /api/planner — overwrite the user's plan (used after edits / drag-drop).
export async function PUT(req: Request) {
  const user = await getUser();
  if (!user) return apiUnauthorized();
  const limited = await checkRateLimit(callerKey(req, user.uid), {
    scope: "planner.put",
    limit: 30,
    windowMs: 60_000,
  });
  if (limited) return limited;
  try {
    const body = (await req.json()) as { config?: PlanConfig | null; tasks?: TaskMap };
    const tasks = body.tasks ?? {};
    // Light sanity guard: cap total tasks so a bad client can't bloat the doc.
    const count = Object.values(tasks).reduce((a, t) => a + (Array.isArray(t) ? t.length : 0), 0);
    if (count > 1000) return apiBadRequest("Too many tasks");
    const updatedAt = new Date().toISOString();
    await db.collection("study_plans").doc(user.uid).set(
      { config: body.config ?? null, tasks, updated_at: updatedAt },
      { merge: true },
    );
    invalidateHomePayload(user.uid);
    return NextResponse.json({ ok: true, updatedAt });
  } catch (error) {
    return apiError(error, "Could not save plan");
  }
}

// PATCH /api/planner — mark one task done / not done (Today's Route ticks).
export async function PATCH(req: Request) {
  const user = await getUser();
  if (!user) return apiUnauthorized();
  const limited = await checkRateLimit(callerKey(req, user.uid), {
    scope: "planner.patch",
    limit: 60,
    windowMs: 60_000,
  });
  if (limited) return limited;
  try {
    const body = (await req.json()) as { taskId?: unknown; done?: unknown };
    if (typeof body.taskId !== "string" || !body.taskId || typeof body.done !== "boolean") {
      return apiBadRequest("taskId and done are required");
    }
    const taskId = body.taskId;
    const done = body.done;
    const ref = db.collection("study_plans").doc(user.uid);
    const updatedAt = new Date().toISOString();

    // Read-modify-write of the whole task map, so it runs in a transaction:
    // `runTransaction` reads `FOR UPDATE`, which is what stops two devices
    // ticking two different tasks in the same second from clobbering each
    // other. Now that a tick on the phone shows up on the laptop, that race is
    // reachable by one person with two screens, not just a double-click.
    const outcome = await db.runTransaction(async (tx) => {
      const snap = await tx.get(ref);
      if (!snap.exists) return "no-plan" as const;
      const raw = (snap.data() as { tasks?: TaskMap }).tasks ?? {};
      let found = false;
      const tasks: TaskMap = {};
      for (const [day, list] of Object.entries(raw)) {
        if (!Array.isArray(list)) continue;
        tasks[day] = list.map((t: PlanTask) => {
          if (t.id !== taskId) return t;
          found = true;
          return { ...t, done };
        });
      }
      if (!found) return "not-found" as const;
      tx.set(ref, { tasks, updated_at: updatedAt }, { merge: true });
      return "ok" as const;
    });

    if (outcome === "no-plan") return NextResponse.json({ error: "No plan" }, { status: 404 });
    if (outcome === "not-found") {
      return NextResponse.json({ error: "Task not found" }, { status: 404 });
    }
    // The new stamp goes back with the reply: the device that ticked records it
    // and so does not mistake its own write for the other device's on its next
    // version check.
    invalidateHomePayload(user.uid);
    return NextResponse.json({ ok: true, updatedAt });
  } catch (error) {
    return apiError(error, "Could not update task");
  }
}
