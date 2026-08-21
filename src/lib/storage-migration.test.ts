import { describe, expect, it } from "vitest";
import { migrateStorageKeys } from "./storage-migration";

/** Minimal in-memory stand-in for the parts of `Storage` the migration uses. */
function fakeStore(seed: Record<string, string> = {}) {
  const map = new Map(Object.entries(seed));
  return {
    get length() {
      return map.size;
    },
    key: (i: number) => [...map.keys()][i] ?? null,
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => void map.set(k, v),
    removeItem: (k: string) => void map.delete(k),
    snapshot: () => Object.fromEntries(map),
  };
}

describe("migrateStorageKeys", () => {
  it("renames both the dot and colon key families", () => {
    const store = fakeStore({
      "get9.sound": "on",
      "get9.admission.notes.v1": '{"lesson-1":"my notes"}',
      "get9:vocab_progress_v1": '{"apex":3}',
      "get9:saved-universities": '["mit"]',
    });

    expect(migrateStorageKeys(store)).toBe(4);
    expect(store.snapshot()).toEqual({
      "imora.sound": "on",
      "imora.admission.notes.v1": '{"lesson-1":"my notes"}',
      "imora:vocab_progress_v1": '{"apex":3}',
      "imora:saved-universities": '["mit"]',
    });
  });

  it("rewrites only the prefix, leaving suffixed keys intact", () => {
    const store = fakeStore({
      "get9.sessionMint.uid-123": "1700000000",
      "get9:exam-notes:cambridge-19/test-2": "scratch",
      "get9:lastLevel:uid-123": "7",
    });

    migrateStorageKeys(store);

    expect(Object.keys(store.snapshot()).sort()).toEqual([
      "imora.sessionMint.uid-123",
      "imora:exam-notes:cambridge-19/test-2",
      "imora:lastLevel:uid-123",
    ]);
  });

  it("leaves unrelated keys untouched", () => {
    const store = fakeStore({ theme: "dark", "imora.sound": "off" });

    expect(migrateStorageKeys(store)).toBe(0);
    expect(store.snapshot()).toEqual({ theme: "dark", "imora.sound": "off" });
  });

  it("keeps a value already written under the new name and drops the stale one", () => {
    const store = fakeStore({ "get9.sound": "on", "imora.sound": "off" });

    expect(migrateStorageKeys(store)).toBe(0);
    expect(store.snapshot()).toEqual({ "imora.sound": "off" });
  });

  it("is idempotent — a second pass has nothing left to do", () => {
    const store = fakeStore({ "get9.tests-hub": '{"tab":"reading"}' });

    expect(migrateStorageKeys(store)).toBe(1);
    expect(migrateStorageKeys(store)).toBe(0);
    expect(store.snapshot()).toEqual({
      "imora.tests-hub": '{"tab":"reading"}',
    });
  });

  it("does not match a bare or differently-prefixed get9 key", () => {
    const store = fakeStore({ get9: "x", "get9-shell": "y", "xget9.a": "z" });

    expect(migrateStorageKeys(store)).toBe(0);
    expect(store.snapshot()).toEqual({
      get9: "x",
      "get9-shell": "y",
      "xget9.a": "z",
    });
  });
});
