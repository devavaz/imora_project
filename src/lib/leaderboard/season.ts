/**
 * Weekly leaderboard seasons.
 *
 * A season is one Monday→Sunday week in a single fixed timezone (Asia/Tashkent
 * by default — see `local-day.ts`). Deliberately *not* per-user local: a
 * leaderboard is a shared object, so everyone on it must agree on when the week
 * turns over. Streaks and dailyActivity stay per-user local; seasons do not.
 *
 * Season ids are the start day (`"w2026-08-17"`), not an ISO week number —
 * ISO weeks have year-boundary edge cases that buy us nothing here, and a
 * date-shaped id sorts and debugs cleanly.
 *
 * Pure module: no I/O, no db. Unit-tested in season.test.ts.
 */

import { DEFAULT_TZ, addCalendarDays, calendarDayDiff, localDateString } from "@/lib/local-day";

/** Monday the season numbering counts from (2024-01-01 was a Monday). */
const EPOCH_MONDAY = "2024-01-01";

export const SEASON_TZ = DEFAULT_TZ;
export const SEASON_DAYS = 7;

export interface Season {
  /** Stable id, e.g. "w2026-08-17". */
  id: string;
  /** Human season counter since the epoch Monday, e.g. 138. */
  number: number;
  /** Monday, YYYY-MM-DD. */
  startYmd: string;
  /** Sunday, YYYY-MM-DD. */
  endYmd: string;
  /** The seven days of the season, Monday first. */
  days: string[];
}

/** 0 = Monday … 6 = Sunday, for a YYYY-MM-DD (no timezone shift). */
export function weekdayIndex(ymd: string): number {
  const [y, m, d] = ymd.split("-").map(Number);
  if (!y || !m || !d) return 0;
  // getUTCDay: 0 = Sunday. Rotate so the week starts on Monday.
  return (new Date(Date.UTC(y, m - 1, d)).getUTCDay() + 6) % 7;
}

/** The Monday of the week containing `ymd`. */
export function seasonStartYmd(ymd: string): string {
  return addCalendarDays(ymd, -weekdayIndex(ymd));
}

export function seasonIdFromStart(startYmd: string): string {
  return `w${startYmd}`;
}

export function seasonFromYmd(ymd: string): Season {
  const startYmd = seasonStartYmd(ymd);
  const sinceEpoch = calendarDayDiff(EPOCH_MONDAY, startYmd) ?? 0;
  return {
    id: seasonIdFromStart(startYmd),
    number: Math.floor(sinceEpoch / SEASON_DAYS) + 1,
    startYmd,
    endYmd: addCalendarDays(startYmd, SEASON_DAYS - 1),
    days: Array.from({ length: SEASON_DAYS }, (_, i) => addCalendarDays(startYmd, i)),
  };
}

/** The season in progress at `date` (default now). */
export function currentSeason(date: Date = new Date(), tz: string = SEASON_TZ): Season {
  return seasonFromYmd(localDateString(tz, date));
}

/** Offset of `tz` from UTC at a given instant, in ms. */
function zoneOffsetMs(instantMs: number, tz: string): number {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: tz || SEASON_TZ,
    hour12: false,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  }).formatToParts(new Date(instantMs));
  const get = (type: string) => Number(parts.find((p) => p.type === type)?.value ?? 0);
  // hour12:false can render midnight as "24" in some engines.
  const hour = get("hour") % 24;
  const asUtc = Date.UTC(get("year"), get("month") - 1, get("day"), hour, get("minute"), get("second"));
  return asUtc - instantMs;
}

/**
 * UTC instant of 00:00 local on `ymd` in `tz`.
 * Two passes so a DST transition inside the guess window still resolves
 * (Tashkent has no DST, but the helper must not be wrong elsewhere).
 */
export function localMidnightMs(ymd: string, tz: string = SEASON_TZ): number {
  const naive = Date.parse(`${ymd}T00:00:00Z`);
  if (Number.isNaN(naive)) return Date.now();
  const first = naive - zoneOffsetMs(naive, tz);
  return naive - zoneOffsetMs(first, tz);
}

/** Instant the season closes — 00:00 local on the Monday after it. */
export function seasonEndsAtMs(season: Season, tz: string = SEASON_TZ): number {
  return localMidnightMs(addCalendarDays(season.startYmd, SEASON_DAYS), tz);
}

/** 0→1 through the season at `date`, clamped. */
export function seasonProgress(season: Season, date: Date = new Date(), tz: string = SEASON_TZ): number {
  const start = localMidnightMs(season.startYmd, tz);
  const end = seasonEndsAtMs(season, tz);
  if (end <= start) return 0;
  return Math.min(1, Math.max(0, (date.getTime() - start) / (end - start)));
}

/** "Aug 17 – Aug 23" */
export function seasonLabel(season: Season): string {
  const fmt = (ymd: string) => {
    const [y, m, d] = ymd.split("-").map(Number);
    return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
      timeZone: "UTC",
    });
  };
  return `${fmt(season.startYmd)} – ${fmt(season.endYmd)}`;
}

/* ── Calendar month, the monthly board's window ────────────────────────────
 * The monthly board is not a season — it is the calendar month in the same
 * fixed timezone, so it needs its own start/end pair. Kept here beside the
 * season helpers because the two share `localMidnightMs` and must agree on
 * what "midnight" means. */

/** First day of the month containing `ymd`. */
export function monthStartYmd(ymd: string): string {
  return `${ymd.slice(0, 7)}-01`;
}

/** First day of the month *after* the one containing `ymd` — i.e. when it ends. */
export function nextMonthStartYmd(ymd: string): string {
  const [y, m] = ymd.split("-").map(Number);
  if (!y || !m) return monthStartYmd(ymd);
  return m === 12 ? `${y + 1}-01-01` : `${y}-${String(m + 1).padStart(2, "0")}-01`;
}

/** "August 2026" */
export function monthLabel(ymd: string): string {
  const [y, m] = ymd.split("-").map(Number);
  if (!y || !m) return ymd;
  return new Date(Date.UTC(y, m - 1, 1)).toLocaleDateString("en-US", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });
}
