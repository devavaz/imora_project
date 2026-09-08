import { NextResponse } from "next/server";

import { db } from "@/lib/db";
import { getUser } from "@/lib/auth-server";
import { apiBadRequest, apiError, apiUnauthorized } from "@/lib/api-error";
import { callerKey, checkRateLimit } from "@/lib/rate-limit";
import { MAX_NOTE_LENGTH } from "@/lib/admission/note-shared";

export const dynamic = "force-dynamic";

/**
 * The free-text note a reader keeps on one admission lesson.
 *
 * It used to live in localStorage and nowhere else — the component said so:
 * "private to the device, never uploaded". For a scratchpad that is a fair
 * trade; for the fee, the deadline and the portal link a student wrote down in
 * March and needs in September it is not. A cleared cache or a new phone took
 * the lot, and the surface offered no way to notice it had.
 *
 * **One document per lesson, not one map for all of them.** A note is capped at
 * 20,000 characters, so a reader working through three countries could hold
 * half a megabyte; a single map would have to be read whole to open one lesson.
 * Keyed `<package>~<lesson>` — `/` is the document-path separator and cannot
 * appear in an id.
 *
 * Conflicts are resolved last-write-wins on the client's `at` stamp, which is
 * the honest rule for a field only one person edits, from one device at a time.
 */

const SLUG_RE = /^[a-z0-9-]{1,96}$/;

function noteRef(uid: string, packageSlug: string, lessonSlug: string) {
  return db
    .collection("profiles")
    .doc(uid)
    .collection("admissionNotes")
    .doc(`${packageSlug}~${lessonSlug}`);
}

function slugs(source: { get(name: string): string | null } | Record<string, unknown>) {
  const read = (name: string): string =>
    typeof (source as { get?: unknown }).get === "function"
      ? ((source as URLSearchParams).get(name) ?? "")
      : String((source as Record<string, unknown>)[name] ?? "");
  const packageSlug = read("packageSlug");
  const lessonSlug = read("lessonSlug");
  return SLUG_RE.test(packageSlug) && SLUG_RE.test(lessonSlug)
    ? { packageSlug, lessonSlug }
    : null;
}

// GET ?packageSlug=&lessonSlug= — one note.
export async function GET(req: Request) {
  const user = await getUser();
  if (!user) return apiUnauthorized();
  const limited = await checkRateLimit(callerKey(req, user.uid), {
    scope: "admission-notes.get",
    limit: 90,
    windowMs: 60_000,
  });
  if (limited) return limited;

  const parsed = slugs(new URL(req.url).searchParams);
  if (!parsed) return apiBadRequest("Unknown lesson");

  try {
    const snap = await noteRef(user.uid, parsed.packageSlug, parsed.lessonSlug).get();
    const data = snap.data();
    return NextResponse.json({
      text: typeof data?.text === "string" ? data.text : "",
      at: typeof data?.at === "string" ? data.at : null,
    });
  } catch (error) {
    return apiError(error, "Could not load your note");
  }
}

// PUT — replace the note. An emptied note is a deleted one, matching the local
// store: the map has never held an empty string for a lesson.
export async function PUT(req: Request) {
  const user = await getUser();
  if (!user) return apiUnauthorized();
  const limited = await checkRateLimit(callerKey(req, user.uid), {
    scope: "admission-notes.put",
    limit: 60,
    windowMs: 60_000,
  });
  if (limited) return limited;

  try {
    const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
    const parsed = slugs(body);
    if (!parsed) return apiBadRequest("Unknown lesson");
    if (typeof body.text !== "string") return apiBadRequest("Missing text");

    const text = body.text.slice(0, MAX_NOTE_LENGTH);
    const at = new Date().toISOString();
    const ref = noteRef(user.uid, parsed.packageSlug, parsed.lessonSlug);

    if (text.trim()) await ref.set({ text, at }, { merge: true });
    else await ref.delete();

    return NextResponse.json({ ok: true, at });
  } catch (error) {
    return apiError(error, "Could not save your note");
  }
}
