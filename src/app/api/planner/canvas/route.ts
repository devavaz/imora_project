import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getUser } from "@/lib/auth-server";
import { apiError, apiUnauthorized, apiBadRequest } from "@/lib/api-error";
import { callerKey, checkRateLimit } from "@/lib/rate-limit";
import { canUsePlannerCanvas } from "@/lib/pro/access";
import { getSessionIsPro } from "@/lib/pro/session";

export const dynamic = "force-dynamic";

/**
 * The planner scratch canvas (Excalidraw scene).
 *
 * Deliberately its own collection rather than a field on `study_plans`:
 * home-data.ts and telegram/daily.ts read that doc on every dashboard load and
 * every hourly cron tick, and neither has any use for a bag of shapes.
 */
const COLLECTION = "planner_canvas";

/**
 * The canvas is Pro. Enforced here as well as on the tab, because the tab is
 * a client check: hiding the editor stops the UI, not a `fetch`.
 *
 * A free account gets 403 on both verbs rather than an empty scene on GET —
 * "you have no canvas" and "the canvas is not yours" are different answers,
 * and the second is the one that has a price on it.
 */
async function proOnly(): Promise<Response | null> {
  if (canUsePlannerCanvas(await getSessionIsPro())) return null;
  return NextResponse.json(
    { error: "The planner canvas is included with Imora Pro.", code: "PRO_ONLY" },
    { status: 403 },
  );
}

/** A scene is freeform, so the only real defence is a hard size ceiling. */
const MAX_ELEMENTS = 5000;
const MAX_BYTES = 1_000_000;

type StoredScene = {
  elements?: unknown[];
  appState?: { viewBackgroundColor?: string };
};

// GET /api/planner/canvas — the signed-in user's saved scene, or null.
export async function GET(req: Request) {
  const user = await getUser();
  if (!user) return apiUnauthorized();
  const limited = await checkRateLimit(callerKey(req, user.uid), {
    scope: "planner.canvas.get",
    limit: 60,
    windowMs: 60_000,
  });
  if (limited) return limited;
  const gated = await proOnly();
  if (gated) return gated;
  try {
    const doc = await db.collection(COLLECTION).doc(user.uid).get();
    if (!doc.exists) return NextResponse.json({ scene: null, updatedAt: null });
    const x = doc.data() as { scene?: StoredScene; updated_at?: string };
    return NextResponse.json({ scene: x.scene ?? null, updatedAt: x.updated_at ?? null });
  } catch (error) {
    return apiError(error, "Could not load canvas");
  }
}

// PUT /api/planner/canvas — overwrite the scene (debounced autosave from the client).
export async function PUT(req: Request) {
  const user = await getUser();
  if (!user) return apiUnauthorized();
  // Autosave is debounced client-side; this only has to stop a runaway loop.
  const limited = await checkRateLimit(callerKey(req, user.uid), {
    scope: "planner.canvas.put",
    limit: 40,
    windowMs: 60_000,
  });
  if (limited) return limited;
  const gated = await proOnly();
  if (gated) return gated;
  try {
    const body = (await req.json()) as { elements?: unknown; appState?: StoredScene["appState"] };
    if (!Array.isArray(body.elements)) return apiBadRequest("elements must be an array");
    if (body.elements.length > MAX_ELEMENTS) return apiBadRequest("Canvas is too large to save");

    // Persist only what redraws the scene. The live appState carries cursor
    // position, selection and dozens of other per-session fields that would
    // churn the row on every pointer move.
    const scene: StoredScene = {
      elements: body.elements,
      appState: { viewBackgroundColor: body.appState?.viewBackgroundColor ?? "#ffffff" },
    };

    const size = JSON.stringify(scene).length;
    if (size > MAX_BYTES) return apiBadRequest("Canvas is too large to save");

    // Not a merge: the doc holds only these two fields and both are rewritten
    // on every save, so merging would cost an extra read for nothing.
    await db.collection(COLLECTION).doc(user.uid).set({
      scene,
      updated_at: new Date().toISOString(),
    });
    return NextResponse.json({ ok: true });
  } catch (error) {
    return apiError(error, "Could not save canvas");
  }
}
