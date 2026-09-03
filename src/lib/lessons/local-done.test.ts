import { afterEach, describe, expect, it, vi } from "vitest";

import { createDoneStore } from "./local-done";

/**
 * `local-done` is a browser store, and the config runs on the node
 * environment, so `localStorage` and `window` are stood up per test. The
 * failure this file is mostly about only appears when `setItem` throws once
 * and then starts working again, which a real browser will not do on demand.
 */
function installStorage(opts: { failWrites?: boolean } = {}) {
  const data = new Map<string, string>();
  let failing = opts.failWrites ?? false;

  const storage = {
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => {
      if (failing) throw new DOMException("QuotaExceededError");
      data.set(k, v);
    },
    removeItem: (k: string) => void data.delete(k),
  };

  vi.stubGlobal("localStorage", storage);
  vi.stubGlobal("window", {
    addEventListener: () => {},
    removeEventListener: () => {},
  });

  return {
    raw: (k: string) => data.get(k) ?? null,
    setFailing: (v: boolean) => {
      failing = v;
    },
  };
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("createDoneStore", () => {
  it("reads back what it wrote", () => {
    installStorage();
    const store = createDoneStore("done:test");

    expect(store.getSnapshot()).toEqual([]);
    store.markDone("a");
    expect(store.getSnapshot()).toEqual(["a"]);
    store.markDone("a");
    expect(store.getSnapshot()).toEqual(["a"]);
  });

  it("returns a stable reference while nothing changes", () => {
    installStorage();
    const store = createDoneStore("done:test");
    store.markDone("a");

    // useSyncExternalStore re-renders forever if this identity churns.
    expect(store.getSnapshot()).toBe(store.getSnapshot());
  });

  it("keeps serving progress from memory while storage is refusing writes", () => {
    installStorage({ failWrites: true });
    const store = createDoneStore("done:test");

    store.markDone("a");
    expect(store.getSnapshot()).toEqual(["a"]);
  });

  it("stops shadowing storage once a write succeeds again", () => {
    const fs = installStorage({ failWrites: true });
    const store = createDoneStore("done:test");

    store.markDone("a");
    fs.setFailing(false);
    store.markDone("b");

    // The regression: `memory` was set by the failed write and never cleared,
    // so `getSnapshot` short-circuited on the stale array and "b" was
    // invisible to the rail — the lesson read as unfinished and the road
    // stayed locked — even though it had just been persisted successfully.
    expect(store.getSnapshot()).toEqual(["a", "b"]);
    expect(fs.raw("done:test")).toBe(JSON.stringify({ done: ["a", "b"] }));
  });

  it("renders the same on the server as an unvisited client", () => {
    installStorage();
    const store = createDoneStore("done:test");
    expect(store.getServerSnapshot()).toEqual([]);
  });
});
