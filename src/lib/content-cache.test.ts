import { beforeEach, describe, expect, it, vi } from "vitest";

// The prod path wraps the loader in Next's Data Cache; outside a Next runtime
// that is just a pass-through here, so the test exercises this module's own
// two behaviours: the in-process TTL and single-flight misses.
vi.mock("next/cache", () => ({
  unstable_cache: (fn: () => Promise<unknown>) => fn,
  revalidateTag: () => {},
}));

import { cached, invalidateContentCache } from "./content-cache";

describe("cached", () => {
  beforeEach(() => invalidateContentCache());

  it("runs the loader once for a burst of concurrent misses", async () => {
    let calls = 0;
    let release!: (v: number) => void;
    const gate = new Promise<number>((r) => (release = r));
    const load = () => {
      calls += 1;
      return gate;
    };

    const burst = Promise.all([
      cached("burst", load),
      cached("burst", load),
      cached("burst", load),
    ]);
    release(42);
    expect(await burst).toEqual([42, 42, 42]);
    expect(calls).toBe(1);

    // Settled value now comes off the in-process store.
    expect(await cached("burst", load)).toBe(42);
    expect(calls).toBe(1);
  });

  it("a failed load does not poison the key", async () => {
    let calls = 0;
    const failing = () => {
      calls += 1;
      return Promise.reject(new Error("neon down"));
    };
    await expect(cached("flaky", failing)).rejects.toThrow("neon down");
    expect(await cached("flaky", async () => "ok")).toBe("ok");
    expect(calls).toBe(1);
  });

  it("an invalidate, with or without a key, drops every entry", async () => {
    // `/api/admin/invalidate-content` passes keys it knows about; drill bodies
    // (`drills:item:*`) and the drill id index must go with them regardless.
    let calls = 0;
    const load = async () => ++calls;
    await cached("drills:item:rd-a", load);
    invalidateContentCache("cambridge:catalog");
    expect(await cached("drills:item:rd-a", load)).toBe(2);
  });

  it("keys are independent", async () => {
    const a = cached("a", async () => "A");
    const b = cached("b", async () => "B");
    expect(await Promise.all([a, b])).toEqual(["A", "B"]);
  });
});
