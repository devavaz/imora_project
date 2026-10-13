import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getUser } from "@/lib/auth-server";
import type { PlanConfig, PlanTask, TaskMap } from "@/lib/planner/plan";
import { isUnavailablePlanTaskHref } from "@/data/cambridge/retired";
import { apiError, apiUnauthorized, apiBadRequest } from "@/lib/api-error";
import { callerKey, checkRateLimit } from "@/lib/rate-limit";
import { planStamp } from "@/lib/planner/stamp";
import { invalidateHomePayload } from "@/lib/home-data";
import { quickTask } from "@/lib/planner/quick-add";
import { applyTaskPatch, parseTaskPatch } from "@/lib/planner/task-patch";
import { uniqueTaskIds } from "@/lib/planner/plan";

export const dynamic = "force-dynamic";

/** Ceiling on a saved plan's JSON (tasks + config). */
const MAX_PLAN_BYTES = 600_000;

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
      // Ids made unique before anything is dropped, in the same order every
      // writer below uses — see `uniqueTaskIds`.
      tasks: scrubRetiredTasks(uniqueTaskIds(x.tasks ?? {})),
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
    if (body.tasks != null && (typeof body.tasks !== "object" || Array.isArray(body.tasks))) {
      return apiBadRequest("tasks must be a map of days");
    }
    const tasks = uniqueTaskIds(body.tasks ?? {});
    // Light sanity guard: cap total tasks so a bad client can't bloat the doc.
    const count = Object.values(tasks).reduce((a, t) => a + (Array.isArray(t) ? t.length : 0), 0);
    if (count > 1000) return apiBadRequest("Too many tasks");
    // The count alone bounds nothing: one task can carry any amount of text.
    if (JSON.stringify({ tasks, config: body.config ?? null }).length > MAX_PLAN_BYTES) {
      return apiBadRequest("Plan too large");
    }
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

// POST /api/planner — add one of the reader's own tasks to a day (the day
// planner's quick add). One task in a transaction, not a PUT of the whole map:
// the panel's copy of the plan can be a version behind another device's.
export async function POST(req: Request) {
  const user = await getUser();
  if (!user) return apiUnauthorized();
  const limited = await checkRateLimit(callerKey(req, user.uid), {
    scope: "planner.post",
    limit: 30,
    windowMs: 60_000,
  });
  if (limited) return limited;
  try {
    const body = (await req.json()) as { dateKey?: unknown; task?: unknown };
    const dateKey = typeof body.dateKey === "string" && /^\d{4}-\d{2}-\d{2}$/.test(body.dateKey) ? body.dateKey : null;
    const task = quickTask(body.task);
    if (!dateKey || !task) return apiBadRequest("dateKey and a valid task are required");
    const ref = db.collection("study_plans").doc(user.uid);
    const updatedAt = new Date().toISOString();

    const outcome = await db.runTransaction(async (tx) => {
      const snap = await tx.get(ref);
      const tasks: TaskMap = snap.exists
        ? { ...uniqueTaskIds((snap.data() as { tasks?: TaskMap }).tasks ?? {}) }
        : {};
      const count = Object.values(tasks).reduce((a, t) => a + (Array.isArray(t) ? t.length : 0), 0);
      if (count >= 1000) return "full" as const;
      // A retried request lands once.
      if (Object.values(tasks).some((l) => Array.isArray(l) && l.some((t) => t?.id === task.id))) {
        return "ok" as const;
      }
      tasks[dateKey] = [...(Array.isArray(tasks[dateKey]) ? tasks[dateKey] : []), task];
      tx.set(ref, { tasks, updated_at: updatedAt }, { merge: true });
      return "ok" as const;
    });
    if (outcome === "full") return apiBadRequest("Too many tasks");
    invalidateHomePayload(user.uid);
    return NextResponse.json({ ok: true, task, updatedAt });
  } catch (error) {
    return apiError(error, "Could not add task");
  }
}

// DELETE /api/planner?taskId=… — remove one task (the day planner's delete).
// Idempotent: a task that is already gone is a success, because the panel
// sends its delete once the undo window closes and may send it on page exit
// too — the reader asked for it to be gone, and it is.
export async function DELETE(req: Request) {
  const user = await getUser();
  if (!user) return apiUnauthorized();
  const limited = await checkRateLimit(callerKey(req, user.uid), {
    scope: "planner.delete",
    limit: 60,
    windowMs: 60_000,
  });
  if (limited) return limited;
  try {
    const taskId = new URL(req.url).searchParams.get("taskId");
    if (!taskId || taskId.length > 100) return apiBadRequest("taskId is required");
    const ref = db.collection("study_plans").doc(user.uid);
    const updatedAt = new Date().toISOString();

    const removed = await db.runTransaction(async (tx) => {
      const snap = await tx.get(ref);
      if (!snap.exists) return false;
      // The ids the reader was shown — see `uniqueTaskIds`.
      const raw = uniqueTaskIds((snap.data() as { tasks?: TaskMap }).tasks ?? {});
      let found = false;
      const tasks: TaskMap = {};
      for (const [day, list] of Object.entries(raw)) {
        if (!Array.isArray(list)) continue;
        const kept = list.filter((t: PlanTask) => {
          if (t?.id !== taskId) return true;
          found = true;
          return false;
        });
        if (kept.length > 0) tasks[day] = kept;
      }
      if (!found) return false;
      // `tasks` is replaced whole, so a day emptied by this delete goes with
      // it rather than lingering as an empty list.
      tx.set(ref, { tasks, updated_at: updatedAt }, { merge: true });
      return true;
    });

    if (removed) invalidateHomePayload(user.uid);
    return NextResponse.json({ ok: true, removed, ...(removed ? { updatedAt } : {}) });
  } catch (error) {
    return apiError(error, "Could not delete task");
  }
}

// PATCH /api/planner — change one task. Any task: mark it done / not done
// (Today's Route ticks), move its start time (`at`, `HH:mm`; null clears it —
// the day planner's drag), move it to another day (`dateKey`). A task the
// reader added can also be renamed and given another length, skill or to-do
// flag — the Mini App's edit sheet. The rules live in `lib/planner/task-patch`.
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
    const parsed = parseTaskPatch(await req.json());
    if (!parsed.ok) return apiBadRequest(parsed.error);
    const { taskId, patch } = parsed;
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
      // The ids the reader was shown: unique, as `GET` made them. Writing the
      // map back stores them that way.
      const raw = uniqueTaskIds((snap.data() as { tasks?: TaskMap }).tasks ?? {});
      const applied = applyTaskPatch(raw, taskId, patch);
      if (!applied.ok) return applied.reason;
      tx.set(ref, { tasks: applied.tasks, updated_at: updatedAt }, { merge: true });
      return applied.task;
    });

    if (outcome === "no-plan") return NextResponse.json({ error: "No plan" }, { status: 404 });
    if (outcome === "not-found") {
      return NextResponse.json({ error: "Task not found" }, { status: 404 });
    }
    if (outcome === "not-custom") {
      return apiBadRequest("Only a task you added can be renamed or given another length or type");
    }
    // The new stamp goes back with the reply: the device that ticked records it
    // and so does not mistake its own write for the other device's on its next
    // version check. The stored task goes back too, so an edit sheet shows
    // what was saved (a default title, a rewritten link) rather than what it
    // sent.
    invalidateHomePayload(user.uid);
    return NextResponse.json({ ok: true, updatedAt, task: outcome });
  } catch (error) {
    return apiError(error, "Could not update task");
  }
}
