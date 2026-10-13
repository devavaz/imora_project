import { createHmac } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

/**
 * The route end to end with Firebase and Google stubbed: nothing here reaches
 * the network or creates a user. The signature maths has its own tests in
 * `lib/telegram/init-data.test.ts`; these are about what the route does with
 * the verdict.
 */

const TOKEN = "123456:TEST-bot-token";

const mint = vi.fn(async (_id: Record<string, unknown>) => "custom-token");
const createSessionCookie = vi.fn(async (_idToken: string, _opts: { expiresIn: number }) => "session-cookie-value");
const createCustomToken = vi.fn();

vi.mock("@/lib/telegram/auth-token", () => ({
  mintTelegramCustomToken: (id: Record<string, unknown>) => mint(id),
}));
const getAuthUser = vi.fn();
const confirmedUid = vi.fn(async (_chatId: string | number): Promise<string | null> => null);

vi.mock("@/lib/firebase/admin", () => ({
  adminAuth: {
    createSessionCookie: (t: string, o: { expiresIn: number }) => createSessionCookie(t, o),
    createCustomToken: (...a: unknown[]) => createCustomToken(...a),
    getUser: (uid: string) => getAuthUser(uid),
  },
}));
// The lookup's own rules (flagged row, matching profile) are tested in
// `lib/telegram/link.test.ts`; here it is only "a confirmed uid, or none".
vi.mock("@/lib/telegram/link", () => ({
  findConfirmedUidByChat: (chatId: string | number) => confirmedUid(chatId),
}));

import { POST } from "./route";

function sign(fields: Record<string, string>, token = TOKEN): string {
  const check = Object.keys(fields)
    .sort()
    .map((k) => `${k}=${fields[k]}`)
    .join("\n");
  const secret = createHmac("sha256", "WebAppData").update(token).digest();
  const hash = createHmac("sha256", secret).update(check).digest("hex");
  return new URLSearchParams({ ...fields, hash }).toString();
}

let caller = 0;
function post(body: unknown, raw = false) {
  // A fresh address per request, so the per-instance flood budget never
  // decides a test.
  return POST(
    new Request("https://imora.test/api/auth/telegram/miniapp", {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-forwarded-for": `10.0.0.${++caller}` },
      body: raw ? (body as string) : JSON.stringify(body),
    }),
  );
}

function initData(user: Record<string, unknown>, ageS = 10, token = TOKEN) {
  return sign(
    { auth_date: String(Math.floor(Date.now() / 1000) - ageS), user: JSON.stringify(user) },
    token,
  );
}

const fetchMock = vi.fn();

