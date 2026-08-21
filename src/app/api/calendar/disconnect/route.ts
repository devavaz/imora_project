import { NextResponse } from "next/server";
import { google } from "googleapis";
import { getUser } from "@/lib/auth-server";
import { CalendarAuthError, withCalendarAuth } from "@/lib/calendar/google";
import { clearCalendarTokens } from "@/lib/calendar/tokens";
import { SYNC_TAG_KEY, SYNC_TAG_VALUE } from "@/lib/calendar/events";
import { apiError } from "@/lib/api-error";
import { callerKey, checkRateLimit } from "@/lib/rate-limit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Disconnect Google Calendar: remove the events we created, revoke the grant,
 * then drop the stored tokens.
 *
 * Order matters. Revoking first would leave the user's calendar littered with
 * events we can no longer delete, and no way to clean them up short of doing it
 * by hand. Every step is best-effort — the tokens are cleared even if Google is
 * unreachable, because leaving a credential behind is the worse failure.
 */
export async function POST(req: Request) {
  const user = await getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const limited = await checkRateLimit(callerKey(req, user.uid), {
    scope: "calendar.disconnect",
    limit: 5,
    windowMs: 60_000,
  });
  if (limited) return limited;

  let removed = 0;
  try {
    await withCalendarAuth(user.uid, async (auth) => {
      const calendar = google.calendar({ version: "v3", auth });

      let pageToken: string | undefined;
      do {
        const page = await calendar.events.list({
          calendarId: "primary",
          privateExtendedProperty: [`${SYNC_TAG_KEY}=${SYNC_TAG_VALUE}`],
          showDeleted: false,
          singleEvents: true,
          maxResults: 250,
          pageToken,
        });
        for (const item of page.data.items ?? []) {
          if (!item.id) continue;
          try {
            await calendar.events.delete({ calendarId: "primary", eventId: item.id });
            removed++;
          } catch {
            /* already gone */
          }
        }
        pageToken = page.data.nextPageToken ?? undefined;
      } while (pageToken);

      const token = auth.credentials.refresh_token || auth.credentials.access_token;
      if (token) await auth.revokeToken(token).catch(() => {});
    });
  } catch (err) {
    // A dead grant is the expected case here — there is nothing left to revoke,
    // so fall through and clear our copy. Anything else is worth surfacing.
    if (!(err instanceof CalendarAuthError)) {
      await clearCalendarTokens(user.uid).catch(() => {});
      return apiError(err, "Disconnected, but some events may remain in your calendar");
    }
  }

  await clearCalendarTokens(user.uid);
  return NextResponse.json({ success: true, removed });
}
