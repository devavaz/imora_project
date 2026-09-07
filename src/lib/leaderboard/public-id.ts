import { createHash } from "node:crypto";

/**
 * The board's id for a learner *other than the caller*.
 *
 * A leaderboard row used to carry the raw uid, and for anyone who signed in
 * through Telegram that uid is `telegram:<numeric id>` — so every learner on
 * the board handed their Telegram account id to every other learner, visible
 * in one glance at the network tab. A Telegram id is not a display name: it
 * resolves to the person (`tg://user?id=`), it is stable forever, and it is
 * the join key that links this account to every other service that ever
 * leaked one. It is personal data and it has no business on a public board.
 *
 * The client only ever uses the id as an opaque token — a React key, the
 * DiceBear seed, and the chart's jitter seed — so a hash serves it exactly as
 * well. `isYou` is decided on the server, against the real uid, before this
 * runs.
 *
 * **The salt is load-bearing.** Telegram ids are ~10 digits: an unsalted
 * SHA-256 of the whole id space is a few minutes of GPU time, which would put
 * the uid straight back on the wire in a form anyone could reverse. Prefer a
 * dedicated `PUBLIC_ID_SALT`; the fallbacks are secrets that are already
 * required server-side, so a deploy cannot silently end up unsalted.
 */
const SALT =
  process.env.PUBLIC_ID_SALT ||
  process.env.CRON_SECRET ||
  process.env.FIREBASE_PRIVATE_KEY ||
  "";

/** Stable per-account, so a learner keeps the same doodle between loads. */
export function publicFieldId(uid: string): string {
  if (!uid) return "";
  return createHash("sha256").update(`${SALT}:leaderboard:${uid}`).digest("hex").slice(0, 16);
}
