import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

/**
 * The reminder link, end to end through the webhook: `/start link_<token>`
 * asks, and only the Confirm button binds. The store is an in-memory stand-in
 * for the document table and Telegram is a recorded `fetch`; nothing leaves
 * the process.
 */

type Doc = Record<string, unknown>;
const store = new Map<string, Doc>();
// Transactions run one at a time, as the row lock makes them.
let chain: Promise<unknown> = Promise.resolve();

function docRef(name: string, id: string) {
  const key = `${name}/${id}`;
  return {
    key,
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
}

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
      doc: (id: string) => docRef(name, id),
    }),
    runTransaction<T>(fn: (tx: unknown) => Promise<T>): Promise<T> {
      const run = chain.then(async () => {
        const writes: [string, Doc][] = [];
        const out = await fn({
          get: (r: { get: () => Promise<unknown> }) => r.get(),
          update: (r: { key: string }, data: Doc) => writes.push([r.key, data]),
        });
        for (const [key, data] of writes) store.set(key, { ...(store.get(key) ?? {}), ...data });
        return out;
      });
      chain = run.catch(() => {});
      return run;
    },
  },
}));

const accounts = new Map<string, { displayName?: string; email?: string }>();
vi.mock("@/lib/firebase/admin", () => ({
  adminAuth: {
    async getUser(uid: string) {
      const a = accounts.get(uid);
      if (!a) throw Object.assign(new Error("no user"), { code: "auth/user-not-found" });
      return { uid, ...a };
    },
    // Unlink revokes the uid's sessions (best effort) — a no-op here.
    async revokeRefreshTokens() {},
  },
}));
vi.mock("@/lib/telegram/daily", () => ({
  DEFAULT_HOUR: 8,
  DEFAULT_TZ: "Asia/Tashkent",
  sendTodaysPlan: vi.fn(),
}));
vi.mock("@/lib/telegram/admission", () => ({ sendAdmissionPlan: vi.fn() }));
vi.mock("@/lib/telegram/admin-pro", () => ({
  handleAdminProCommand: vi.fn(),
  isAdminProCommand: () => false,
  isTelegramAdmin: () => false,
}));

import { POST } from "./route";
import {
  approvePendingLink,
  findConfirmedUidByChat,
  findUidByChat,
} from "@/lib/telegram/link";
import { maskEmail } from "@/lib/telegram/link-token";

const SECRET = "webhook-secret";
const TOKEN = "0123456789abcdef0123456789abcdef";
const VICTIM = 7001;
const OTHER = 7002;

type Sent = { method: string; body: Record<string, unknown> };
let sent: Sent[] = [];

function update(body: unknown, secret = SECRET) {
  return POST(
    new Request("https://imora.test/api/bot/telegram", {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-telegram-bot-api-secret-token": secret },
      body: JSON.stringify(body),
    }),
  );
}

const start = (from: number, token = TOKEN, chat = from) =>
  update({
    message: {
      message_id: 10,
      text: `/start link_${token}`,
      from: { id: from, first_name: "T", username: `user${from}` },
      chat: { id: chat, type: chat === from ? "private" : "group" },
    },
  });

const press = (from: number, verdict: "ok" | "no", token = TOKEN, chat = from) =>
  update({
    callback_query: {
      id: "cb-1",
      data: `link_${verdict}:${token}`,
      from: { id: from, first_name: "T", username: `user${from}` },
      message: { message_id: 11, chat: { id: chat } },
    },
  });

function mintLink(uid = "google-uid", over: Doc = {}) {
  store.set(`telegramLinks/${TOKEN}`, {
    uid,
    timezone: "Asia/Samarkand",
    expiresAt: Date.now() + 15 * 60_000,
    consumed: false,
    ...over,
  });
}

const lastText = () => String(sent.filter((s) => s.method !== "answerCallbackQuery").at(-1)?.body.text);

