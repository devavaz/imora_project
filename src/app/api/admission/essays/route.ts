import { NextResponse } from "next/server";

import { db } from "@/lib/db";
import { getUser } from "@/lib/auth-server";
import { apiBadRequest, apiError, apiUnauthorized } from "@/lib/api-error";
import { callerKey, checkRateLimit } from "@/lib/rate-limit";
import { ESSAY_ID_RE, MAX_ESSAY_LENGTH } from "@/lib/admission/essay";

export const dynamic = "force-dynamic";

/**
 * The motivation letter a student keeps for one application.
 *
 * Same shape and same rule as `/api/admission/notes`: one document per
 * university (`<university>-ba|ma`), so opening one letter never reads the
 * others, and last-write-wins on the client's stamp — a letter is edited by one
 * person from one device at a time.
 */

function essayRef(uid: string, id: string) {
  return db.collection("profiles").doc(uid).collection("admissionEssays").doc(id);
}

// GET ?id= — one letter.
export async function GET(req: Request) {
  const user = await getUser();
  if (!user) return apiUnauthorized();
  const limited = await checkRateLimit(callerKey(req, user.uid), {
    scope: "admission-essays.get",
    limit: 90,
    windowMs: 60_000,
  });
  if (limited) return limited;

  const id = new URL(req.url).searchParams.get("id") ?? "";
  if (!ESSAY_ID_RE.test(id)) return apiBadRequest("Unknown application");

  try {
    const data = (await essayRef(user.uid, id).get()).data();
    return NextResponse.json({
      text: typeof data?.text === "string" ? data.text : "",
      at: typeof data?.at === "string" ? data.at : null,
    });
  } catch (error) {
    return apiError(error, "Could not load your letter");
  }
}

// PUT — replace the letter. An emptied letter is a deleted one.
export async function PUT(req: Request) {
  const user = await getUser();
  if (!user) return apiUnauthorized();
  const limited = await checkRateLimit(callerKey(req, user.uid), {
    scope: "admission-essays.put",
    limit: 60,
    windowMs: 60_000,
  });
  if (limited) return limited;

  try {
    const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
    const id = typeof body.id === "string" ? body.id : "";
    if (!ESSAY_ID_RE.test(id)) return apiBadRequest("Unknown application");
    if (typeof body.text !== "string") return apiBadRequest("Missing text");

    const text = body.text.slice(0, MAX_ESSAY_LENGTH);
    const at = new Date().toISOString();
    const ref = essayRef(user.uid, id);

    if (text.trim()) await ref.set({ text, at }, { merge: true });
    else await ref.delete();

    return NextResponse.json({ ok: true, at });
  } catch (error) {
    return apiError(error, "Could not save your letter");
  }
}
