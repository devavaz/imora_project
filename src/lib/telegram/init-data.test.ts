import { createHmac } from "node:crypto";
import { describe, expect, it } from "vitest";
import { INIT_DATA_MAX, validateInitData } from "./init-data";

const TOKEN = "123456:TEST-bot-token";
const NOW = Date.parse("2026-10-12T10:00:00Z");
const NOW_S = Math.floor(NOW / 1000);

/** Sign fields the way Telegram does, independently of the module under test. */
function sign(fields: Record<string, string>, token = TOKEN): string {
  const check = Object.keys(fields)
    .sort()
    .map((k) => `${k}=${fields[k]}`)
    .join("\n");
  const secret = createHmac("sha256", "WebAppData").update(token).digest();
  const hash = createHmac("sha256", secret).update(check).digest("hex");
  return new URLSearchParams({ ...fields, hash }).toString();
}

const user = {
  id: 123456789,
  first_name: "Aziz",
  last_name: "Karimov",
  username: "aziz_k",
  language_code: "uz",
  photo_url: "https://t.me/i/userpic/320/a.jpg",
};

function fields(over: Record<string, string> = {}): Record<string, string> {
  return {
    auth_date: String(NOW_S - 30),
    query_id: "AAF9-abc",
    user: JSON.stringify(user),
    signature: "third-party-signature_value",
    ...over,
  };
}

describe("validateInitData", () => {
  it("accepts what Telegram signed and returns the user", () => {
    expect(validateInitData(sign(fields()), TOKEN, NOW)).toEqual({
      ok: true,
      authDate: NOW_S - 30,
      user: {
        id: "123456789",
        firstName: "Aziz",
        lastName: "Karimov",
        username: "aziz_k",
        photoUrl: "https://t.me/i/userpic/320/a.jpg",
      },
    });
  });

  it("does not care what order the pairs arrive in", () => {
    const p = new URLSearchParams(sign(fields()));
    const reversed = new URLSearchParams([...p].reverse()).toString();
    expect(validateInitData(reversed, TOKEN, NOW).ok).toBe(true);
  });

  it("verifies names that need percent-encoding", () => {
    const res = validateInitData(
      sign(fields({ user: JSON.stringify({ id: 7, first_name: "Oʻgʻiloy & Co = 1" }) })),
      TOKEN,
      NOW,
    );
    expect(res).toMatchObject({ ok: true, user: { id: "7", firstName: "Oʻgʻiloy & Co = 1" } });
  });

  it("refuses a string signed with another bot's token", () => {
    expect(validateInitData(sign(fields(), "999:other"), TOKEN, NOW)).toEqual({
      ok: false,
      reason: "signature",
    });
  });

  it("refuses a tampered field, an added field and a swapped user", () => {
    const good = new URLSearchParams(sign(fields()));
    const tampered = new URLSearchParams(good);
    tampered.set("auth_date", String(NOW_S));
    const added = new URLSearchParams(good);
    added.set("is_premium", "true");
    const swapped = new URLSearchParams(good);
    swapped.set("user", JSON.stringify({ ...user, id: 1 }));
    for (const p of [tampered, added, swapped]) {
      expect(validateInitData(p.toString(), TOKEN, NOW)).toEqual({ ok: false, reason: "signature" });
    }
  });

  it("fails closed on an empty bot token", () => {
    // Signed with the empty token, which is what an attacker would compute.
    expect(validateInitData(sign(fields(), ""), "", NOW)).toEqual({ ok: false, reason: "signature" });
  });

  it("refuses anything that is not a signed query string", () => {
    const noHash = new URLSearchParams(sign(fields()));
    noHash.delete("hash");
    const shortHash = new URLSearchParams(sign(fields()));
    shortHash.set("hash", "abc123");
    for (const bad of [undefined, null, 42, {}, "", "hello", noHash.toString(), shortHash.toString()]) {
      expect(validateInitData(bad, TOKEN, NOW)).toEqual({ ok: false, reason: "malformed" });
    }
  });

  it("refuses an oversized string before doing any work on it", () => {
    const long = sign(fields({ start_param: "x".repeat(INIT_DATA_MAX) }));
    expect(validateInitData(long, TOKEN, NOW)).toEqual({ ok: false, reason: "malformed" });
  });

  it("accepts an auth_date up to 24 hours old and a minute ahead, and nothing beyond", () => {
    const at = (s: number) => validateInitData(sign(fields({ auth_date: String(s) })), TOKEN, NOW);
    expect(at(NOW_S - 24 * 3600).ok).toBe(true);
    expect(at(NOW_S + 60).ok).toBe(true);
    expect(at(NOW_S - 24 * 3600 - 1)).toEqual({ ok: false, reason: "stale" });
    expect(at(NOW_S + 61)).toEqual({ ok: false, reason: "stale" });
  });

  it("refuses a missing or non-numeric auth_date even when signed", () => {
    const { auth_date: _dropped, ...rest } = fields();
    void _dropped;
    expect(validateInitData(sign(rest), TOKEN, NOW)).toEqual({ ok: false, reason: "stale" });
    expect(validateInitData(sign(fields({ auth_date: "soon" })), TOKEN, NOW)).toEqual({
      ok: false,
      reason: "stale",
    });
  });

  it("requires a user with a numeric id and a first name", () => {
    const { user: _dropped, ...noUser } = fields();
    void _dropped;
    const cases = [
      noUser,
      fields({ user: "not json" }),
      fields({ user: "[]" }),
      fields({ user: JSON.stringify({ id: "123", first_name: "A" }) }),
      fields({ user: JSON.stringify({ id: 1.5, first_name: "A" }) }),
      fields({ user: JSON.stringify({ id: 123 }) }),
      fields({ user: JSON.stringify({ id: 123, first_name: "   " }) }),
    ];
    for (const c of cases) {
      expect(validateInitData(sign(c), TOKEN, NOW)).toEqual({ ok: false, reason: "user" });
    }
  });

  it("drops a photo that is not an https URL rather than failing the sign-in", () => {
    const res = validateInitData(
      sign(fields({ user: JSON.stringify({ id: 5, first_name: "A", photo_url: "javascript:alert(1)" }) })),
      TOKEN,
      NOW,
    );
    expect(res).toEqual({
      ok: true,
      authDate: NOW_S - 30,
      user: { id: "5", firstName: "A", lastName: undefined, username: undefined, photoUrl: undefined },
    });
  });
});
