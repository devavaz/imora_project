import { NextResponse } from "next/server";
import { google, type calendar_v3 } from "googleapis";
import { getUser } from "@/lib/auth-server";
import { db } from "@/lib/db";
import { CalendarAuthError, withCalendarAuth } from "@/lib/calendar/google";
import { appOrigin } from "@/lib/calendar/oauth-state";
import {
  buildDesiredEvents,
  eventMatches,
  MAX_EVENTS,
  SYNC_TAG_KEY,
  SYNC_TAG_VALUE,
  type DesiredEvent,
} from "@/lib/calendar/events";
import type { TaskMap } from "@/lib/planner/plan";
import { apiError } from "@/lib/api-error";
import { callerKey, checkRateLimit } from "@/lib/rate-limit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const CALENDAR_ID = "primary";

function needsAuth() {
  return NextResponse.json({ needsAuth: true }, { status: 401 });
}

function toGoogleEvent(e: DesiredEvent): calendar_v3.Schema$Event {
  return {
    id: e.id,
    summary: e.summary,
    description: e.description,
    start: { date: e.start },
    end: { date: e.end },
    transparency: e.transparency,
    reminders: e.useDefaultReminders
      ? { useDefault: true }
      : { useDefault: false, overrides: [] },
    source: { title: "Imora", url: `${appOrigin()}/planner` },
    // The tag is how the next sync recognises its own events. Without it we
    // would have no way to update or clean up without touching events the user
    // created themselves.
    extendedProperties: { private: { [SYNC_TAG_KEY]: SYNC_TAG_VALUE } },
  };
}

/**
 * Server day, minus a day of slack. The plan's date keys are the user's local
 * days and we do not store their timezone, so a strict UTC "today" would drop
 * the current day's event for anyone far enough west.
 */
function syncFloor(): string {
  const now = new Date();
  now.setUTCDate(now.getUTCDate() - 1);
  return now.toISOString().slice(0, 10);
}

export async function POST(req: Request) {
  const user = await getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const limited = await checkRateLimit(callerKey(req, user.uid), {
    scope: "calendar.sync",
    limit: 10,
    windowMs: 60_000,
  });
  if (limited) return limited;

  try {
    const [planSnap, profileSnap] = await Promise.all([
      db.collection("study_plans").doc(user.uid).get(),
      db.collection("profiles").doc(user.uid).get(),
    ]);

    const plan = planSnap.exists ? planSnap.data() : undefined;
    const profile = profileSnap.exists ? profileSnap.data() : undefined;
    const examDate =
      typeof profile?.satTestDate === "string" && profile.satTestDate
        ? profile.satTestDate
        : null;

    const desired = buildDesiredEvents({
      uid: user.uid,
      tasks: (plan?.tasks ?? {}) as TaskMap,
      examDate,
      from: syncFloor(),
      plannerUrl: `${appOrigin()}/planner`,
    });

    const result = await withCalendarAuth(user.uid, async (auth) => {
      const calendar = google.calendar({ version: "v3", auth });

      // Everything this app has previously written, so the diff can update in
      // place and delete what the plan no longer calls for. The old code called
      // events.insert unconditionally, which meant every press of Sync added
      // another copy of the same exam-day event.
      const existing = new Map<string, calendar_v3.Schema$Event>();
      let pageToken: string | undefined;
      do {
        const page = await calendar.events.list({
          calendarId: CALENDAR_ID,
          privateExtendedProperty: [`${SYNC_TAG_KEY}=${SYNC_TAG_VALUE}`],
          showDeleted: false,
          singleEvents: true,
          maxResults: 250,
          pageToken,
        });
        for (const item of page.data.items ?? []) {
          if (item.id) existing.set(item.id, item);
        }
        pageToken = page.data.nextPageToken ?? undefined;
      } while (pageToken && existing.size < MAX_EVENTS * 4);

      let created = 0;
      let updated = 0;
      let deleted = 0;

      for (const event of desired) {
        const remote = existing.get(event.id);
        if (remote && eventMatches(event, remote)) continue;

        if (remote) {
          await calendar.events.update({
            calendarId: CALENDAR_ID,
            eventId: event.id,
            requestBody: toGoogleEvent(event),
          });
          updated++;
        } else {
          try {
            await calendar.events.insert({
              calendarId: CALENDAR_ID,
              requestBody: toGoogleEvent(event),
            });
            created++;
          } catch (err) {
            // 409 means the id exists but was outside our list window — most
            // often an event the user dragged out of range or soft-deleted.
            // Updating by id revives it rather than failing the whole sync.
            const status = (err as { response?: { status?: number } })?.response?.status;
            if (status !== 409) throw err;
            await calendar.events.update({
              calendarId: CALENDAR_ID,
              eventId: event.id,
              requestBody: toGoogleEvent(event),
            });
            updated++;
          }
        }
      }

      const wanted = new Set(desired.map((e) => e.id));
      for (const id of existing.keys()) {
        if (wanted.has(id)) continue;
        try {
          await calendar.events.delete({ calendarId: CALENDAR_ID, eventId: id });
          deleted++;
        } catch (err) {
          // Already gone — the user deleted it by hand. Nothing to do.
          const status = (err as { response?: { status?: number } })?.response?.status;
          if (status !== 404 && status !== 410) throw err;
        }
      }

      return { created, updated, deleted };
    });

    return NextResponse.json({ success: true, ...result, total: desired.length });
  } catch (err) {
    if (err instanceof CalendarAuthError) return needsAuth();
    return apiError(err, "Could not sync your plan to Google Calendar");
  }
}
