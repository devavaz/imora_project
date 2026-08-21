import { NextResponse } from "next/server";
import { getUser } from "@/lib/auth-server";
import {
  CALENDAR_SCOPES,
  getGoogleOAuthClient,
  isCalendarConfigured,
} from "@/lib/calendar/google";
import { appOrigin, calendarRedirectUri, signCalendarState } from "@/lib/calendar/oauth-state";
import { hasCalendarConnection } from "@/lib/calendar/tokens";
import { apiError } from "@/lib/api-error";
import { callerKey, checkRateLimit } from "@/lib/rate-limit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Bounce back to the planner with a message the UI can render. */
function planner(reason: string) {
  return NextResponse.redirect(
    new URL(`/planner?calendarSync=${encodeURIComponent(reason)}`, appOrigin()),
  );
}

export async function GET(req: Request) {
  const user = await getUser();
  if (!user) {
    return NextResponse.redirect(new URL("/login", appOrigin()));
  }
  const limited = await checkRateLimit(callerKey(req, user.uid), {
    scope: "calendar.connect",
    limit: 10,
    windowMs: 60_000,
  });
  if (limited) return limited;

  // A missing client id used to surface as a 500 from deep inside googleapis.
  // Say so plainly instead — this is the state the app ships in until the
  // Google Cloud credentials are configured.
  if (!isCalendarConfigured()) return planner("unconfigured");

  try {
    const oauth2Client = getGoogleOAuthClient(calendarRedirectUri());

    // Google only returns a refresh token when the user is walked through
    // consent. Forcing it on every connect re-prompts people who are already
    // connected for no reason, so only force it when we have nothing stored.
    const connected = await hasCalendarConnection(user.uid);

    const authUrl = oauth2Client.generateAuthUrl({
      access_type: "offline",
      scope: CALENDAR_SCOPES,
      ...(connected ? {} : { prompt: "consent" }),
      include_granted_scopes: true,
      state: signCalendarState(user.uid),
    });
    return NextResponse.redirect(authUrl);
  } catch (err) {
    return apiError(err, "Could not start Google Calendar connect");
  }
}
