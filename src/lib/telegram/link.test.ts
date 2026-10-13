import { beforeEach, describe, expect, it, vi } from "vitest";

type Doc = Record<string, unknown>;
const store = new Map<string, Doc>();

vi.mock("@/lib/db", () => ({
  db: {
    collection: (name: string) => ({
      where: (field: string, _op: string, value: unknown) => ({
        limit: () => ({
          async get() {
            const docs = [...store.entries()]
              .filter(([k, d]) => k.startsWith(`${name}/`) && d[field] === value)
              .map(([k, d]) => ({ id: k.slice(name.length + 1), data: () => ({ ...d }) }));
            return { empty: docs.length === 0, docs };
          },
        }),
      }),
      doc: (id: string) => {
        const key = `${name}/${id}`;
        return {
          async get() {
            const d = store.get(key);
            return { exists: !!d, data: () => (d ? { ...d } : undefined) };
          },
          async set(data: Doc, opts?: { merge?: boolean }) {
            store.set(key, opts?.merge ? { ...(store.get(key) ?? {}), ...data } : { ...data });
          },
          async delete() {
            store.delete(key);
          },
        };
      },
    }),
  },
}));
vi.mock("./daily", () => ({ DEFAULT_HOUR: 8, DEFAULT_TZ: "Asia/Tashkent" }));

import {
  bindTelegramChat,
  findConfirmedUidByChat,
  findUidByChat,
  unbindTelegramChat,
  unlinkChat,
} from "./link";

beforeEach(() => store.clear());

describe("findConfirmedUidByChat", () => {
  it("returns the account for a binding the Telegram user confirmed", async () => {
    await bindTelegramChat("google-uid", 555, { confirmed: true });
    expect(store.get("telegramChats/555")).toMatchObject({ uid: "google-uid", confirmedAt: expect.any(String) });
    expect(await findConfirmedUidByChat(555)).toBe("google-uid");
    expect(await findConfirmedUidByChat("555")).toBe("google-uid");
  });

  it("does not trust a binding that was never confirmed, though reminders still find it", async () => {
    await bindTelegramChat("google-uid", 555);
    expect(store.get("telegramChats/555")).not.toHaveProperty("confirmedAt");
    expect(await findConfirmedUidByChat(555)).toBeNull();
    expect(await findUidByChat(555)).toBe("google-uid");
  });

  it("does not trust a row from before the flag existed, or one with a junk flag", async () => {
    store.set("profiles/google-uid", { telegramChatId: "555" });
    for (const row of [
      { uid: "google-uid", updatedAt: "2026-01-01T00:00:00.000Z" },
      { uid: "google-uid", confirmedAt: true },
      { uid: "google-uid", confirmedAt: "" },
      { uid: "", confirmedAt: "2026-10-12T00:00:00.000Z" },
      { confirmedAt: "2026-10-12T00:00:00.000Z" },
    ]) {
      store.set("telegramChats/555", row);
      expect(await findConfirmedUidByChat(555), JSON.stringify(row)).toBeNull();
    }
  });

  it("is null for a chat nobody bound — no derived telegram:<id> fallback", async () => {
    store.set("profiles/telegram:777", { displayName: "A" });
    expect(await findUidByChat(777)).toBe("telegram:777");
    expect(await findConfirmedUidByChat(777)).toBeNull();
  });

  it("loses the flag when the chat is bound again without confirming", async () => {
    await bindTelegramChat("google-uid", 555, { confirmed: true });
    await bindTelegramChat("telegram:555", 555);
    expect(store.get("telegramChats/555")).not.toHaveProperty("confirmedAt");
    expect(await findConfirmedUidByChat(555)).toBeNull();
  });

  it("follows the newest confirmed binding when a second account is confirmed", async () => {
    await bindTelegramChat("first", 555, { confirmed: true });
    await bindTelegramChat("second", 555, { confirmed: true });
    expect(await findConfirmedUidByChat(555)).toBe("second");
  });

  it("ends with an unlink", async () => {
    await bindTelegramChat("google-uid", 555, { confirmed: true });
    await unbindTelegramChat("google-uid");
    expect(store.has("telegramChats/555")).toBe(false);
    expect(await findConfirmedUidByChat(555)).toBeNull();
  });

  it("ends with an unlink even if the row's delete was the write that failed", async () => {
    await bindTelegramChat("google-uid", 555, { confirmed: true });
    // What a half-finished unbind leaves: profile cleared, row still there.
    store.set("profiles/google-uid", { ...store.get("profiles/google-uid"), telegramChatId: null });
    expect(store.has("telegramChats/555")).toBe(true);
    expect(await findConfirmedUidByChat(555)).toBeNull();
  });

  it("is null once the account's profile is gone, as after account deletion", async () => {
    await bindTelegramChat("google-uid", 555, { confirmed: true });
    store.delete("profiles/google-uid");
    expect(await findConfirmedUidByChat(555)).toBeNull();
  });
});

