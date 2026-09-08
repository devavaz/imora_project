import { beforeEach, describe, expect, it, vi } from "vitest";

const clients = vi.hoisted(() => ({
  http: vi.fn(),
  transaction: vi.fn(),
  begin: vi.fn(),
  commit: vi.fn(),
  rollback: vi.fn(),
}));

vi.mock("./client", () => ({
  httpClient: () => ({ query: clients.http }),
  withTransaction: async (fn: (client: { query: typeof clients.transaction }) => Promise<unknown>) => {
    clients.begin();
    try {
      const result = await fn({ query: clients.transaction });
      clients.commit();
      return result;
    } catch (error) {
      clients.rollback();
      throw error;
    }
  },
}));

import { db } from "./store";
import { FieldValue } from "./field-value";

beforeEach(() => {
  vi.resetAllMocks();
  clients.http.mockResolvedValue([]);
  clients.transaction.mockResolvedValue([]);
});

const ref = () => db.collection("profiles").doc("u1");
const written = () => JSON.parse(clients.transaction.mock.calls.at(-1)![1][2]);

describe("locked document patches", () => {
  it.each([
    ["array union", { bookmarks: FieldValue.arrayUnion("new") }, { bookmarks: ["old", "new"] }],
    ["deletion", { obsolete: FieldValue.delete() }, { bookmarks: ["old"] }],
    ["nested field", { "settings.theme": "dark" }, { bookmarks: ["old"], obsolete: true, settings: { language: "uz", theme: "dark" } }],
  ])("%s retains unrelated data returned by the locked row", async (_name, patch, expected) => {
    clients.transaction.mockResolvedValueOnce([{ data: {
      xp: 125, bookmarks: ["old"], obsolete: true, settings: { language: "uz" },
    } }]);
    await ref().set(patch, { merge: true });
    expect(clients.http).not.toHaveBeenCalled();
    expect(clients.begin).toHaveBeenCalledTimes(1);
    expect(clients.transaction.mock.calls[0][0]).toContain("DO UPDATE SET data = documents.data RETURNING data");
    expect(written()).toMatchObject({ xp: 125, ...expected });
    if (_name === "deletion") expect(written()).not.toHaveProperty("obsolete");
    expect(clients.commit).toHaveBeenCalledOnce();
  });

  it("update locks before patching and rejects missing documents without inserting", async () => {
    await expect(ref().update({ bookmarks: FieldValue.arrayUnion("new") }))
      .rejects.toThrow("No document to update: profiles/u1");
    expect(clients.transaction).toHaveBeenCalledTimes(1);
    expect(clients.transaction.mock.calls[0][0]).toContain("FOR UPDATE");
    expect(clients.rollback).toHaveBeenCalledOnce();
    expect(clients.commit).not.toHaveBeenCalled();
  });

  it("rolls back the lock/create operation if the final write fails", async () => {
    clients.transaction.mockResolvedValueOnce([{ data: {} }]).mockRejectedValueOnce(new Error("write failed"));
    await expect(ref().set({ "settings.theme": "dark" }, { merge: true })).rejects.toThrow("write failed");
    expect(clients.rollback).toHaveBeenCalledOnce();
    expect(clients.commit).not.toHaveBeenCalled();
  });

  it("patches within the batch transaction without opening a second one", async () => {
    clients.transaction.mockResolvedValueOnce([{ data: { xp: 5 } }]);
    await db.batch().set(ref(), { bookmarks: FieldValue.arrayUnion("new") }, { merge: true }).commit();
    expect(clients.begin).toHaveBeenCalledTimes(1);
    expect(written()).toEqual({ xp: 5, bookmarks: ["new"] });
  });

  it("transaction merge uses the locked latest row even after an earlier missing read", async () => {
    clients.transaction.mockResolvedValueOnce([]).mockResolvedValueOnce([{ data: { xp: 50, bookmarks: ["concurrent"] } }]);
    await db.runTransaction(async (tx) => {
      expect((await tx.get(ref())).exists).toBe(false);
      tx.set(ref(), { bookmarks: FieldValue.arrayUnion("new") }, { merge: true });
    });
    expect(clients.begin).toHaveBeenCalledTimes(1);
    expect(written()).toEqual({ xp: 50, bookmarks: ["concurrent", "new"] });
  });

  it("transaction simple merge uses SQL instead of overwriting a cached missing row", async () => {
    clients.transaction.mockResolvedValueOnce([]);
    await db.runTransaction(async (tx) => {
      await tx.get(ref());
      tx.set(ref(), { xp: FieldValue.increment(5) }, { merge: true });
    });
    const sql = clients.transaction.mock.calls[1][0];
    expect(sql).toContain("jsonb_set(documents.data");
    expect(sql).not.toContain("data = EXCLUDED.data");
  });

  it("retains the single-statement fast path for standalone plain merges", async () => {
    await ref().set({ xp: FieldValue.increment(5) }, { merge: true });
    expect(clients.http).toHaveBeenCalledOnce();
    expect(clients.begin).not.toHaveBeenCalled();
  });
});
