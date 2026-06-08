// Tiny in-process TTL cache for DB-backed content reads.
//
// Content (Cambridge tests, drills, curriculum, lessons) lives in Firestore and
// changes only when the seed script runs, so caching each read for a few minutes
// avoids a Firestore round-trip on every request while still picking up new
// content shortly after a re-seed. Cache is per server process (best-effort).
const store = new Map<string, { at: number; value: unknown }>();

const DEFAULT_TTL_MS = 5 * 60 * 1000;

export async function cached<T>(
  key: string,
  fn: () => Promise<T>,
  ttlMs: number = DEFAULT_TTL_MS,
): Promise<T> {
  const hit = store.get(key);
  const now = Date.now();
  if (hit && now - hit.at < ttlMs) return hit.value as T;
  const value = await fn();
  store.set(key, { at: now, value });
  return value;
}

/** Drop a single key or the whole cache (e.g. after a re-seed). */
export function invalidateContentCache(key?: string): void {
  if (key) store.delete(key);
  else store.clear();
}
