import { db } from "@/lib/db";
import { adminAuth } from "@/lib/firebase/admin";

/**
 * The reminder link ("Link Telegram" on the profile page) — the token's state
 * machine on the bot's side.
 *
 * `POST /api/telegram/reminders` mints a token for the signed-in account and
 * hands back `t.me/<bot>?start=link_<token>`. Opening that link used to bind
 * the chat on the spot, which was sound while a binding only decided where a
 * reminder went. It now also decides which account the Mini App opens
 * (`findConfirmedUidByChat`), and a tap proves too little for that: send a
 * stranger your own link, they tap Start, and their Telegram opens *your*
 * account from then on. So the tap only *asks*. The bot answers with a message
 * naming the account, and the bind happens on the Confirm button — the same
 * shape, for the same reason, as the one-tap sign-in in `login-session.ts`.
 *
 * `telegramLinks/{token}` shape:
 *   { uid, timezone, expiresAt, ttlAt, consumed,
 *     askedBy?, consumedAt?, declined? }
 *
 * `askedBy` is the Telegram user the prompt was shown to. The token belongs to
 * the first one to open it, and only that user's button press settles it.
 */

/** 16 random bytes as hex. `link_ok:` + 32 is 40 bytes of Telegram's 64 for `callback_data`. */
const TOKEN_RE = /^[0-9a-f]{32}$/;

export function isValidLinkToken(token: unknown): token is string {
  return typeof token === "string" && TOKEN_RE.test(token);
}

function linkRef(token: string) {
  return db.collection("telegramLinks").doc(token);
}

/** A token that can still be used: present, unspent, in date, and naming an account. */
function live(d: Record<string, unknown> | undefined): d is Record<string, unknown> {
  if (!d || d.consumed) return false;
  if (typeof d.expiresAt !== "number" || Date.now() > d.expiresAt) return false;
  return typeof d.uid === "string" && d.uid.length > 0;
}

/**
 * `/start link_<token>`: claim the prompt for this Telegram user and say which
 * account it would connect. Null when the link is spent, expired, unknown, or
 * already being answered by somebody else. Binds nothing.
 */
export async function openLinkToken(
  token: string,
  fromId: number,
): Promise<{ uid: string } | null> {
  try {
    return await db.runTransaction(async (tx) => {
      const snap = await tx.get(linkRef(token));
      const d = snap.exists ? (snap.data() as Record<string, unknown>) : undefined;
      if (!live(d)) return null;
      const asker = String(fromId);
      if (d.askedBy != null && d.askedBy !== asker) return null;
      if (d.askedBy == null) tx.update(linkRef(token), { askedBy: asker });
      return { uid: d.uid as string };
    });
  } catch {
    return null;
  }
}

/**
 * The Confirm press. Single-use, via transaction: the token is burned in the
 * same step that reads it, so a second press — or a replayed callback — finds
 * it spent. Null for anything but a live token confirmed by the user it was
 * shown to; in that case the token is left as it was.
 */
export async function confirmLinkToken(
  token: string,
  fromId: number,
): Promise<{ uid: string; timezone?: string } | null> {
  try {
    return await db.runTransaction(async (tx) => {
      const snap = await tx.get(linkRef(token));
      const d = snap.exists ? (snap.data() as Record<string, unknown>) : undefined;
      if (!live(d) || d.askedBy !== String(fromId)) return null;
      tx.update(linkRef(token), { consumed: true, consumedAt: Date.now() });
      return {
        uid: d.uid as string,
        timezone: typeof d.timezone === "string" && d.timezone ? d.timezone : undefined,
      };
    });
  } catch {
    return null;
  }
}

/** The No press — burn the token so the link cannot be tried again. */
export async function declineLinkToken(token: string, fromId: number): Promise<void> {
  try {
    await db.runTransaction(async (tx) => {
      const snap = await tx.get(linkRef(token));
      const d = snap.exists ? (snap.data() as Record<string, unknown>) : undefined;
      if (!live(d) || d.askedBy !== String(fromId)) return;
      tx.update(linkRef(token), { consumed: true, consumedAt: Date.now(), declined: true });
    });
  } catch {
    /* nothing to decline */
  }
}

/**
 * `a•••@gmail.com`. Enough for the owner to recognise their own address and
 * for anyone else to see it is not theirs, without the bot handing a full
 * address to whoever was sent the link.
 */
export function maskEmail(email: string): string | null {
  const at = email.lastIndexOf("@");
  if (at < 1 || at === email.length - 1) return null;
  return `${[...email][0]}•••${email.slice(at)}`;
}

/**
 * The line that names the account in the confirmation prompt — "Aziz Karimov ·
 * a•••@gmail.com", either half alone, or null when the account has neither.
 * This is the only thing that tells a person the link they were sent connects
 * somebody else's account, so it is read from Firebase Auth (where the name
 * and address a person signed up with live) and not from anything the link's
 * sender could have typed moments ago into their profile.
 */
export async function describeLinkAccount(uid: string): Promise<string | null> {
  try {
    const user = await adminAuth.getUser(uid);
    const name = user.displayName?.replace(/\s+/g, " ").trim().slice(0, 80) || null;
    const email = user.email ? maskEmail(user.email) : null;
    return [name, email].filter(Boolean).join(" · ") || null;
  } catch {
    return null;
  }
}