beforeEach(() => {
  store.clear();
  accounts.clear();
  accounts.set("google-uid", { displayName: "Aziz Karimov", email: "aziz.karimov@gmail.com" });
  sent = [];
  chain = Promise.resolve();
  vi.stubEnv("TELEGRAM_WEBHOOK_SEC", SECRET);
  vi.stubEnv("TELEGRAM_BOT_TOKEN", "1:bot");
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string, init: RequestInit) => {
      sent.push({ method: String(url).split("/").pop()!, body: JSON.parse(String(init.body)) });
      return new Response("{}", { status: 200 });
    }),
  );
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("reminder link: /start link_<token>", () => {
  it("asks, naming the account with a masked email, and binds nothing", async () => {
    mintLink();
    await start(VICTIM);

    expect(sent).toHaveLength(1);
    const { method, body } = sent[0];
    expect(method).toBe("sendMessage");
    expect(body.chat_id).toBe(VICTIM);
    expect(body.text).toContain("Hisob: Aziz Karimov · a•••@gmail.com");
    expect(body.text).toContain("Account: Aziz Karimov · a•••@gmail.com");
    expect(body.text).not.toContain("aziz.karimov");
    expect(body.text).toContain("opens that account");
    // Plain text: the name is user content and must not be parsed as Markdown.
    expect(body).not.toHaveProperty("parse_mode");
    const keyboard = (body.reply_markup as { inline_keyboard: { callback_data: string }[][] }).inline_keyboard;
    expect(keyboard.flat().map((b) => b.callback_data)).toEqual([`link_ok:${TOKEN}`, `link_no:${TOKEN}`]);
    // Telegram's limit on callback_data.
    for (const b of keyboard.flat()) expect(Buffer.byteLength(b.callback_data)).toBeLessThanOrEqual(64);

    expect(store.has(`telegramChats/${VICTIM}`)).toBe(false);
    expect(store.has("profiles/google-uid")).toBe(false);
    expect(store.get(`telegramLinks/${TOKEN}`)).toMatchObject({ consumed: false, askedBy: String(VICTIM) });
  });

  it("falls back to generic wording when the account has no name or email", async () => {
    accounts.set("google-uid", {});
    mintLink();
    await start(VICTIM);
    expect(lastText()).toContain("Account: an Imora account created on the website");
    accounts.delete("google-uid");
    await start(VICTIM);
    expect(lastText()).toContain("Hisob: saytda ochilgan Imora hisobi");
  });

  it("warns when confirming would replace a link to a different account", async () => {
    store.set(`telegramChats/${VICTIM}`, { uid: "own-account", confirmedAt: "2026-10-01T00:00:00.000Z" });
    store.set("profiles/own-account", { telegramChatId: String(VICTIM) });
    mintLink();
    await start(VICTIM);
    expect(lastText()).toContain("confirming replaces that");
  });

  it("refuses an expired, spent, unknown or malformed link without offering a button", async () => {
    const cases: (() => Promise<Response>)[] = [
      () => (mintLink("google-uid", { expiresAt: Date.now() - 1 }), start(VICTIM)),
      () => (mintLink("google-uid", { consumed: true }), start(VICTIM)),
      () => (store.clear(), start(VICTIM)),
      () => (mintLink(), start(VICTIM, "not-a-token")),
      // In a group the chat is not the sender's own.
      () => (mintLink(), start(VICTIM, TOKEN, -100123)),
    ];
    for (const run of cases) {
      store.clear();
      sent = [];
      await run();
      expect(sent).toHaveLength(1);
      expect(sent[0].body.text).toContain("expired or was already used");
      expect(sent[0].body).not.toHaveProperty("reply_markup");
      expect(store.has(`telegramChats/${VICTIM}`)).toBe(false);
    }
  });

  it("belongs to the first Telegram user who opens it", async () => {
    mintLink();
    await start(VICTIM);
    sent = [];
    await start(OTHER);
    expect(sent[0].body.text).toContain("expired or was already used");
    expect(sent[0].body).not.toHaveProperty("reply_markup");
    // The first user can still open it again and finish.
    await start(VICTIM);
    expect(lastText()).toContain("Account: Aziz Karimov");
  });
});

