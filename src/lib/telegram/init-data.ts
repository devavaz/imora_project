import { createHmac, timingSafeEqual } from "node:crypto";

/**
 * Telegram Mini App `initData` — verification and parsing.
 *
 * The Mini App webview hands the page a signed query string on
 * `window.Telegram.WebApp.initData`. It is the *only* thing that proves who
 * is looking at the page, and it is client-supplied, so it is verified here
 * and nowhere else. The recipe is Telegram's own:
 *
 *   secret       = HMAC_SHA256(key: "WebAppData", msg: <bot token>)
 *   check_string = every field except `hash`, as `k=v`, sorted by k, "\n"-joined
 *   expected     = HMAC_SHA256(key: secret, msg: check_string), hex
 *
 * Two things here are load-bearing and easy to get wrong:
 *
 *  - **`signature` is excluded along with `hash`.** Telegram added an Ed25519
 *    `signature` field for third-party validation. It is not part of the HMAC
 *    check string; leaving it in makes every recent client fail to sign in,
 *    and the failure looks like a wrong bot token.
 *  - **The values are compared *decoded*.** The check string uses the decoded
 *    value, not the percent-encoded one. `URLSearchParams` decodes for us;
 *    reading the raw string and splitting by hand does not.
 *
 * `auth_date` is checked too. Without it a leaked initData string is a
 * permanent credential — it carries no expiry of its own.
 */

/** How long a signed initData string may be replayed. Telegram's own guidance. */
const MAX_AGE_MS = 24 * 60 * 60 * 1000;

export interface TelegramInitUser {
  id: string;
  firstName: string;
  lastName?: string;
  username?: string;
  photoUrl?: string;
  languageCode?: string;
  isPremium?: boolean;
}

export type InitDataFailure =
  | "missing-token"
  | "malformed"
  | "bad-signature"
  | "expired"
  | "no-user";

export type InitDataResult =
  | { ok: true; user: TelegramInitUser; chatId: string | null; authDate: Date }
  | { ok: false; reason: InitDataFailure };

/** Constant-time hex compare that does not throw on a length mismatch. */
function sameHash(a: string, b: string): boolean {
  const left = Buffer.from(a, "hex");
  const right = Buffer.from(b, "hex");
  if (left.length === 0 || left.length !== right.length) return false;
  return timingSafeEqual(left, right);
}

function readUser(raw: string | null): TelegramInitUser | null {
  if (!raw) return null;
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!parsed || typeof parsed !== "object") return null;
  const u = parsed as Record<string, unknown>;
  // The id is a number on the wire and a string everywhere in our data — the
  // uid is `telegram:<id>`, so it is stringified once, here.
  const id =
    typeof u.id === "number" && Number.isFinite(u.id)
      ? String(Math.trunc(u.id))
      : typeof u.id === "string" && /^\d+$/.test(u.id)
        ? u.id
        : null;
  const firstName = typeof u.first_name === "string" ? u.first_name.trim() : "";
  if (!id || !firstName) return null;
  return {
    id,
    firstName,
    lastName: typeof u.last_name === "string" && u.last_name ? u.last_name : undefined,
    username: typeof u.username === "string" && u.username ? u.username : undefined,
    photoUrl: typeof u.photo_url === "string" && u.photo_url ? u.photo_url : undefined,
    languageCode:
      typeof u.language_code === "string" && u.language_code ? u.language_code : undefined,
    isPremium: u.is_premium === true,
  };
}

/**
 * Verify a raw `initData` string against the bot token.
 *
 * Returns a tagged failure rather than throwing: the route turns each reason
 * into a different message, and an "expired" sign-in is a retry where a
 * "bad-signature" one is not.
 */
export function verifyInitData(
  initData: string,
  opts: { botToken?: string; maxAgeMs?: number } = {},
): InitDataResult {
  const token = opts.botToken ?? process.env.TELEGRAM_BOT_TOKEN;
  if (!token) return { ok: false, reason: "missing-token" };
  if (typeof initData !== "string" || initData.length === 0 || initData.length > 8192) {
    return { ok: false, reason: "malformed" };
  }

  const params = new URLSearchParams(initData);
  const hash = params.get("hash");
  if (!hash || !/^[0-9a-f]{64}$/i.test(hash)) return { ok: false, reason: "malformed" };

  const checkString = [...params.entries()]
    .filter(([k]) => k !== "hash" && k !== "signature")
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
    .map(([k, v]) => `${k}=${v}`)
    .join("\n");

  const secret = createHmac("sha256", "WebAppData").update(token).digest();
  const expected = createHmac("sha256", secret).update(checkString).digest("hex");
  if (!sameHash(hash.toLowerCase(), expected)) return { ok: false, reason: "bad-signature" };

  const authDateSec = Number(params.get("auth_date"));
  if (!Number.isFinite(authDateSec) || authDateSec <= 0) {
    return { ok: false, reason: "malformed" };
  }
  const authDate = new Date(authDateSec * 1000);
  const age = Date.now() - authDate.getTime();
  // A future-dated stamp is as wrong as a stale one — allow a minute of clock
  // skew in that direction and no more.
  if (age > (opts.maxAgeMs ?? MAX_AGE_MS) || age < -60_000) {
    return { ok: false, reason: "expired" };
  }

  const user = readUser(params.get("user"));
  if (!user) return { ok: false, reason: "no-user" };

  // Present when the app was opened from a chat rather than the attachment
  // menu. It is what lets a Mini App sign-in also bind the daily reminder,
  // which otherwise needs a separate trip through the bot.
  const chatIdRaw = params.get("chat_instance");
  const chat = params.get("chat");
  let chatId: string | null = null;
  if (chat) {
    try {
      const parsed = JSON.parse(chat) as { id?: unknown };
      if (typeof parsed.id === "number") chatId = String(Math.trunc(parsed.id));
    } catch {
      /* a malformed chat blob is not worth failing a valid sign-in over */
    }
  }
  // A private Mini App session has no `chat`, but the user's own id *is* the
  // chat id for a 1:1 conversation with the bot — which is the chat the daily
  // reminder is sent to.
  if (!chatId && chatIdRaw) chatId = user.id;

  return { ok: true, user, chatId, authDate };
}
