// Sliding-window rate limiter for Next.js route handlers.
//
// Two backends, and which one a limit gets is a decision made per call site:
//
//   - **In-process `Map` — the default.** Counts per function instance, so the
//     real ceiling is the stated limit times however many instances are warm.
//     Right for every limit whose actual wall is somewhere else: a durable
//     per-user counter in the store, or an operation cheap enough that a
//     multiplied ceiling is still a ceiling.
//   - **Upstash Redis — `shared: true`.** One counter across every instance.
//     Reserved for the limits that *are* the wall: guessing a secret, spending
//     money, or sending mail to an address the caller chose. A per-instance
//     count does not merely loosen those, it removes the property they exist
//     for — a 6-digit login code guessed at 10/min/instance falls N times
//     faster with N instances, and nothing else in the request path notices.
//
// The split is also what keeps Redis inside a free plan. Every `shared` scope
// is a once-or-twice-in-an-account's-life event (reset a password, redeem an
// invite, grade an essay), so the whole set costs a handful of commands per
// user; the high-volume scopes — session refresh, login polling, every content
// read — never leave the instance. Marking a hot scope `shared` is how that
// budget gets spent in a week: `auth.telegram.session.poll` alone is ~200 polls
// per login attempt, which at four commands each would outspend all the rest
// of the app combined.

import { NextResponse } from "next/server";

export interface RateLimitOptions {
  limit: number;
  windowMs: number;
  scope: string;
  /**
   * Count this scope in Redis, shared across instances, when Upstash is
   * configured. Opt-in: the default is the per-instance `Map`. See the file
   * header for which limits earn it. Forgetting it on a new abuse wall
   * degrades that wall rather than breaking the route — silent, so the call
   * sites that carry it state their reason in a comment.
   */
  shared?: boolean;
}

type Bucket = { hits: number[]; windowMs: number };
const buckets = new Map<string, Bucket>();
let lastSweep = 0;

// Prune each bucket by its OWN window. Using the triggering request's window
// for every bucket let a short-window scope (e.g. drills.list, 60s) wipe hits
// out of long-window buckets (e.g. send-password-reset, 5min), silently
// loosening those limits to the shortest window in play.
function sweep(now: number) {
  if (now - lastSweep < 60_000) return;
  lastSweep = now;
  for (const [key, b] of buckets) {
    b.hits = b.hits.filter((t) => now - t < b.windowMs);
    if (b.hits.length === 0) buckets.delete(key);
  }
}

function limitedResponse(limit: number, retryAfter: number): NextResponse {
  return NextResponse.json(
    { error: "Too many requests", retryAfter },
    {
      status: 429,
      headers: {
        "Retry-After": String(retryAfter),
        "X-RateLimit-Limit": String(limit),
        "X-RateLimit-Remaining": "0",
      },
    },
  );
}

function memoryLimit(
  id: string,
  { limit, windowMs, scope }: RateLimitOptions,
): NextResponse | null {
  const now = Date.now();
  sweep(now);
  const key = `${scope}:${id}`;
  const bucket = buckets.get(key) ?? { hits: [], windowMs };
  bucket.windowMs = windowMs;
  bucket.hits = bucket.hits.filter((t) => now - t < windowMs);

  if (bucket.hits.length >= limit) {
    const retryMs = windowMs - (now - bucket.hits[0]);
    return limitedResponse(limit, Math.max(1, Math.ceil(retryMs / 1000)));
  }
  bucket.hits.push(now);
  buckets.set(key, bucket);
  return null;
}

/**
 * Upstash REST sliding window via sorted set (best-effort).
 * https://upstash.com/docs/redis/sdks/ratelimit-ts/overview — REST equivalent.
 */
async function upstashLimit(
  id: string,
  { limit, windowMs, scope }: RateLimitOptions,
): Promise<NextResponse | null> {
  const url = process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN;
  if (!url || !token) return null; // signal: not configured

  const key = `rl:${scope}:${id}`;
  const now = Date.now();
  const windowStart = now - windowMs;
  const member = `${now}:${Math.random().toString(36).slice(2, 8)}`;

  try {
    // Pipeline: ZREMRANGEBYSCORE, ZADD, ZCARD, PEXPIRE
    const pipeline = [
      ["ZREMRANGEBYSCORE", key, "0", String(windowStart)],
      ["ZADD", key, String(now), member],
      ["ZCARD", key],
      ["PEXPIRE", key, String(windowMs)],
    ];
    const res = await fetch(`${url}/pipeline`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(pipeline),
      // Don't hang the request if Redis is slow.
      signal: AbortSignal.timeout(800),
    });
    if (!res.ok) return memoryLimit(id, { limit, windowMs, scope });

    const data = (await res.json()) as { result?: unknown }[];
    // pipeline returns array of { result: ... }
    const cardEntry = data[2];
    const count = Number(
      cardEntry && typeof cardEntry === "object" && "result" in cardEntry
        ? (cardEntry as { result: unknown }).result
        : 0,
    );
    if (count > limit) {
      // Remove the member we just added so blocked attempts don't extend the
      // window — mirrors the memory limiter, which never records blocked hits.
      // Best-effort: a failure here only makes the limit slightly stricter.
      void fetch(url, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(["ZREM", key, member]),
        signal: AbortSignal.timeout(800),
      }).catch(() => {});
      return limitedResponse(limit, Math.max(1, Math.ceil(windowMs / 1000)));
    }
    return null;
  } catch {
    // Fail open to memory limiter so a Redis outage doesn't block the app.
    return memoryLimit(id, { limit, windowMs, scope });
  }
}

/**
 * Check the limit for `id` (uid or IP) under `scope`.
 *
 * Async because a `shared` scope goes to Redis over HTTP; an unshared one
 * resolves without touching the network. Callers should `await` either way.
 */
export async function checkRateLimit(
  id: string,
  opts: RateLimitOptions,
): Promise<NextResponse | null> {
  if (
    opts.shared &&
    process.env.UPSTASH_REDIS_REST_URL &&
    process.env.UPSTASH_REDIS_REST_TOKEN
  ) {
    return upstashLimit(id, opts);
  }
  return memoryLimit(id, opts);
}

/** Sync alias for rare call sites that cannot await (prefer async). */
export function checkRateLimitSync(
  id: string,
  opts: RateLimitOptions,
): NextResponse | null {
  return memoryLimit(id, opts);
}

export function callerKey(req: Request, uid?: string | null): string {
  if (uid) return `u:${uid}`;
  const fwd = req.headers.get("x-forwarded-for");
  const ip = fwd?.split(",")[0]?.trim() || req.headers.get("x-real-ip") || "anon";
  return `ip:${ip}`;
}
