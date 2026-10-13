/**
 * Validating a Telegram Mini App's `initData` — the query string Telegram
 * hands the page, signed with the bot's token, and the only proof the Mini App
 * has of who is holding the phone.
 *
 * Pure: the bot token and the clock are arguments, so the tests need no env
 * and the route decides what an unset token means. Algorithm as Telegram
 * documents it ("Validating data received via the Mini App"):
 *
 *   data_check_string = every pair but `hash`, as `key=value`, sorted by key,
 *                       joined with "\n"
 *   secret            = HMAC_SHA256(key = "WebAppData", message = bot_token)
 *   expected          = hex(HMAC_SHA256(key = secret, message = data_check_string))
 */

import { createHmac, timingSafeEqual } from "node:crypto";

/** Real initData is well under 1 KB; this is room for a long name and photo URL. */
export const INIT_DATA_MAX = 4096;

/**
 * How old a signed `auth_date` may be. Telegram signs initData once, when the
 * Mini App opens, and never refreshes it — so this is how long a copied string
 * stays good for, and also how long an app left open can still sign in.
 */
export const INIT_DATA_MAX_AGE_S = 24 * 60 * 60;

/** Clock skew allowed between Telegram's servers and ours. */
const FUTURE_SKEW_S = 60;

export interface MiniAppUser {
  /** Telegram user id, as the decimal string the rest of the code keys on. */
  id: string;
  firstName: string;
  lastName?: string;
  username?: string;
  photoUrl?: string;
}

export type InitDataFailure =
  /** Not a string the Mini App could have sent: empty, oversized, no hash. */
  | "malformed"
  /** The hash does not match — forged, tampered with, or another bot's. */
  | "signature"
  /** Signed, but too old (or dated in the future). */
  | "stale"
  /** Signed, but carries no usable `user`. */
  | "user";

export type InitDataResult =
  | { ok: true; user: MiniAppUser; authDate: number }
  | { ok: false; reason: InitDataFailure };

function text(v: unknown, max: number): string | undefined {
  return typeof v === "string" && v.trim() ? v.trim().slice(0, max) : undefined;
}

export function validateInitData(
  initData: unknown,
  botToken: string,
  nowMs: number,
): InitDataResult {
  // An empty token would still produce a well-formed HMAC, and one anybody can
  // compute. The route refuses earlier; this is the same refusal for any
  // other caller.
  if (!botToken) return { ok: false, reason: "signature" };
  if (typeof initData !== "string" || !initData || initData.length > INIT_DATA_MAX) {
    return { ok: false, reason: "malformed" };
  }

  const params = new URLSearchParams(initData);
  const hash = params.get("hash");
  if (!hash || !/^[0-9a-f]{64}$/i.test(hash)) return { ok: false, reason: "malformed" };

  const pairs: [string, string][] = [];
  for (const [key, value] of params) if (key !== "hash") pairs.push([key, value]);
  // Code-unit order, which is what Telegram sorts by — `localeCompare` would
  // order by the server's locale.
  pairs.sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
  const dataCheckString = pairs.map(([k, v]) => `${k}=${v}`).join("\n");

  const secret = createHmac("sha256", "WebAppData").update(botToken).digest();
  const expected = createHmac("sha256", secret).update(dataCheckString).digest();
  // Both sides are 32 bytes by now (the regex above), so this cannot throw.
  if (!timingSafeEqual(expected, Buffer.from(hash, "hex"))) {
    return { ok: false, reason: "signature" };
  }

  // Everything below is read only after the signature holds.
  const authDate = Number(params.get("auth_date"));
  const nowS = Math.floor(nowMs / 1000);
  if (
    !Number.isInteger(authDate) ||
    authDate <= 0 ||
    authDate > nowS + FUTURE_SKEW_S ||
    nowS - authDate > INIT_DATA_MAX_AGE_S
  ) {
    return { ok: false, reason: "stale" };
  }

  let raw: Record<string, unknown>;
  try {
    const parsed: unknown = JSON.parse(params.get("user") ?? "");
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) throw new Error("user");
    raw = parsed as Record<string, unknown>;
  } catch {
    return { ok: false, reason: "user" };
  }
  const firstName = text(raw.first_name, 128);
  if (typeof raw.id !== "number" || !Number.isSafeInteger(raw.id) || raw.id <= 0 || !firstName) {
    return { ok: false, reason: "user" };
  }
  const photo = text(raw.photo_url, 2048);

  return {
    ok: true,
    authDate,
    user: {
      id: String(raw.id),
      firstName,
      lastName: text(raw.last_name, 128),
      username: text(raw.username, 64),
      // Firebase rejects a `photoURL` that is not a URL, which would turn a
      // valid sign-in into a 500 over a field nobody needs.
      photoUrl: photo && /^https:\/\//i.test(photo) ? photo : undefined,
    },
  };
}
