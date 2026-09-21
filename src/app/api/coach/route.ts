import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getUser } from "@/lib/auth-server";
import { getOrCreateCoachNote } from "@/lib/ai/coach";
import { ensureCoachAudio } from "@/lib/ai/coach-audio";
import { runAfterResponse } from "@/lib/after-response";
import { callerKey, checkRateLimit } from "@/lib/rate-limit";
import { apiError, apiUnauthorized } from "@/lib/api-error";

export const dynamic = "force-dynamic";
export const maxDuration = 30;

/**
 * Today's coach note for the signed-in student — written on the first ask of
 * the day, read back after that. The daily cap lives in `getOrCreateCoachNote`,
 * so this route can be called on every visit to /home.
 *
 * Reply: `{ note: CoachNoteView | null }`. Null means nothing to say yet (no
 * practice recorded) or notes are switched off; the card then draws nothing.
 */
export async function GET(req: Request) {
  const user = await getUser();
  if (!user) return apiUnauthorized();

  const limited = await checkRateLimit(callerKey(req, user.uid), {
    scope: "coach.get",
    limit: 30,
    windowMs: 60_000,
  });
  if (limited) return limited;

  try {
    const profile =
      ((await db.collection("profiles").doc(user.uid).get()).data() as
        | Record<string, unknown>
        | undefined) ?? {};
    const note = await getOrCreateCoachNote(user.uid, { profile });

    // A student who has pressed play before gets the voice made now, while
    // they read, so it starts at once when they press it again. Nobody else
    // is paid for: `coachListener` is set by the first tap in /api/coach/audio.
    if (note && !note.audio && profile.coachListener === true) {
      runAfterResponse("coach-audio-prewarm", () => ensureCoachAudio(user.uid, note.day));
    }

    return NextResponse.json({ note }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (e) {
    return apiError(e, "Could not load your coach note");
  }
}
