/**
 * Turns a study plan into the set of Google Calendar events that should exist.
 *
 * Pure — no I/O, no Google types — so the diffing rules are unit-testable and
 * the sync route stays a thin transport layer.
 *
 * Two design choices worth keeping:
 *
 * 1. **One all-day event per study day**, not one per task. A generated plan
 *    runs to hundreds of tasks; exploding those into the user's primary
 *    calendar makes it unusable. The day's tasks go in the description.
 *
 * 2. **All-day, not timed.** We do not store the user's timezone, so any
 *    wall-clock time we picked would be wrong for anyone outside the server's
 *    zone. All-day events sidestep the question entirely.
 */

import { createHash } from "crypto";
import type { PlanTask, TaskMap } from "@/lib/planner/plan";

/** Tags every event we own so a sync can find its own work and nothing else. */
export const SYNC_TAG_KEY = "imoraSync";
export const SYNC_TAG_VALUE = "v1";

/** Guard rails: a runaway plan must not turn into thousands of API writes. */
export const MAX_FORWARD_DAYS = 120;
export const MAX_EVENTS = 200;

export interface DesiredEvent {
  /** Stable logical identity, also the Google event id. */
  id: string;
  summary: string;
  description: string;
  /** Inclusive all-day start, YYYY-MM-DD. */
  start: string;
  /** Exclusive all-day end, YYYY-MM-DD. */
  end: string;
  /** Study blocks stay "free"; exam day marks the user busy. */
  transparency: "opaque" | "transparent";
  /** Exam day uses the user's default reminders; study blocks stay silent. */
  useDefaultReminders: boolean;
}

/**
 * Google requires event ids to be base32hex — characters `a-v` and `0-9`, 5 to
 * 1024 long. A hex digest already satisfies that (`0-9a-f` is a subset), and so
 * does the `imora` prefix.
 *
 * The uid is hashed in so two users sharing a calendar cannot collide on the
 * same id, which Google would reject as a duplicate.
 */
export function eventId(uid: string, kind: string, key: string): string {
  const digest = createHash("sha256").update(`${uid}:${kind}:${key}`).digest("hex");
  return `imora${digest.slice(0, 26)}`;
}

/** Pure UTC date arithmetic — no local-timezone round trip to shift the day. */
export function addDays(ymd: string, days: number): string {
  const [y, m, d] = ymd.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  dt.setUTCDate(dt.getUTCDate() + days);
  return dt.toISOString().slice(0, 10);
}

function isYmd(value: unknown): value is string {
  return typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value);
}

function minutesLabel(tasks: PlanTask[]): string | null {
  const total = tasks.reduce((sum, t) => sum + (typeof t.minutes === "number" ? t.minutes : 0), 0);
  if (total <= 0) return null;
  if (total < 60) return `${total} min`;
  const hours = Math.floor(total / 60);
  const rest = total % 60;
  return rest ? `${hours}h ${rest}m` : `${hours}h`;
}

function describeDay(tasks: PlanTask[], plannerUrl: string): string {
  const lines = tasks.map((t) => {
    const detail = [t.count && t.unit ? `${t.count} ${t.unit}` : null, t.timeEstimate]
      .filter(Boolean)
      .join(" · ");
    return detail ? `• ${t.title} (${detail})` : `• ${t.title}`;
  });
  return [...lines, "", `Open your plan: ${plannerUrl}`].join("\n");
}

export interface BuildOptions {
  uid: string;
  tasks: TaskMap;
  /** Profile exam date (YYYY-MM-DD), or null. */
  examDate: string | null;
  /** Lower bound for syncing, YYYY-MM-DD. Days before this are skipped. */
  from: string;
  plannerUrl: string;
}

/**
 * The events that should exist right now, oldest first.
 *
 * Days whose tasks are all complete produce no event, so finishing a day's work
 * removes it from the calendar on the next sync.
 */
export function buildDesiredEvents({
  uid,
  tasks,
  examDate,
  from,
  plannerUrl,
}: BuildOptions): DesiredEvent[] {
  const horizon = addDays(from, MAX_FORWARD_DAYS);
  const events: DesiredEvent[] = [];

  for (const date of Object.keys(tasks).sort()) {
    if (!isYmd(date) || date < from || date >= horizon) continue;
    const pending = (tasks[date] ?? []).filter((t) => t && !t.done);
    if (pending.length === 0) continue;

    const minutes = minutesLabel(pending);
    const count = `${pending.length} task${pending.length === 1 ? "" : "s"}`;
    events.push({
      id: eventId(uid, "day", date),
      summary: `IELTS study — ${count}${minutes ? ` · ${minutes}` : ""}`,
      description: describeDay(pending, plannerUrl),
      start: date,
      end: addDays(date, 1),
      transparency: "transparent",
      useDefaultReminders: false,
    });
  }

  // Exam day last in the loop but sorted into place below — it is the one event
  // that should actually block the day and fire the user's normal reminders.
  if (isYmd(examDate) && examDate >= from) {
    events.push({
      id: eventId(uid, "exam", examDate),
      summary: "IELTS exam day 🎯",
      description: `Good luck! Your plan: ${plannerUrl}`,
      start: examDate,
      end: addDays(examDate, 1),
      transparency: "opaque",
      useDefaultReminders: true,
    });
  }

  events.sort((a, b) => (a.start < b.start ? -1 : a.start > b.start ? 1 : 0));
  return events.slice(0, MAX_EVENTS);
}

/** True when the remote copy already matches — lets the sync skip the write. */
export function eventMatches(
  desired: DesiredEvent,
  remote: {
    summary?: string | null;
    description?: string | null;
    start?: { date?: string | null } | null;
    end?: { date?: string | null } | null;
    transparency?: string | null;
    status?: string | null;
  },
): boolean {
  if (remote.status === "cancelled") return false;
  return (
    (remote.summary ?? "") === desired.summary &&
    (remote.description ?? "") === desired.description &&
    (remote.start?.date ?? "") === desired.start &&
    (remote.end?.date ?? "") === desired.end &&
    // Google omits the default ("opaque") rather than echoing it back.
    (remote.transparency ?? "opaque") === desired.transparency
  );
}
