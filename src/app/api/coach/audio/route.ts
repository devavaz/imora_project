import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getUser } from "@/lib/auth-server";
import { ensureCoachAudio } from "@/lib/ai/coach-audio";
import { localDateString, profileTimeZone } from "@/lib/local-day";
import { callerKey, checkRateLimit } from "@/lib/rate-limit";
import { apiError, apiUnauthorized } from "@/lib/api-error";

export const dynamic = "force-dynamic";
// Voicing a note takes ~7s (sentences in parallel); a retried sentence more.
export const maxDuration = 60;

/**
 * The spoken version of today's coach note, made on the first press of play.
 *
 * Reply: `{ status: "ready", url, seconds, cues }` — `cues` being where each
 * sentence starts, so the card can follow the voice — or `{ status: "pending" }` while
 * another request is making it (ask again in a couple of seconds), or
 * `{ status: "unavailable", reason }`. One voiced note per student per day —
 * see `ensureCoachAudio`.
 */
export async function POST(req: Request) {
  const user = await getUser();
  if (!user) return apiUnauthorized();

  const limited = await checkRateLimit(callerKey(req, user.uid), {
    scope: "coach.audio",
    limit: 20,
    windowMs: 60_000,
  });
  if (limited) return limited;

  try {
    const profileRef = db.collection("profiles").doc(user.uid);
    const profile = ((await profileRef.get()).data() as Record<string, unknown> | undefined) ?? {};
    const day = localDateString(profileTimeZone(profile));
    const result = await ensureCoachAudio(user.uid, day);

    // Remember that this student listens, so tomorrow's voice is made ahead.
    if (result.status !== "unavailable" && profile.coachListener !== true) {
      await profileRef
        .set({ coachListener: true }, { merge: true })
        .catch((e) => console.error("[coach] listener flag failed:", e));
    }

    return NextResponse.json(result, { headers: { "Cache-Control": "private, no-store" } });
  } catch (e) {
    return apiError(e, "Could not prepare the voice note");
  }
}
