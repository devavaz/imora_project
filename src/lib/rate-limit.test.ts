import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { callerKey, checkRateLimit } from "./rate-limit";

const OPTS = { limit: 3, windowMs: 60_000 };

let scopeCounter = 0;
function freshScope() {
  scopeCounter += 1;
  return `test-scope-${scopeCounter}`;
}

describe("checkRateLimit", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    // Force in-memory path in tests.
    delete process.env.UPSTASH_REDIS_REST_URL;
    delete process.env.UPSTASH_REDIS_REST_TOKEN;
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("allows requests under the limit", async () => {
    const scope = freshScope();
    expect(await checkRateLimit("u:1", { ...OPTS, scope })).toBeNull();
    expect(await checkRateLimit("u:1", { ...OPTS, scope })).toBeNull();
    expect(await checkRateLimit("u:1", { ...OPTS, scope })).toBeNull();
  });

  it("returns a 429 with Retry-After once the limit is hit", async () => {
    const scope = freshScope();
    for (let i = 0; i < OPTS.limit; i++) {
      await checkRateLimit("u:1", { ...OPTS, scope });
    }

    const res = await checkRateLimit("u:1", { ...OPTS, scope });
    expect(res).not.toBeNull();
    expect(res!.status).toBe(429);
    expect(Number(res!.headers.get("Retry-After"))).toBeGreaterThan(0);
    const body = await res!.json();
    expect(body.error).toBe("Too many requests");
  });

  it("tracks different callers independently", async () => {
    const scope = freshScope();
    for (let i = 0; i < OPTS.limit; i++) {
      await checkRateLimit("u:1", { ...OPTS, scope });
    }
    expect(await checkRateLimit("u:1", { ...OPTS, scope })).not.toBeNull();
    expect(await checkRateLimit("u:2", { ...OPTS, scope })).toBeNull();
  });

  it("does not let a short-window sweep loosen a long-window bucket", async () => {
    // Regression: sweep() used the triggering request's windowMs for every
    // bucket, so any 60s-scope traffic pruned 5-minute buckets down to 60s.
    const longScope = freshScope();
    const shortScope = freshScope();
    const LONG = { limit: 3, windowMs: 5 * 60_000, scope: longScope };
    const SHORT = { limit: 100, windowMs: 60_000, scope: shortScope };

    for (let i = 0; i < LONG.limit; i++) {
      expect(await checkRateLimit("u:1", LONG)).toBeNull();
    }
    expect(await checkRateLimit("u:1", LONG)).not.toBeNull();

    // 61s later, short-window traffic triggers the periodic sweep.
    vi.advanceTimersByTime(61_000);
    expect(await checkRateLimit("u:2", SHORT)).toBeNull();

    // The 5-minute bucket must still be full — its hits are only 61s old.
    expect(await checkRateLimit("u:1", LONG)).not.toBeNull();
  });

  it("frees the budget after the window slides past", async () => {
    const scope = freshScope();
    for (let i = 0; i < OPTS.limit; i++) {
      await checkRateLimit("u:1", { ...OPTS, scope });
    }
    expect(await checkRateLimit("u:1", { ...OPTS, scope })).not.toBeNull();

    vi.advanceTimersByTime(OPTS.windowMs + 1);
    expect(await checkRateLimit("u:1", { ...OPTS, scope })).toBeNull();
  });
});

describe("callerKey", () => {
  it("prefers the authenticated uid", () => {
    const req = new Request("http://test", { headers: { "x-forwarded-for": "1.2.3.4" } });
    expect(callerKey(req, "abc")).toBe("u:abc");
  });

  it("falls back to the first x-forwarded-for hop", () => {
    const req = new Request("http://test", { headers: { "x-forwarded-for": "1.2.3.4, 5.6.7.8" } });
    expect(callerKey(req)).toBe("ip:1.2.3.4");
  });

  it("uses a shared anonymous bucket when no identity exists", () => {
    const req = new Request("http://test");
    expect(callerKey(req)).toBe("ip:anon");
  });
});
