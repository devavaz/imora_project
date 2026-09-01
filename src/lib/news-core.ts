/**
 * The parts of product news a server component may touch: dates and the
 * unread rule. No React, no storage — `src/lib/news.ts` is the client half,
 * and `/news/<id>` renders on the server, where a `"use client"` module's
 * exports are references rather than functions it can call.
 *
 * Two rules decide what counts as unread, and both matter:
 *
 * 1. A post is unread until its **id** is stored as seen. Ids, not a
 *    last-visited timestamp: two posts published on the same day would race a
 *    timestamp, and the second one would land already-read for anyone who
 *    opened the page between them.
 * 2. Only posts from the last {@link UNREAD_WINDOW_DAYS} days can be unread at
 *    all. Without this a first-time visitor meets the whole archive as a
 *    "9+" badge, which reads as a bug. News older than a month is history —
 *    still on the page, just no longer shouting.
 */

import type { NewsPost } from "@/data/news";

/** How long a post stays eligible to be counted as unread. */
export const UNREAD_WINDOW_DAYS = 30;

const DAY_MS = 86_400_000;

const MONTHS = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];

/**
 * Epoch ms for a `YYYY-MM-DD` day, at UTC midnight. Parsed from the string
 * rather than through `new Date(str)` so the same post never lands on
 * different sides of a boundary for a reader in Tashkent and one in London.
 * Returns NaN for anything malformed, which sorts and compares as "not recent".
 */
export function parseNewsDay(date: string): number {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
  if (!m) return NaN;
  return Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
}

/** "25 August 2026". Deterministic — no locale, so SSR and client agree. */
export function formatNewsDate(date: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
  if (!m) return date;
  return `${Number(m[3])} ${MONTHS[Number(m[2]) - 1]} ${m[1]}`;
}

/** True if `date` falls inside the unread window ending at `nowMs`. */
export function isRecent(date: string, nowMs: number): boolean {
  const day = parseNewsDay(date);
  if (Number.isNaN(day)) return false;
  // Compare against the *end* of the publish day: a post dated today is recent
  // for a reader whose clock is behind UTC midnight.
  return nowMs - (day + DAY_MS) < UNREAD_WINDOW_DAYS * DAY_MS;
}

/** Posts a reader has not opened yet, newest first. Pure — used by the test. */
export function unreadPosts(
  posts: readonly NewsPost[],
  seen: Iterable<string>,
  nowMs: number,
): NewsPost[] {
  const seenSet = new Set(seen);
  return posts.filter((p) => !seenSet.has(p.id) && isRecent(p.date, nowMs));
}
