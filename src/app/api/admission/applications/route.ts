import { NextResponse } from "next/server";

import { db } from "@/lib/db";
import { getUser } from "@/lib/auth-server";
import { apiBadRequest, apiError, apiUnauthorized } from "@/lib/api-error";
import { callerKey, checkRateLimit } from "@/lib/rate-limit";
import { sanitizeState } from "@/lib/admission/applications";

export const dynamic = "force-dynamic";

/**
 * The student's My Applications list — picks, checklist, band and mentor
 * thread — as one account document.
 *
 * It started in localStorage only, which is the wrong home for something a
 * student works on from September to March: a cleared browser or a new phone
 * took the lot. The browser copy stays in front (it is what makes a tick
 * survive a dropped connection); this is the copy that survives the phone.
 *
 * **One document, replaced whole.** The list is capped at ten universities and
 * `MAX_MESSAGES` messages, so it stays small, and every edit on the board is a
 * change to the whole list rather than to one field. Conflicts are resolved on
 * the client by the `at` stamp, same rule as `/api/admission/notes`.
 *
 * University ids are not checked against the corpus here: the board already
 * drops an id it cannot find, and the list is capped, so an invented id costs
 * one slot of the student's own list and nothing else.
 */

/** Far above any real list (a few KB); `sanitizeState` trims the rest. */
const MAX_BODY_BYTES = 512 * 1024;

function listRef(uid: string) {
  return db.collection("profiles").doc(uid).collection("admission").doc("applications");
}

// GET — the account copy, or null when this account has never saved one.
export async function GET(req: Request) {
  const user = await getUser();
  if (!user) return apiUnauthorized();
  const limited = await checkRateLimit(callerKey(req, user.uid), {
    scope: "admission-applications.get",
    limit: 60,
    windowMs: 60_000,
  });
  if (limited) return limited;

  try {
    const snap = await listRef(user.uid).get();
    const data = snap.data();
    return NextResponse.json({ state: data ? sanitizeState(data) : null });
  } catch (error) {
    return apiError(error, "Could not load your applications");
  }
}

// PUT — replace the account copy with this device's list.
export async function PUT(req: Request) {
  const user = await getUser();
  if (!user) return apiUnauthorized();
  const limited = await checkRateLimit(callerKey(req, user.uid), {
    scope: "admission-applications.put",
    limit: 120,
    windowMs: 60_000,
  });
  if (limited) return limited;

  try {
    const raw = await req.text();
    if (raw.length > MAX_BODY_BYTES) return apiBadRequest("List too large");
    let body: unknown;
    try {
      body = JSON.parse(raw);
    } catch {
      return apiBadRequest("Invalid JSON");
    }
    const state = sanitizeState((body as { state?: unknown } | null)?.state);
    /* The device's stamp is kept, not replaced: it is what the next device
       compares against, and a server stamp would make every upload look
       newer than the edit it carries. */
    const at = state.at ?? new Date().toISOString();
    await listRef(user.uid).set({ ...state, at });
    return NextResponse.json({ ok: true, at });
  } catch (error) {
    return apiError(error, "Could not save your applications");
  }
}
