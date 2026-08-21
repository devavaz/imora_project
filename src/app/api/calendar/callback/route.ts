import { NextResponse } from "next/server";
import { getUser } from "@/lib/auth-server";
import { getGoogleOAuthClient } from "@/lib/calendar/google";
import { appOrigin, calendarRedirectUri, verifyCalendarState } from "@/lib/calendar/oauth-state";
import { mergeCalendarTokens } from "@/lib/calendar/tokens";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Always land the user back on the planner. This route is reached by a browser
 * redirect from Google, so a bare JSON error would strand them on a blank page
 * of API output — the failure has to be carried in the URL instead.
 */
function planner(status: string) {
  return NextResponse.redirect(
    new URL(`/planner?calendarSync=${encodeURIComponent(status)}`, appOrigin()),
  );
}

export async function GET(req: Request) {
  // checkRevoked: this request ends with a long-lived Google credential being
  // written against the session's uid, which is exactly the "sensitive route"
  // case that warrants the extra Auth round trip.
  const user = await getUser({ checkRevoked: true });
  if (!user) {
    return NextResponse.redirect(new URL("/login", appOrigin()));
  }

  const url = new URL(req.url);
  const denied = url.searchParams.get("error");
  // The user pressed Cancel on Google's consent screen. Not an error worth
  // logging or alarming them about.
  if (denied) return planner(denied === "access_denied" ? "cancelled" : "error");

  const code = url.searchParams.get("code");
  const state = url.searchParams.get("state");
  if (!code || !state) return planner("error");

  // State is HMAC-signed and bound to the uid that started the flow, so a
  // replayed or cross-user callback cannot attach someone else's Google
  // account to this session.
  const parsed = verifyCalendarState(state);
  if (!parsed || parsed.uid !== user.uid) return planner("expired");

  try {
    const oauth2Client = getGoogleOAuthClient(calendarRedirectUri());
    const { tokens } = await oauth2Client.getToken(code);

    // Merge, never overwrite: a re-consent that Google answers without a
    // refresh_token must not wipe the one we already hold.
    await mergeCalendarTokens(user.uid, tokens);

    return planner("success");
  } catch (err) {
    console.error("[calendar.callback] token exchange failed:", err);
    return planner("error");
  }
}
