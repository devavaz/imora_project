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
// Development: in-process TTL defaults to 2 minutes so hot reloads don't burn
// Spark Firestore quota. Override with CONTENT_CACHE_DEV_TTL_MS, or set
// CONTENT_CACHE_LIVE=1 for the old ~2s "content feels live" window. Full
// bypass is still available via CONTENT_CACHE_BYPASS=1. Production keeps
// dual-layer TTL.
//
// Cross-app invalidation: get9admin POSTs /api/admin/invalidate-content after
// a save so the learner app drops its Map immediately (see that route).
//
// Full `"use cache"` + cacheComponents migration is left for later; this
// upgrade gets the cross-instance win without rewriting every route.

import { unstable_cache, revalidateTag } from "next/cache";

const store = new Map<string, { at: number; value: unknown }>();

/**
 * Misses in flight, by key. A cold instance taking several requests at once
 * (every home load calls `getDailyDrillTypeCounts`; every exam page calls the
 * catalog) used to run the loader once *per request* until the first one
 * landed. Now the first miss owns the load and the rest await the same
 * promise, so a burst costs one read instead of N.
 */
const inflight = new Map<string, Promise<unknown>>();

const DEFAULT_TTL_MS = 5 * 60 * 1000;

/**
 * In `next dev`, cap TTL so refresh storms coalesce without re-hitting
 * Firestore on every HMR/render.
 *
 * Default is 2 minutes (safe for UI work on Spark). For live content authoring
 * use `CONTENT_CACHE_LIVE=1` (~2s) or set `CONTENT_CACHE_DEV_TTL_MS` explicitly.
 * `CONTENT_CACHE_BYPASS=1` disables caching entirely (seeding).
 */
const DEV_TTL_MS = (() => {
  const raw = Number(process.env.CONTENT_CACHE_DEV_TTL_MS);
  if (Number.isFinite(raw) && raw > 0) return raw;
  if (
    process.env.CONTENT_CACHE_LIVE === "1" ||
    process.env.CONTENT_CACHE_LIVE === "true"
  ) {
    return 2_000;
  }
  return 120_000;
})();

/** True when running `next dev`. */
const IS_DEV = process.env.NODE_ENV === "development";

/**
 * Force live Firestore on every content read. Set CONTENT_CACHE_BYPASS=1 when
 * seeding and you need guaranteed instant re-reads with no TTL window.
 */
const BYPASS =
  process.env.CONTENT_CACHE_BYPASS === "1" ||
  process.env.CONTENT_CACHE_BYPASS === "true";

/** Shared tag for all content cached through this module. */
export const CONTENT_CACHE_TAG = "content";

export async function cached<T>(
  key: string,
  fn: () => Promise<T>,
  ttlMs: number = DEFAULT_TTL_MS,
  tags: string[] = [],
): Promise<T> {
  if (BYPASS) return fn();

  // Dev: never hold content longer than DEV_TTL_MS (admin edits feel live).
  const effectiveTtl = IS_DEV ? Math.min(ttlMs, DEV_TTL_MS) : ttlMs;

  // Process-local Map (works in dev + prod). Stops one browser refresh storm
  // from re-running drill type counts / catalog reads dozens of times.
  const hit = store.get(key);
  const now = Date.now();
  if (hit && now - hit.at < effectiveTtl) return hit.value as T;

  const pending = inflight.get(key);
  if (pending) return pending as Promise<T>;

  // Dev: only use the in-process Map — skip Next Data Cache so cold starts
  // still re-fetch. Prod: dual-layer as before.
  const load = (async () => {
    const value = IS_DEV
      ? await fn()
      : await unstable_cache(fn, [key], {
          revalidate: Math.max(1, Math.ceil(effectiveTtl / 1000)),
          tags: [CONTENT_CACHE_TAG, ...tags],
        })();
    // Stamped when the value *arrives*, not when the miss started. A loader
    // slower than its own TTL (the 48-query drill-meta rebuild) would
    // otherwise be born already expired and re-run on the very next request.
    store.set(key, { at: Date.now(), value });
    return value;
  })();
  inflight.set(key, load);
  try {
    return await load;
  } finally {
    inflight.delete(key);
  }
}

/**
 * Drop process-local entries and mark the Next Data Cache stale.
 * Safe to call from API routes / server actions after a re-seed or admin edit.
 *
 * When `key` is set we still revalidate the shared tag so Next Data Cache
 * entries for related keys (catalog, book-index) are not left stale in prod.
 */
export function invalidateContentCache(key?: string): void {
  // Always drop the whole process Map. A single-key delete left sibling
  // catalog entries stale for up to TTL after admin edits.
  void key;
  store.clear();
  inflight.clear();

  try {
    // Immediate expire so the next request recomputes rather than serving
    // stale-while-revalidate content after admin uploads / re-seeds.
    revalidateTag(CONTENT_CACHE_TAG, { expire: 0 });
  } catch {
    // Outside a Next request context (scripts, tests) revalidateTag may throw.
  }
}