describe("reminder link: the buttons", () => {
  it("binds on Confirm as pending, and only the owner's web Approve makes it sign-in grade", async () => {
    mintLink();
    await start(VICTIM);
    sent = [];
    await press(VICTIM, "ok");

    // The bot press proves who owns the Telegram, not who owns the account:
    // the row is pending, reminders flow, the Mini App lookup stays null.
    const row = store.get(`telegramChats/${VICTIM}`);
    expect(row).toMatchObject({
      uid: "google-uid",
      pendingAt: expect.any(String),
      pendingUsername: `user${VICTIM}`,
    });
    expect(row).not.toHaveProperty("confirmedAt");
    expect(store.get("profiles/google-uid")).toMatchObject({
      telegramChatId: String(VICTIM),
      telegramUsername: `user${VICTIM}`,
      telegramTimezone: "Asia/Samarkand",
      telegramRemindersEnabled: true,
    });
    expect(store.get(`telegramLinks/${TOKEN}`)).toMatchObject({ consumed: true });
    expect(await findUidByChat(VICTIM)).toBe("google-uid");
    expect(await findConfirmedUidByChat(VICTIM)).toBeNull();

    // The owner, signed in on the web, approves — the second half.
    expect(await approvePendingLink("google-uid")).toBe(true);
    expect(await findConfirmedUidByChat(VICTIM)).toBe("google-uid");
    // Idempotence: nothing left to approve.
    expect(await approvePendingLink("google-uid")).toBe(false);

    expect(sent.map((s) => s.method)).toEqual(["editMessageText", "answerCallbackQuery"]);
    expect(sent[0].body).toMatchObject({ chat_id: VICTIM, message_id: 11, reply_markup: { inline_keyboard: [] } });
    expect(sent[0].body.text).toContain("Linked!");
  });

  it("binds nothing on No, and the link cannot be tried again", async () => {
    mintLink();
    await start(VICTIM);
    await press(VICTIM, "no");
    expect(lastText()).toContain("nothing was connected");
    expect(store.has(`telegramChats/${VICTIM}`)).toBe(false);
    expect(store.get(`telegramLinks/${TOKEN}`)).toMatchObject({ consumed: true, declined: true });

    await press(VICTIM, "ok");
    expect(lastText()).toContain("expired or was already used");
    await start(VICTIM);
    expect(lastText()).toContain("expired or was already used");
    expect(store.has(`telegramChats/${VICTIM}`)).toBe(false);
  });

  it("binds once when Confirm is pressed twice or the callback is replayed", async () => {
    mintLink();
    await start(VICTIM);
    await press(VICTIM, "ok");
    const first = { ...store.get(`telegramChats/${VICTIM}`) };

    // Someone unlinks, then the old callback is delivered again.
    store.delete(`telegramChats/${VICTIM}`);
    await press(VICTIM, "ok");
    expect(lastText()).toContain("expired or was already used");
    expect(store.has(`telegramChats/${VICTIM}`)).toBe(false);
    expect(first.uid).toBe("google-uid");
  });

  it("binds once when two Confirm presses race", async () => {
    mintLink();
    await start(VICTIM);
    sent = [];
    await Promise.all([press(VICTIM, "ok"), press(VICTIM, "ok")]);
    const texts = sent.filter((s) => s.method === "editMessageText").map((s) => String(s.body.text));
    expect(texts.filter((t) => t.includes("Linked!"))).toHaveLength(1);
    expect(texts.filter((t) => t.includes("expired or was already used"))).toHaveLength(1);
  });

  it("refuses Confirm after the link has expired", async () => {
    mintLink();
    await start(VICTIM);
    store.set(`telegramLinks/${TOKEN}`, { ...store.get(`telegramLinks/${TOKEN}`), expiresAt: Date.now() - 1 });
    await press(VICTIM, "ok");
    expect(lastText()).toContain("expired or was already used");
    expect(store.has(`telegramChats/${VICTIM}`)).toBe(false);
  });

  it("refuses a press from anyone but the user the prompt was shown to, and leaves the link usable", async () => {
    mintLink();
    await start(VICTIM);

    // Another user forging the callback data in their own chat.
    await press(OTHER, "ok");
    expect(lastText()).toContain("expired or was already used");
    await press(OTHER, "no");
    // The right user, but the button sits in a chat that is not their own.
    await press(VICTIM, "ok", TOKEN, -100123);
    expect(store.has(`telegramChats/${OTHER}`)).toBe(false);
    expect(store.has(`telegramChats/${VICTIM}`)).toBe(false);
    expect(store.has("telegramChats/-100123")).toBe(false);
    expect(store.get(`telegramLinks/${TOKEN}`)).toMatchObject({ consumed: false });

    await press(VICTIM, "ok");
    expect(await approvePendingLink("google-uid")).toBe(true);
    expect(await findConfirmedUidByChat(VICTIM)).toBe("google-uid");
  });

  it("refuses Confirm on a link nobody opened with /start", async () => {
    mintLink();
    await press(VICTIM, "ok");
    expect(store.has(`telegramChats/${VICTIM}`)).toBe(false);
    expect(store.get(`telegramLinks/${TOKEN}`)).toMatchObject({ consumed: false });
  });

  it("rejects a Confirm that does not carry the webhook secret", async () => {
    mintLink();
    await start(VICTIM);
    const forged = await update(
      {
        callback_query: {
          id: "x",
          data: `link_ok:${TOKEN}`,
          from: { id: VICTIM, first_name: "T" },
          message: { message_id: 11, chat: { id: VICTIM } },
        },
      },
      "wrong-secret",
    );
    expect(forged.status).toBe(403);
    expect(store.has(`telegramChats/${VICTIM}`)).toBe(false);
    expect(store.get(`telegramLinks/${TOKEN}`)).toMatchObject({ consumed: false });
  });

  it("leaves an old unconfirmed binding working for /today but not for sign-in", async () => {
    store.set(`telegramChats/${VICTIM}`, { uid: "google-uid", updatedAt: "2026-01-01T00:00:00.000Z" });
    store.set("profiles/google-uid", { telegramChatId: String(VICTIM) });
    expect(await findUidByChat(VICTIM)).toBe("google-uid");
    expect(await findConfirmedUidByChat(VICTIM)).toBeNull();
  });
});

