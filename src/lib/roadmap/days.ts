/**
 * How long a daily Challenge road can be. The longest road is six months;
 * every per-day route accepts a day up to this, and the day plans that are
 * shorter (listening, reading: 30 days) start again from their first day.
 */
export const MAX_CHALLENGE_DAY = 180;

/** A `?day=` query value, or null when it is not a Challenge day. */
export function challengeDay(raw: string | null): number | null {
  const day = Number(raw);
  return Number.isInteger(day) && day >= 1 && day <= MAX_CHALLENGE_DAY ? day : null;
}
