// @vitest-environment jsdom
/**
 * The polling half of `usePlanSync` — the part the pure-function tests in
 * `plan-sync.test.ts` cannot reach, because it lives in effects: a visible
 * tab asks `/api/planner/version` on its own every `POLL_MS`, a hidden tab
 * asks nothing, and unmounting stops the clock. Runs under jsdom (this file
 * only — the docblock above) so the hook has a `document` and a `window`.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

const fetchWithSessionRetry = vi.fn();
vi.mock("@/lib/session-client", () => ({
  fetchWithSessionRetry: (...args: unknown[]) => fetchWithSessionRetry(...args),
}));

import { IDLE_MS, POLL_MS, usePlanSync } from "./plan-sync";

(globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true;

const UID = "u1";

function versionAnswer(updatedAt: string) {
  fetchWithSessionRetry.mockResolvedValue({ ok: true, json: async () => ({ updatedAt }) });
}

/** Mount the hook alone, inside the provider it needs. */
function Probe(props: { uid: string | null; updatedAt: string | null; enabled: boolean }) {
  usePlanSync(props);
  return null;
}

function mount(qc: QueryClient): Root {
  const root = createRoot(document.createElement("div"));
  act(() => {
    root.render(
      createElement(
        QueryClientProvider,
        { client: qc },
        createElement(Probe, { uid: UID, updatedAt: "v1", enabled: true }),
      ),
    );
  });
  return root;
}

function setVisibility(state: "visible" | "hidden") {
  Object.defineProperty(document, "visibilityState", { configurable: true, get: () => state });
}

/** One poll tick: advance the clock and let the check's promise settle. */
async function tick(ms = POLL_MS) {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(ms);
  });
}

let root: Root | undefined;

beforeEach(() => {
  vi.useFakeTimers();
  fetchWithSessionRetry.mockReset();
  setVisibility("visible");
});

afterEach(() => {
  if (root) act(() => root?.unmount());
  root = undefined;
  vi.useRealTimers();
});

describe("usePlanSync polling", () => {
  it("a visible tab asks the version route on its own, once per interval", async () => {
    versionAnswer("v1");
    root = mount(new QueryClient());
    expect(fetchWithSessionRetry).not.toHaveBeenCalled();
    await tick();
    expect(fetchWithSessionRetry).toHaveBeenCalledTimes(1);
    expect(fetchWithSessionRetry).toHaveBeenCalledWith("/api/planner/version", {
      cache: "no-store",
      headers: { "If-None-Match": "v1" },
    });
    await tick();
    expect(fetchWithSessionRetry).toHaveBeenCalledTimes(2);
  });

  it("a hidden tab asks nothing, and resumes when it becomes visible", async () => {
    versionAnswer("v1");
    root = mount(new QueryClient());
    setVisibility("hidden");
    await tick(POLL_MS * 3);
    expect(fetchWithSessionRetry).not.toHaveBeenCalled();
    setVisibility("visible");
    await tick();
    expect(fetchWithSessionRetry).toHaveBeenCalledTimes(1);
  });

  it("refetches the plan when the stamp moved, then holds the new baseline", async () => {
    versionAnswer("v2");
    const qc = new QueryClient();
    const invalidate = vi.spyOn(qc, "invalidateQueries");
    root = mount(qc);
    await tick();
    // v1 → v2: both plan caches invalidated.
    expect(invalidate).toHaveBeenCalledTimes(2);
    await tick();
    // Still v2: the poll re-baselined and does not refetch its own answer.
    expect(invalidate).toHaveBeenCalledTimes(2);
    expect(fetchWithSessionRetry).toHaveBeenCalledTimes(2);
  });

  it("a visible tab nobody touches stops asking, and input resumes it", async () => {
    versionAnswer("v1");
    root = mount(new QueryClient());
    await tick(IDLE_MS + POLL_MS * 3);
    const whileIdle = fetchWithSessionRetry.mock.calls.length;
    expect(whileIdle).toBeLessThanOrEqual(Math.ceil(IDLE_MS / POLL_MS));
    await tick(POLL_MS * 10);
    expect(fetchWithSessionRetry).toHaveBeenCalledTimes(whileIdle);
    act(() => {
      window.dispatchEvent(new Event("pointerdown"));
    });
    await tick();
    expect(fetchWithSessionRetry).toHaveBeenCalledTimes(whileIdle + 1);
  });

  it("unmounting stops the clock", async () => {
    versionAnswer("v1");
    root = mount(new QueryClient());
    await tick();
    expect(fetchWithSessionRetry).toHaveBeenCalledTimes(1);
    act(() => root?.unmount());
    root = undefined;
    await tick(POLL_MS * 3);
    expect(fetchWithSessionRetry).toHaveBeenCalledTimes(1);
  });
});
