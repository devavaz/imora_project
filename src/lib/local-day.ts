/**
 * Calendar-day helpers in a real IANA timezone (default Asia/Tashkent).
 * Prefer this over `toISOString().split("T")[0]` (UTC) for streaks, daily
 * challenges, and dailyActivity docs so midnight behaves correctly for UZ users.
 */

export const DEFAULT_TZ = "Asia/Tashkent";

/** YYYY-MM-DD in `timeZone` for the given instant (default now). */
export function localDateString(
  timeZone: string = DEFAULT_TZ,
  date: Date = new Date(),
): string {
  // en-CA yields ISO-like YYYY-MM-DD
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: timeZone || DEFAULT_TZ,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date);
}

/** Pure calendar arithmetic on YYYY-MM-DD (no timezone shift). */
export function addCalendarDays(ymd: string, delta: number): string {
  const [y, m, d] = ymd.split("-").map(Number);
  if (!y || !m || !d) return ymd;
  const utc = new Date(Date.UTC(y, m - 1, d));
  utc.setUTCDate(utc.getUTCDate() + delta);
  return utc.toISOString().slice(0, 10);
}

export function localYesterday(
  timeZone: string = DEFAULT_TZ,
  date: Date = new Date(),
): string {
  return addCalendarDays(localDateString(timeZone, date), -1);
}

/**
 * Prefer profile.telegramTimezone (set by reminder prefs / Telegram link),
 * then profile.timezone, then default.
 */
export function profileTimeZone(
  profile?: { telegramTimezone?: unknown; timezone?: unknown } | null,
): string {
  if (typeof profile?.telegramTimezone === "string" && profile.telegramTimezone) {
    return profile.telegramTimezone;
  }
  if (typeof profile?.timezone === "string" && profile.timezone) {
    return profile.timezone;
  }
  return DEFAULT_TZ;
}
