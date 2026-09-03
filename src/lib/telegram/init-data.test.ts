import { createHmac } from "node:crypto";
import { describe, expect, it } from "vitest";
import { verifyInitData } from "./init-data";

/**
 * These exist because the failure mode is silent and total.
 *
 * A Mini App whose `initData` check is wrong does not throw or log — it
 * simply refuses every reader, on every device, with a message that reads
 * like a configuration problem. And the two mistakes that cause it are both
 * invisible on inspection: leaving `signature` in the check string (works
 * against older clients, fails against every current one) and comparing the
 * percent-encoded value rather than the decoded one (works for ASCII names,
 * fails for the Cyrillic ones half this audience has).
 *
 * So the signing here is written out longhand rather than calling anything
 * from the module under test. A test that shares the implementation's own
 * helper proves the two agree, not that either is right.
 */

const TOKEN = "123456:TEST-TOKEN-not-a-real-secret";

/** What Telegram's own client does: hash every field except `hash` itself
 *  and the Ed25519 `signature`, sorted by key, "\n"-joined. */
function sign(fields: Record<string, string>, token = TOKEN): string {
  const check = Object.entries(fields)
    .filter(([k]) => k !== "signature")
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
    .map(([k, v]) => `${k}=${v}`)
    .join("\n");
  const secret = createHmac("sha256", "WebAppData").update(token).digest();
  const hash = createHmac("sha256", secret).update(check).digest("hex");
  return new URLSearchParams({ ...fields, hash }).toString();
}

const now = () => Math.floor(Date.now() / 1000);
const USER = JSON.stringify({
  id: 777001,
  first_name: "Avaz",
  last_name: "S",
  username: "avaz",
});

describe("verifyInitData", () => {
  it("accepts a correctly signed payload and carries the identity through", () => {
    const result = verifyInitData(sign({ user: USER, auth_date: String(now()) }), {
      botToken: TOKEN,
    });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    // The uid is `telegram:<id>`, so the id has to survive as a string —
    // a number here would mint a second account for the same person.
    expect(result.user.id).toBe("777001");
    expect(result.user.firstName).toBe("Avaz");
    expect(result.user.username).toBe("avaz");
  });

  it("ignores the Ed25519 `signature` field when building the check string", () => {
    // Telegram added `signature` for third-party validation and it is NOT part
    // of the HMAC. Including it rejects every reader on a current client.
    const withSig = sign({
      user: USER,
      auth_date: String(now()),
      signature: "Zm9vYmFyZWQtc2lnbmF0dXJl",
    });
    expect(verifyInitData(withSig, { botToken: TOKEN }).ok).toBe(true);
  });

  it("verifies decoded values, so a non-ASCII name still signs in", () => {
    const cyrillic = JSON.stringify({ id: 42, first_name: "Азиз" });
    const result = verifyInitData(sign({ user: cyrillic, auth_date: String(now()) }), {
      botToken: TOKEN,
    });
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.user.firstName).toBe("Азиз");
  });

  it("rejects a tampered payload", () => {
    const good = sign({ user: USER, auth_date: String(now()) });
    const result = verifyInitData(good.replace("Avaz", "Mall"), { botToken: TOKEN });
    expect(result).toEqual({ ok: false, reason: "bad-signature" });
  });

  it("rejects a payload signed by another bot", () => {
    const other = sign({ user: USER, auth_date: String(now()) }, "999:SOME-OTHER-BOT");
    expect(verifyInitData(other, { botToken: TOKEN })).toEqual({
      ok: false,
      reason: "bad-signature",
    });
  });

  it("rejects a replay older than the window", () => {
    const stale = sign({ user: USER, auth_date: String(now() - 2 * 86_400) });
    expect(verifyInitData(stale, { botToken: TOKEN })).toEqual({ ok: false, reason: "expired" });
  });

  it("rejects a future-dated stamp beyond clock skew", () => {
    const ahead = sign({ user: USER, auth_date: String(now() + 3600) });
    expect(verifyInitData(ahead, { botToken: TOKEN })).toEqual({ ok: false, reason: "expired" });
  });

  it("refuses a signed payload that names nobody", () => {
    expect(verifyInitData(sign({ auth_date: String(now()) }), { botToken: TOKEN })).toEqual({
      ok: false,
      reason: "no-user",
    });
  });

  it("calls a missing bot token a server fault, not a bad caller", () => {
    const good = sign({ user: USER, auth_date: String(now()) });
    expect(verifyInitData(good, { botToken: "" })).toEqual({ ok: false, reason: "missing-token" });
  });

  it("rejects junk without throwing", () => {
    for (const junk of ["", "not-a-query-string", "hash=zzz", "x".repeat(9000)]) {
      expect(verifyInitData(junk, { botToken: TOKEN }).ok).toBe(false);
    }
  });

  it("derives the bot chat id from the signer when the app is opened in a chat", () => {
    const result = verifyInitData(
      sign({ user: USER, auth_date: String(now()), chat_instance: "-99" }),
      { botToken: TOKEN },
    );
    expect(result.ok).toBe(true);
    // A 1:1 conversation's chat id *is* the user's id — which is what lets a
    // Mini App sign-in also bind the daily reminder.
    if (result.ok) expect(result.chatId).toBe("777001");
  });
});