describe("/unlink", () => {
  const unlink = (from: number, chat = from) =>
    update({
      message: {
        message_id: 20,
        text: "/unlink",
        from: { id: from, first_name: "T" },
        chat: { id: chat, type: chat === from ? "private" : "group" },
      },
    });

  it("undoes a confirmed link from inside Telegram, without being signed in to the account", async () => {
    // The victim case: this Telegram confirmed a link to somebody else's
    // account, and that account's owner — the attacker — approved it on the
    // web (they can: it is their own account the victim's Telegram now opens).
    mintLink("attacker-uid");
    accounts.set("attacker-uid", { displayName: "Imora Support" });
    await start(VICTIM);
    await press(VICTIM, "ok");
    expect(await approvePendingLink("attacker-uid")).toBe(true);
    expect(await findConfirmedUidByChat(VICTIM)).toBe("attacker-uid");

    sent = [];
    await unlink(VICTIM);
    expect(sent).toHaveLength(1);
    expect(sent[0].body.chat_id).toBe(VICTIM);
    expect(sent[0].body.text).toContain("Unlinked. Daily reminders stop");
    expect(sent[0].body.text).toContain("will open your Telegram account");
    expect(sent[0].body.text).toContain("Uzildi.");

    // The Mini App's lookup now finds nothing, so it signs in as telegram:<id>.
    expect(await findConfirmedUidByChat(VICTIM)).toBeNull();
    expect(store.has(`telegramChats/${VICTIM}`)).toBe(false);
    expect(store.get("profiles/attacker-uid")).toMatchObject({
      telegramChatId: null,
      telegramRemindersEnabled: false,
    });
  });

  it("says so when nothing was linked, and again on a repeat", async () => {
    await unlink(VICTIM);
    expect(lastText()).toContain("isn't linked to any Imora account");
    expect(lastText()).toContain("hech qaysi Imora hisobiga ulanmagan");

    mintLink();
    await start(VICTIM);
    await press(VICTIM, "ok");
    await unlink(VICTIM);
    expect(lastText()).toContain("Unlinked.");
    await unlink(VICTIM);
    expect(lastText()).toContain("isn't linked to any Imora account");
  });

  it("is ignored in a group chat", async () => {
    mintLink();
    await start(VICTIM);
    await press(VICTIM, "ok");
    await approvePendingLink("google-uid");
    store.set("telegramChats/-100123", { uid: "group-thing" });
    sent = [];
    await unlink(VICTIM, -100123);
    expect(sent).toHaveLength(0);
    expect(store.has("telegramChats/-100123")).toBe(true);
    expect(await findConfirmedUidByChat(VICTIM)).toBe("google-uid");
  });

  it("does not disturb an account that has since linked a different chat", async () => {
    mintLink();
    await start(VICTIM);
    await press(VICTIM, "ok");
    store.set("profiles/google-uid", { ...store.get("profiles/google-uid"), telegramChatId: String(OTHER) });
    await unlink(VICTIM);
    expect(lastText()).toContain("Unlinked.");
    expect(store.has(`telegramChats/${VICTIM}`)).toBe(false);
    expect(store.get("profiles/google-uid")).toMatchObject({
      telegramChatId: String(OTHER),
      telegramRemindersEnabled: true,
    });
  });

  it("is not mistaken for another command", async () => {
    mintLink();
    await start(VICTIM);
    await press(VICTIM, "ok");
    await approvePendingLink("google-uid");
    sent = [];
    await update({ message: { message_id: 21, text: "/unlinked", from: { id: VICTIM, first_name: "T" }, chat: { id: VICTIM } } });
    expect(await findConfirmedUidByChat(VICTIM)).toBe("google-uid");
  });
});

describe("maskEmail", () => {
  it("keeps the first character and the domain", () => {
    expect(maskEmail("aziz.karimov@gmail.com")).toBe("a•••@gmail.com");
    expect(maskEmail("x@imora.uz")).toBe("x•••@imora.uz");
    expect(maskEmail("no-at-sign")).toBeNull();
    expect(maskEmail("@gmail.com")).toBeNull();
    expect(maskEmail("a@")).toBeNull();
  });
});