beforeEach(() => {
  vi.stubEnv("TELEGRAM_BOT_TOKEN", TOKEN);
  vi.stubEnv("NEXT_PUBLIC_FIREBASE_API_KEY", "web-api-key");
  vi.stubEnv("UPSTASH_REDIS_REST_URL", "");
  vi.stubEnv("UPSTASH_REDIS_REST_TOKEN", "");
  fetchMock.mockReset();
  // A new Response each call: a body can only be read once.
  fetchMock.mockImplementation(async () => new Response(JSON.stringify({ idToken: "id-token" }), { status: 200 }));
  vi.stubGlobal("fetch", fetchMock);
  vi.spyOn(console, "error").mockImplementation(() => {});
  mint.mockClear();
  createSessionCookie.mockClear();
  createCustomToken.mockReset();
  createCustomToken.mockResolvedValue("linked-custom-token");
  getAuthUser.mockReset();
  confirmedUid.mockReset();
  confirmedUid.mockResolvedValue(null);
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("POST /api/auth/telegram/miniapp", () => {
  it("returns a five-day session for the telegram:<id> account, in the body and not as a cookie", async () => {
    const before = Date.now();
    const res = await post({
      initData: initData({
        id: 4001,
        first_name: "Aziz",
        last_name: "Karimov",
        username: "aziz_k",
        photo_url: "https://t.me/i/userpic/320/a.jpg",
      }),
    });
    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toBe("no-store");
    expect(res.headers.get("set-cookie")).toBeNull();

    const body = await res.json();
    expect(body.token).toBe("session-cookie-value");
    expect(body.user).toEqual({
      uid: "telegram:4001",
      name: "Aziz Karimov",
      photoUrl: "https://t.me/i/userpic/320/a.jpg",
    });
    const fiveDays = 5 * 24 * 3600 * 1000;
    expect(body.expiresAt).toBeGreaterThanOrEqual(before + fiveDays);
    expect(body.expiresAt).toBeLessThanOrEqual(Date.now() + fiveDays);

    expect(mint).toHaveBeenCalledWith({
      telegramId: "4001",
      firstName: "Aziz",
      lastName: "Karimov",
      username: "aziz_k",
      photoUrl: "https://t.me/i/userpic/320/a.jpg",
    });
    // The custom token is traded with Google, and the ID token it returns is
    // what the session is cut from.
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe(
      "https://identitytoolkit.googleapis.com/v1/accounts:signInWithCustomToken?key=web-api-key",
    );
    expect(JSON.parse(String(init.body))).toEqual({ token: "custom-token", returnSecureToken: true });
    expect(init.signal).toBeInstanceOf(AbortSignal);
    expect(createSessionCookie).toHaveBeenCalledWith("id-token", { expiresIn: fiveDays });
    // No confirmed link, so no other account is consulted or minted for.
    expect(confirmedUid).toHaveBeenCalledWith("4001");
    expect(createCustomToken).not.toHaveBeenCalled();
  });

  it("answers null for a missing photo and uses the first name alone", async () => {
    const body = await (await post({ initData: initData({ id: 4002, first_name: "Dilnoza" }) })).json();
    expect(body.user).toEqual({ uid: "telegram:4002", name: "Dilnoza", photoUrl: null });
  });

  it("is a 400 for a body that carries no usable initData", async () => {
    for (const bad of [{}, { initData: 42 }, { initData: "" }, { initData: "x".repeat(4097) }, null, []]) {
      const res = await post(bad);
      expect(res.status).toBe(400);
      expect(res.headers.get("cache-control")).toBe("no-store");
      expect(await res.json()).toEqual({ error: expect.any(String) });
    }
    expect((await post("{not json", true)).status).toBe(400);
    expect(mint).not.toHaveBeenCalled();
  });

  it("is a 401 for a forged, unsigned or stale initData, and touches no account", async () => {
    const cases = [
      initData({ id: 4003, first_name: "A" }, 10, "999:another-bot"),
      "user=%7B%22id%22%3A4003%7D&auth_date=1",
      initData({ id: 4003, first_name: "A" }, 24 * 3600 + 5),
      initData({ first_name: "No id" }),
    ];
    for (const c of cases) {
      const res = await post({ initData: c });
      expect(res.status).toBe(401);
      expect(res.headers.get("cache-control")).toBe("no-store");
      expect(await res.json()).toEqual({ error: expect.any(String) });
    }
    expect(mint).not.toHaveBeenCalled();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("fails closed when the bot token is not configured", async () => {
    vi.stubEnv("TELEGRAM_BOT_TOKEN", "");
    // Signed with the empty token — what anyone could compute.
    const res = await post({ initData: initData({ id: 4004, first_name: "A" }, 10, "") });
    expect(res.status).toBe(500);
    expect(mint).not.toHaveBeenCalled();
  });

  it("is a 500 with no token when Google refuses the exchange", async () => {
    fetchMock.mockResolvedValue(
      new Response(JSON.stringify({ error: { message: "API_KEY_HTTP_REFERRER_BLOCKED" } }), { status: 403 }),
    );
    const res = await post({ initData: initData({ id: 4005, first_name: "A" }) });
    expect(res.status).toBe(500);
    expect(res.headers.get("cache-control")).toBe("no-store");
    expect(await res.json()).toEqual({ error: "Could not sign in" });
    expect(createSessionCookie).not.toHaveBeenCalled();
  });

  it("opens the web account this Telegram user confirmed a link to, leaving its name and photo alone", async () => {
    confirmedUid.mockResolvedValue("google-uid");
    getAuthUser.mockResolvedValue({
      uid: "google-uid",
      disabled: false,
      displayName: "Aziz K.",
      photoURL: "https://lh3.googleusercontent.com/a/x",
    });
    const res = await post({ initData: initData({ id: 4101, first_name: "Telegram", last_name: "Name" }) });
    expect(res.status).toBe(200);
    expect(res.headers.get("set-cookie")).toBeNull();
    const body = await res.json();
    expect(body.token).toBe("session-cookie-value");
    expect(body.user).toEqual({
      uid: "google-uid",
      name: "Aziz K.",
      photoUrl: "https://lh3.googleusercontent.com/a/x",
    });

    expect(confirmedUid).toHaveBeenCalledWith("4101");
    expect(createCustomToken).toHaveBeenCalledWith("google-uid");
    // Neither created nor renamed from Telegram.
    expect(mint).not.toHaveBeenCalled();
    const [, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(JSON.parse(String(init.body))).toEqual({ token: "linked-custom-token", returnSecureToken: true });
  });

  it("uses the Telegram name and a null photo when the linked account has neither", async () => {
    confirmedUid.mockResolvedValue("email-uid");
    getAuthUser.mockResolvedValue({ uid: "email-uid", disabled: false });
    const body = await (await post({ initData: initData({ id: 4102, first_name: "Dilnoza" }) })).json();
    expect(body.user).toEqual({ uid: "email-uid", name: "Dilnoza", photoUrl: null });
  });

  it("never asks for a binding before the signature holds", async () => {
    confirmedUid.mockResolvedValue("google-uid");
    await post({ initData: initData({ id: 4103, first_name: "A" }, 10, "999:another-bot") });
    expect(confirmedUid).not.toHaveBeenCalled();
    expect(createCustomToken).not.toHaveBeenCalled();
  });

  it("falls back to telegram:<id> when the linked account was deleted or disabled", async () => {
    confirmedUid.mockResolvedValue("google-uid");
    getAuthUser.mockRejectedValueOnce(Object.assign(new Error("gone"), { code: "auth/user-not-found" }));
    let body = await (await post({ initData: initData({ id: 4104, first_name: "A" }) })).json();
    expect(body.user.uid).toBe("telegram:4104");

    getAuthUser.mockResolvedValueOnce({ uid: "google-uid", disabled: true, displayName: "X" });
    body = await (await post({ initData: initData({ id: 4105, first_name: "A" }) })).json();
    expect(body.user.uid).toBe("telegram:4105");

    expect(createCustomToken).not.toHaveBeenCalled();
    expect(mint).toHaveBeenCalledTimes(2);
  });

  it("is a 500, not a sign-in to the wrong account, when Firebase cannot say whether the linked account exists", async () => {
    confirmedUid.mockResolvedValue("google-uid");
    getAuthUser.mockRejectedValue(Object.assign(new Error("unavailable"), { code: "auth/internal-error" }));
    const res = await post({ initData: initData({ id: 4106, first_name: "A" }) });
    expect(res.status).toBe(500);
    expect(mint).not.toHaveBeenCalled();
    expect(createCustomToken).not.toHaveBeenCalled();
  });

  it("does not look the account up when the binding is the telegram:<id> account itself", async () => {
    confirmedUid.mockResolvedValue("telegram:4107");
    const body = await (await post({ initData: initData({ id: 4107, first_name: "A" }) })).json();
    expect(body.user.uid).toBe("telegram:4107");
    expect(getAuthUser).not.toHaveBeenCalled();
    expect(mint).toHaveBeenCalledTimes(1);
  });

  it("limits how often one Telegram account can mint, whatever address it comes from", async () => {
    const data = initData({ id: 4006, first_name: "A" });
    for (let i = 0; i < 10; i++) expect((await post({ initData: data })).status).toBe(200);
    const res = await post({ initData: data });
    expect(res.status).toBe(429);
    expect(mint).toHaveBeenCalledTimes(10);
  });
});
