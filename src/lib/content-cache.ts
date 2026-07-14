// Dual-layer cache for DB-backed content reads.
//
// Content (Cambridge tests, drills, curriculum, lessons) lives in Firestore
// and changes only when seed/admin tooling runs. Caching avoids a Firestore
// round-trip on every request while still picking up new content after TTL
// or an explicit invalidate.
//
// Layers:
//  1. In-process Map — zero-cost hits within a warm serverless instance.
//  2. Next.js Data Cache (`unstable_cache`) — shared across instances on
//     Vercel / multi-process hosts, survives cold starts for the revalidate
//     window. Values must be JSON-serializable (no Set/Map/class instances).
//
// Development: both layers are bypassed so re-seeds show up immediately
// (no 30s–1h wait). Production keeps the dual-layer TTL behaviour.
//
// Full `"use cache"` + cacheComponents migration is left for later; this
// upgrade gets the cross-instance win without rewriting every route.

import { unstable_cache, revalidateTag } from "next/cache";

const store = new Map<string, { at: number; value: unknown }>();

const DEFAULT_TTL_MS = 5 * 60 * 1000;

/** True when running `next dev` — content must always hit Firestore live. */
const IS_DEV = process.env.NODE_ENV === "development";

/** Shared tag for all content cached through this module. */
export const CONTENT_CACHE_TAG = "content";

export async function cached<T>(
  key: string,
  fn: () => Promise<T>,
  ttlMs: number = DEFAULT_TTL_MS,
  tags: string[] = [],
): Promise<T> {
  // Dev: always recompute — seeds, answer-key edits, and new books show
  // up on the next request without waiting for TTL or revalidateTag.
  if (IS_DEV) return fn();

  const hit = store.get(key);
  const now = Date.now();
  if (hit && now - hit.at < ttlMs) return hit.value as T;

  const revalidate = Math.max(1, Math.ceil(ttlMs / 1000));
  const allTags = [CONTENT_CACHE_TAG, ...tags];

  // Next Data Cache key = keyParts. Tag list enables bulk invalidation.
  const value = await unstable_cache(fn, [key], {
    revalidate,
    tags: allTags,
  })();

  store.set(key, { at: now, value });
  return value;
}

/**
 * Drop process-local entries and mark the Next Data Cache stale.
 * Safe to call from API routes / server actions after a re-seed or admin edit.
 */
export function invalidateContentCache(key?: string): void {
  if (key) store.delete(key);
  else store.clear();

  try {
    // Immediate expire so the next request recomputes rather than serving
    // stale-while-revalidate content after admin uploads / re-seeds.
    revalidateTag(CONTENT_CACHE_TAG, { expire: 0 });
  } catch {
    // Outside a Next request context (scripts, tests) revalidateTag may throw.
  }
}
