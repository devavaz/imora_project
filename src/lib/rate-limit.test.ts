import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { callerKey, checkRateLimit } from "./rate-limit";

const OPTS = { limit: 3, windowMs: 60_000 };

// Each test gets its own scope so state in the module-level bucket map
// can't leak between tests.
let scopeCounter = 0;
function freshScope() {
  scopeCounter += 1;
  return `test-scope-${scopeCounter}`;
}

describe("checkRateLimit", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("allows requests under the limit", () => {
    const scope = freshScope();
    expect(checkRateLimit("u:1", { ...OPTS, scope })).toBeNull();
    expect(checkRateLimit("u:1", { ...OPTS, scope })).toBeNull();
    expect(checkRateLimit("u:1", { ...OPTS, scope })).toBeNull();
  });

  it("returns a 429 with Retry-After once the limit is hit", async () => {
    const scope = freshScope();
    for (let i = 0; i < OPTS.limit; i++) checkRateLimit("u:1", { ...OPTS, scope });

    const res = checkRateLimit("u:1", { ...OPTS, scope });
    expect(res).not.toBeNull();
    expect(res!.status).toBe(429);
    expect(Number(res!.headers.get("Retry-After"))).toBeGreaterThan(0);
    const body = await res!.json();
    expect(body.error).toBe("Too many requests");
  });

  it("tracks different callers independently", () => {
    const scope = freshScope();
    for (let i = 0; i < OPTS.limit; i++) checkRateLimit("u:1", { ...OPTS, scope });
    expect(checkRateLimit("u:1", { ...OPTS, scope })).not.toBeNull();
    expect(checkRateLimit("u:2", { ...OPTS, scope })).toBeNull();
  });

  it("frees the budget after the window slides past", () => {
    const scope = freshScope();
    for (let i = 0; i < OPTS.limit; i++) checkRateLimit("u:1", { ...OPTS, scope });
    expect(checkRateLimit("u:1", { ...OPTS, scope })).not.toBeNull();

    vi.advanceTimersByTime(OPTS.windowMs + 1);
    expect(checkRateLimit("u:1", { ...OPTS, scope })).toBeNull();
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
