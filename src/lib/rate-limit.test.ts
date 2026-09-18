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

describe("shared (Redis-backed) scopes", () => {
  const REDIS = {
    UPSTASH_REDIS_REST_URL: "https://redis.test",
    UPSTASH_REDIS_REST_TOKEN: "token",
  };

  beforeEach(() => {
    Object.assign(process.env, REDIS);
  });
  afterEach(() => {
    delete process.env.UPSTASH_REDIS_REST_URL;
    delete process.env.UPSTASH_REDIS_REST_TOKEN;
    vi.unstubAllGlobals();
  });

  it("does not touch the network for an unshared scope, even with Redis configured", async () => {
    // The whole point of the opt-in. Before it, every one of ~70 call sites
    // paid a Redis round trip per request, which is both the latency on the
    // reader's path and the entire free-plan command budget.
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);

    expect(await checkRateLimit("u:1", { ...OPTS, scope: freshScope() })).toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("sends a shared scope to Redis", async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => [{ result: 0 }, { result: 1 }, { result: 1 }, { result: 1 }],
    });
    vi.stubGlobal("fetch", fetchMock);

    expect(
      await checkRateLimit("ip:1.2.3.4", { ...OPTS, scope: freshScope(), shared: true }),
    ).toBeNull();
    expect(fetchMock).toHaveBeenCalledOnce();
    expect(String(fetchMock.mock.calls[0][0])).toContain("redis.test");
  });

  it("falls back to the in-process count when Redis is not configured", async () => {
    // A missing Upstash pair degrades an abuse wall to per-instance; it must
    // never leave the scope uncounted, which would be a wall that is simply
    // open. `instrumentation.ts` warns about the degradation at boot.
    delete process.env.UPSTASH_REDIS_REST_URL;
    delete process.env.UPSTASH_REDIS_REST_TOKEN;
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);

    const scope = freshScope();
    const shared = { ...OPTS, scope, shared: true };
    for (let i = 0; i < OPTS.limit; i++) {
      expect(await checkRateLimit("ip:1.2.3.4", shared)).toBeNull();
    }
    expect(await checkRateLimit("ip:1.2.3.4", shared)).not.toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("falls back to the in-process count when Redis errors", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("upstash down")));

    const scope = freshScope();
    const shared = { ...OPTS, scope, shared: true };
    for (let i = 0; i < OPTS.limit; i++) {
      expect(await checkRateLimit("ip:1.2.3.4", shared)).toBeNull();
    }
    expect(await checkRateLimit("ip:1.2.3.4", shared)).not.toBeNull();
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
