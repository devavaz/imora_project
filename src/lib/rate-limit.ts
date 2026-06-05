// In-memory sliding-window rate limiter for Next.js route handlers.
//
// Good enough for beta on a single Node instance. Once you scale horizontally,
// swap the Map for Upstash/Redis — the public API stays the same.

import { NextResponse } from "next/server";

type Bucket = { hits: number[]; };
const buckets = new Map<string, Bucket>();

// Periodic GC so we don't leak forever-growing keys.
let lastSweep = 0;
function sweep(now: number, windowMs: number) {
  if (now - lastSweep < 60_000) return;
  lastSweep = now;
  for (const [key, b] of buckets) {
    b.hits = b.hits.filter((t) => now - t < windowMs);
    if (b.hits.length === 0) buckets.delete(key);
  }
}

export interface RateLimitOptions {
  /** Max requests per window. */
  limit: number;
  /** Window in milliseconds. */
  windowMs: number;
  /** Bucket key — e.g. "profile", "feedback". Combined with the caller id. */
  scope: string;
}

/**
 * Check the limit for `id` (uid or IP) under `scope`.
 * Returns `null` when allowed, or a 429 NextResponse when exceeded.
 */
export function checkRateLimit(
  id: string,
  { limit, windowMs, scope }: RateLimitOptions,
): NextResponse | null {
  const now = Date.now();
  sweep(now, windowMs);

  const key = `${scope}:${id}`;
  const bucket = buckets.get(key) ?? { hits: [] };
  bucket.hits = bucket.hits.filter((t) => now - t < windowMs);

  if (bucket.hits.length >= limit) {
    const retryMs = windowMs - (now - bucket.hits[0]);
    const retryAfter = Math.max(1, Math.ceil(retryMs / 1000));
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

  bucket.hits.push(now);
  buckets.set(key, bucket);
  return null;
}

/**
 * Best-effort caller identity: prefer the authenticated uid, fall back to IP.
 * Anonymous testers behind shared NAT will share a bucket — that's the point.
 */
export function callerKey(req: Request, uid?: string | null): string {
  if (uid) return `u:${uid}`;
  const fwd = req.headers.get("x-forwarded-for");
  const ip = fwd?.split(",")[0]?.trim() || req.headers.get("x-real-ip") || "anon";
  return `ip:${ip}`;
}
