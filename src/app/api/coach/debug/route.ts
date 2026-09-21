/**
 * TEMPORARY. `GET /api/coach/debug?reset=1` throws away today's note and its
 * voice for the signed-in caller, then reports what the pipeline does next.
 * Delete this folder when you are done: `rm -rf src/app/api/coach/debug`.
 */
import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getUser } from "@/lib/auth-server";
import { localDateString, profileTimeZone } from "@/lib/local-day";
import { getStudentSnapshot } from "@/lib/ai/context";
import {
  COACH_COLLECTION,
  coachDocId,
  coachDisabled,
  coachModelId,
  getOrCreateCoachNote,
  noteShape,
  pickFocus,
} from "@/lib/ai/coach";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function GET(req: Request) {
  const user = await getUser();
  if (!user) return NextResponse.json({ error: "sign in first" }, { status: 401 });

  const uid = user.uid;
  const profile =
    ((await db.collection("profiles").doc(uid).get()).data() as
      | Record<string, unknown>
      | undefined) ?? {};
  const day = localDateString(profileTimeZone(profile));
  const ref = db.collection(COACH_COLLECTION).doc(coachDocId(uid, day));

  if (new URL(req.url).searchParams.get("reset") === "1") await ref.delete().catch(() => {});

  const snap = await getStudentSnapshot(uid, { profile, fresh: true });
  const focus = pickFocus(snap);

  let note: unknown = null;
  let threw: string | null = null;
  try {
    note = await getOrCreateCoachNote(uid, { profile, timeoutMs: 20_000 });
  } catch (e) {
    threw = e instanceof Error ? `${e.message}\n${e.stack?.slice(0, 600)}` : String(e);
  }

  const after = await ref.get();

  return NextResponse.json(
    {
      day,
      shape: noteShape(uid, day),
      env: { coachDisabled: coachDisabled(), model: coachModelId() },
      focus,
      note,
      threw,
      row: after.exists ? after.data() : null,
    },
    { headers: { "Cache-Control": "private, no-store" } },
  );
}
