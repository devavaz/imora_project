"use client";

import { useCallback, useRef, useSyncExternalStore } from "react";
import { NEWS } from "@/data/news";
import { unreadPosts } from "./news-core";

/**
 * Read state for product news — the badge on the sidebar's More button.
 *
 * Device-local by design. This is a notification, not practice history: there
 * is nothing to lose by reading the September post twice on a second phone,
 * and nothing here gates access, so it costs no server round trip and no
 * account write. (Compare `completion-store.ts`, which reconciles with the
 * account precisely because a completion mark *is* a record.)
 *
 * What counts as unread lives in `news-core.ts` — the server renders posts too,
 * and it cannot call into a `"use client"` module. The seen list here is pruned
 * to ids that still exist in `NEWS`, so it stays the size of the feed rather
 * than growing forever.
 */

/** localStorage key: JSON `string[]` of post ids already read on this device. */
export const NEWS_SEEN_KEY = "imora.news.seen";

/** Same-tab notification; cross-tab arrives as a native `storage` event. */
const NEWS_READ_EVENT = "news-read";

function readSeen(): string[] {
  try {
    const raw = localStorage.getItem(NEWS_SEEN_KEY);
    const parsed: unknown = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed)
      ? parsed.filter((v): v is string => typeof v === "string")
      : [];
  } catch {
    return [];
  }
}

/**
 * Ids this device has not read yet. Empty on the server — the News page reads
 * it once on mount, before `markNewsRead` clears the list, so it can flag the
 * posts that were new *on arrival* rather than none of them.
 */
export function unreadNewsIds(): string[] {
  if (typeof window === "undefined") return [];
  return unreadPosts(NEWS, readSeen(), Date.now()).map((p) => p.id);
}

/**
 * Mark every post currently in the feed as read. Called once by the News page
 * on mount — the whole feed is on screen, so there is nothing finer to track.
 */
export function markNewsRead(): void {
  if (typeof window === "undefined") return;
  const ids = NEWS.map((p) => p.id);
  const seen = new Set(readSeen());
  if (ids.every((id) => seen.has(id))) return;
  try {
    // Written from `ids`, not from the union: this drops ids of posts that have
    // since left the feed, keeping the list the size of the feed.
    localStorage.setItem(NEWS_SEEN_KEY, JSON.stringify(ids));
  } catch {
    /* private mode — the dot simply comes back next visit */
  }
  window.dispatchEvent(new CustomEvent(NEWS_READ_EVENT));
}

/* ── Hooks ──────────────────────────────────────────────────────────────────
 *
 * Both read localStorage through `useSyncExternalStore` rather than an effect
 * that calls setState. That is not style: the server has no storage, so the
 * count must be 0 in the HTML and the real value must arrive without the
 * hydration render disagreeing with it — which is exactly the split
 * `getServerSnapshot` exists for.
 * ──────────────────────────────────────────────────────────────────────── */

// Stable snapshot: recomputed only when storage changes, so React never sees a
// new value mid-render just because the clock moved.
let cached: number | null = null;

function getSnapshot(): number {
  if (cached === null) cached = unreadPosts(NEWS, readSeen(), Date.now()).length;
  return cached;
}

function subscribe(onChange: () => void): () => void {
  const handler = () => {
    cached = null;
    onChange();
  };
  window.addEventListener(NEWS_READ_EVENT, handler);
  window.addEventListener("storage", handler);
  return () => {
    window.removeEventListener(NEWS_READ_EVENT, handler);
    window.removeEventListener("storage", handler);
  };
}

/**
 * How many posts this device has not read. Always 0 on the server, so the rail
 * renders without a badge and hydration matches; the real count lands on the
 * client's first commit.
 */
export function useUnreadNews(): number {
  return useSyncExternalStore(subscribe, getSnapshot, () => 0);
}

/* Ids that were unread when the reader arrived at the feed. */
const NO_ARRIVAL: ReadonlySet<string> = new Set();

/** Stable no-op: this snapshot never changes while the feed is mounted. */
const subscribeNever = () => () => {};

/**
 * The posts that were unread when the reader opened the feed.
 *
 * Frozen for the life of the mount, in a ref rather than a module variable.
 * `NewsFeed` marks everything read on mount, so a live read would come back
 * empty and clear the "Unread" chips in the same commit that drew them — but a
 * module-level freeze is worse: React double-invokes effects in development,
 * and an unmount hook that dropped the cached set let the second mount refill
 * it from post-write storage, which is exactly how the chips went missing the
 * first time this was built. A ref survives that remount and dies with the
 * component, so the next visit — a new mount — reads storage afresh and
 * correctly flags nothing.
 *
 * The capture lands before `markNewsRead` because this hook is called above
 * that effect, and React runs a component's effects in hook order.
 */
export function useNewsArrival(): ReadonlySet<string> {
  const captured = useRef<ReadonlySet<string> | null>(null);
  const snapshot = useCallback(() => {
    if (!captured.current) captured.current = new Set(unreadNewsIds());
    return captured.current;
  }, []);
  // Server snapshot is empty: localStorage is a client fact, so the HTML ships
  // without chips and hydration has nothing to disagree about.
  return useSyncExternalStore(subscribeNever, snapshot, () => NO_ARRIVAL);
}