describe("unlinkChat", () => {
  const cleared = {
    telegramChatId: null,
    telegramUsername: null,
    telegramRemindersEnabled: false,
    telegramLinkedAt: null,
  };

  it("removes a confirmed link, so sign-in and reminders both let go of the account", async () => {
    await bindTelegramChat("google-uid", 555, { username: "aziz", confirmed: true });
    expect(await unlinkChat(555)).toBe(true);
    expect(store.has("telegramChats/555")).toBe(false);
    expect(store.get("profiles/google-uid")).toMatchObject(cleared);
    expect(await findConfirmedUidByChat(555)).toBeNull();
    expect(await findUidByChat(555)).toBeNull();
  });

  it("is idempotent: a second call finds nothing and changes nothing", async () => {
    await bindTelegramChat("google-uid", 555, { confirmed: true });
    await unlinkChat(555);
    const after = JSON.stringify([...store]);
    expect(await unlinkChat(555)).toBe(false);
    expect(JSON.stringify([...store])).toBe(after);
  });

  it("is false for a chat nothing was ever linked to", async () => {
    expect(await unlinkChat(999)).toBe(false);
    expect(store.size).toBe(0);
  });

  it("leaves alone an account that has since linked a different chat", async () => {
    await bindTelegramChat("google-uid", 555, { confirmed: true });
    // The account moved to another Telegram; chat 555's row was never cleaned up.
    store.set("profiles/google-uid", { ...store.get("profiles/google-uid"), telegramChatId: "888", telegramUsername: "new" });
    expect(await unlinkChat(555)).toBe(true);
    expect(store.has("telegramChats/555")).toBe(false);
    expect(store.get("profiles/google-uid")).toMatchObject({
      telegramChatId: "888",
      telegramUsername: "new",
      telegramRemindersEnabled: true,
    });
  });

  it("handles the old case where only the profile carries the chat id", async () => {
    // A telegram:<id> account with reminders bound, reverse row missing.
    store.set("profiles/telegram:555", { telegramChatId: "555", telegramRemindersEnabled: true, xp: 40 });
    expect(await findUidByChat(555)).toBe("telegram:555");
    expect(await unlinkChat(555)).toBe(true);
    expect(store.get("profiles/telegram:555")).toMatchObject({ ...cleared, xp: 40 });
  });

  it("does not touch a telegram:<id> account that never bound reminders", async () => {
    store.set("profiles/telegram:555", { displayName: "Aziz", xp: 40 });
    expect(await unlinkChat(555)).toBe(false);
    expect(store.get("profiles/telegram:555")).toEqual({ displayName: "Aziz", xp: 40 });
    // The account itself is still found for /today.
    expect(await findUidByChat(555)).toBe("telegram:555");
  });

  it("lets a telegram:<id> account link again afterwards the way it always could", async () => {
    await bindTelegramChat("telegram:555", 555);
    await unlinkChat(555);
    await bindTelegramChat("telegram:555", 555);
    expect(store.get("profiles/telegram:555")).toMatchObject({ telegramChatId: "555", telegramRemindersEnabled: true });
    expect(store.get("telegramChats/555")).toMatchObject({ uid: "telegram:555" });
  });

  it("also stops reminders from an account an earlier link left pointing at this chat", async () => {
    await bindTelegramChat("first", 555, { confirmed: true });
    await bindTelegramChat("second", 555, { confirmed: true });
    await bindTelegramChat("telegram:555", 555);
    expect(await unlinkChat(555)).toBe(true);
    for (const uid of ["first", "second", "telegram:555"]) {
      expect(store.get(`profiles/${uid}`), uid).toMatchObject(cleared);
    }
    expect(store.has("telegramChats/555")).toBe(false);
  });
});
