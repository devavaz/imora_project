import { afterEach, describe, expect, it, vi } from "vitest";

const after = vi.hoisted(() => vi.fn());
vi.mock("next/server", () => ({ after }));

import { runAfterResponse } from "./after-response";

afterEach(() => {
  vi.restoreAllMocks();
  after.mockReset();
});

describe("runAfterResponse", () => {
  it("registers the work with after() so it outlives the response", async () => {
    const work = vi.fn().mockResolvedValue("done");
    // The runtime holds the instance open and invokes the callback itself.
    after.mockImplementation((fn: () => unknown) => void fn());

    runAfterResponse("thing", work);

    expect(after).toHaveBeenCalledTimes(1);
    // Invoked on a microtask, not synchronously — that deferral is what turns a
    // synchronous throw in `work` into a rejection the helper can catch.
    await vi.waitFor(() => expect(work).toHaveBeenCalledTimes(1));
  });

  it("does not await the work — the response must not wait on it", () => {
    let settle: (v: unknown) => void = () => {};
    const work = vi.fn(() => new Promise((res) => (settle = res)));
    after.mockImplementation((fn: () => unknown) => void fn());

    // Returns synchronously while the work is still pending.
    expect(runAfterResponse("thing", work)).toBeUndefined();
    settle(null);
  });

  it("swallows a rejection so a reward can never fail the payment", async () => {
    const err = new Error("neon down");
    const consoleError = vi.spyOn(console, "error").mockImplementation(() => {});
    let registered: (() => Promise<unknown>) | undefined;
    after.mockImplementation((fn: () => Promise<unknown>) => {
      registered = fn;
    });

    runAfterResponse("invite reward grant", () => Promise.reject(err));

    // The registered callback resolves rather than rejecting: an unhandled
    // rejection here would crash the function after the response was sent.
    await expect(registered!()).resolves.toBeUndefined();
    expect(consoleError).toHaveBeenCalledWith("invite reward grant failed:", err);
  });

  it("swallows a synchronous throw from the work function", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    let registered: (() => Promise<unknown>) | undefined;
    after.mockImplementation((fn: () => Promise<unknown>) => {
      registered = fn;
    });

    runAfterResponse("thing", () => {
      throw new Error("sync boom");
    });

    await expect(registered!()).resolves.toBeUndefined();
  });

  it("still runs the work when after() throws outside a request scope", async () => {
    // A unit test or a tsx script: there is no response to outlive, so the
    // work falls back to the unanchored form it always had.
    after.mockImplementation(() => {
      throw new Error("after() was called outside a request scope");
    });
    const work = vi.fn().mockResolvedValue(null);

    runAfterResponse("thing", work);

    await vi.waitFor(() => expect(work).toHaveBeenCalledTimes(1));
  });

  it("swallows a rejection on the fallback path too", async () => {
    const consoleError = vi.spyOn(console, "error").mockImplementation(() => {});
    after.mockImplementation(() => {
      throw new Error("outside a request scope");
    });

    runAfterResponse("thing", () => Promise.reject(new Error("nope")));

    await vi.waitFor(() => expect(consoleError).toHaveBeenCalled());
  });
});
