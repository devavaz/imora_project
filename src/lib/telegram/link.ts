// Chat ↔ account binding, shared by the reminders API and the bot webhook.
//
// We keep two records in sync:
//   • profiles/{uid}.telegram*     — the user's reminder settings + chat id
//   • telegramChats/{chatId}.uid   — reverse lookup so bot commands (/today,
//                                     /stop) can find the account from a chat.

import { db } from "@/lib/db";
import { adminAuth } from "@/lib/firebase/admin";
import { DEFAULT_HOUR, DEFAULT_TZ } from "./daily";

/**
 * End the sessions an unlink is supposed to end. The Mini App holds a session
 * for days as a Bearer token, and the Bearer path in `auth-server.ts` checks
 * revocation on every request — this call is what that check notices. Best
 * effort by design: the binding is already gone, so future sign-ins are
 * blocked either way, and a Firebase hiccup here must not undo the unlink the
 * person asked for. It is only logged loudly.
 */
async function revokeSessions(uids: Iterable<string>): Promise<void> {
  for (const uid of uids) {
    try {
      await adminAuth.revokeRefreshTokens(uid);
    } catch (err) {
      console.error("telegram unlink: failed to revoke sessions", { uid }, err);
    }
  }
}

export async function bindTelegramChat(
  uid: string,
  chatId: string | number,
  {
    username,
    timezone,
    confirmed,
    pending,
  }: {
    username?: string | null;
    timezone?: string;
    /**
     * The *owner* of this account approved the link — pressed Approve on the
     * website, signed in as `uid`. It stamps the reverse row, and the stamp is
     * what lets the Mini App open this account — see `findConfirmedUidByChat`.
     * The bot's Confirm button never passes it: that press proves who owns
     * the Telegram, not who owns the account (see `pending`).
     */
    confirmed?: boolean;
    /**
     * The Telegram user pressed Confirm on the bot's message naming this
     * account (`lib/telegram/link-token.ts`). Reminders start now; the Mini
     * App sign-in waits for the owner's Approve on the web
     * (`approvePendingLink`), because a leaked link URL means the presser and
     * the owner can be two people — and before this split, whoever pressed
     * Confirm first walked away with a session for the whole account.
     */
    pending?: { username: string | null; name: string | null };
  } = {},
): Promise<void> {
  const now = new Date().toISOString();
  const cid = String(chatId);
  await Promise.all([
    db.collection("profiles").doc(uid).set(
      {
        telegramChatId: cid,
        telegramUsername: username ?? null,
        telegramRemindersEnabled: true,
        telegramReminderHour: DEFAULT_HOUR,
        telegramTimezone: timezone || DEFAULT_TZ,
        telegramLinkedAt: now,
      },
      { merge: true },
    ),
    // Replaced whole, never merged: a later bind that was not confirmed must
    // not inherit an earlier one's `confirmedAt`.
    db
      .collection("telegramChats")
      .doc(cid)
      .set({
        uid,
        updatedAt: now,
        ...(confirmed ? { confirmedAt: now } : {}),
        ...(pending
          ? {
              pendingAt: now,
              pendingUsername: pending.username,
              pendingName: pending.name,
            }
          : {}),
      }),
  ]);
}

export interface PendingLink {
  username: string | null;
  name: string | null;
}

/**
 * The Telegram user waiting for this account's owner to approve the link, or
 * null. Read off the reverse row the bot's Confirm wrote (`pending` above):
 * a row already stamped `confirmedAt` has nothing left to approve.
 */
export async function pendingLinkForChat(
  uid: string,
  chatId: string | number | null | undefined,
): Promise<PendingLink | null> {
  const cid = String(chatId ?? "");
  if (!cid) return null;
  const snap = await db.collection("telegramChats").doc(cid).get();
  const row = snap.exists ? (snap.data() as Record<string, unknown>) : undefined;
  if (!row || row.uid !== uid) return null;
  if (typeof row.confirmedAt === "string" && row.confirmedAt) return null;
  if (typeof row.pendingAt !== "string" || !row.pendingAt) return null;
  return {
    username:
      typeof row.pendingUsername === "string" && row.pendingUsername
        ? row.pendingUsername
        : null,
    name: typeof row.pendingName === "string" && row.pendingName ? row.pendingName : null,
  };
}

/**
 * The owner's Approve on the web — the second half of the handshake, and the
 * only writer of `confirmedAt`. The caller is a session authenticated as
 * `uid`, which is exactly the proof the bot's Confirm could not give. False
 * when there is nothing pending for this account.
 */
export async function approvePendingLink(uid: string): Promise<boolean> {
  const profile = await db.collection("profiles").doc(uid).get();
  const cid = String(profile.data()?.telegramChatId ?? "");
  if (!cid) return false;
  const rowRef = db.collection("telegramChats").doc(cid);
  try {
    return await db.runTransaction(async (tx) => {
      const snap = await tx.get(rowRef);
      const row = snap.exists ? (snap.data() as Record<string, unknown>) : undefined;
      if (!row || row.uid !== uid) return false;
      if (typeof row.pendingAt !== "string" || !row.pendingAt) return false;
      if (typeof row.confirmedAt === "string" && row.confirmedAt) return false;
      tx.update(rowRef, { confirmedAt: new Date().toISOString() });
      return true;
    });
  } catch {
    return false;
  }
}

/**
 * Resolve the account bound to a chat, or null if none.
 *
 * The reverse row can be missing while the profile still carries the chat id:
 * `bindTelegramChat` writes the two documents in a `Promise.all`, not a
 * transaction, so a failure on the second leaves exactly that. One of four
 * linked beta accounts was in this state, and the symptom is silent — the
 * reminders keep arriving (the sweep reads profiles) while `/today` and
 * `/stop` answer as if the chat belonged to nobody.
 *
 * A Telegram private chat's id *is* the user's Telegram id, so `telegram:<id>`
 * names the account the code and one-tap flows both mint. Fall back to it when
 * that profile exists — the chat id arrives inside an authenticated webhook
 * update, so it can only ever name its own sender. ImoraAdmin derives the link
 * the same way (`telegramChatIdFrom` in its `user-dto.ts`).
 */
export async function findUidByChat(chatId: string | number): Promise<string | null> {
  const cid = String(chatId);
  const snap = await db.collection("telegramChats").doc(cid).get();
  if (snap.exists) return (snap.data()?.uid as string) ?? null;

  if (!/^\d+$/.test(cid)) return null;
  const derived = `telegram:${cid}`;
  const profile = await db.collection("profiles").doc(derived).get();
  return profile.exists ? derived : null;
}

/**
 * The account this Telegram user may be *signed in as* — the Mini App's
 * question, and a much stronger one than "where do reminders go".
 *
 * Deliberately not `findUidByChat`, and narrower in three ways:
 *
 * - **Only a row stamped `confirmedAt`** — written by `approvePendingLink`
 *   alone, i.e. by the account's owner pressing Approve on the web. Rows from
 *   before that step (a bare tap on a link, a bot Confirm still `pendingAt`,
 *   or a row written by the separate admin app, which shares this database)
 *   carry no stamp. All keep working for reminders and `/today`; none is
 *   proof of who owns the account.
 * - **No derived fallback.** `telegram:<id>` is what the caller signs in as
 *   anyway when this returns null.
 * - **The profile must still name this chat.** Unlinking clears the profile
 *   and deletes the row as two writes, not one; if the delete is the one that
 *   fails, the row outlives the link. Requiring both halves means "Unlink"
 *   always ends the sign-in, whichever write landed.
 */
export async function findConfirmedUidByChat(chatId: string | number): Promise<string | null> {
  const cid = String(chatId);
  const snap = await db.collection("telegramChats").doc(cid).get();
  if (!snap.exists) return null;
  const row = snap.data() as Record<string, unknown> | undefined;
  const uid = row?.uid;
  if (typeof uid !== "string" || !uid) return null;
  if (typeof row?.confirmedAt !== "string" || !row.confirmedAt) return null;

  const profile = await db.collection("profiles").doc(uid).get();
  if (!profile.exists || String(profile.data()?.telegramChatId ?? "") !== cid) return null;
  return uid;
}

/** Forget the chat binding and stop reminders for this account. */
export async function unbindTelegramChat(uid: string): Promise<void> {
  const ref = db.collection("profiles").doc(uid);
  const snap = await ref.get();
  const chatId = snap.data()?.telegramChatId as string | undefined;
  const ops: Promise<unknown>[] = [
    ref.set(
      {
        telegramChatId: null,
        telegramUsername: null,
        telegramRemindersEnabled: false,
        telegramLinkedAt: null,
      },
      { merge: true },
    ),
  ];
  if (chatId) ops.push(db.collection("telegramChats").doc(chatId).delete());
  await Promise.all(ops);
  // The chat's own `telegram:<id>` account may also hold Mini App sessions.
  const uids = new Set([uid]);
  if (chatId && /^\d+$/.test(chatId)) uids.add(`telegram:${chatId}`);
  await revokeSessions(uids);
}

/**
 * Detach a chat from whatever it is linked to — the bot's `/unlink`.
 *
 * The authority here is the chat itself, not a session: the webhook has
 * authenticated the sender as the owner of this private chat, and that is
 * enough to take *their own chat* off any account. It has to be, because the
 * person who most needs this is the one who confirmed a link to an account
 * that is not theirs and so cannot sign in to it to press Unlink on the web.
 *
 * Removes the reverse row, then clears the Telegram fields on every profile
 * that still names this chat: the account the row pointed at, the chat's own
 * `telegram:<id>` account, and any account an earlier link left a stale chat
 * id on (a second link replaces the row but not the first profile, and that
 * profile is what the reminder sweep reads). A profile is only ever cleared
 * when its `telegramChatId` is this chat, so an account that has since linked
 * a different Telegram is left alone.
 *
 * The `telegram:<id>` account needs no special case. Its identity is its uid,
 * not these fields; clearing them is exactly what "Unlink" on the web does to
 * it, and its one-press re-link (the reminders route's fast path) derives the
 * chat from the uid and works the same afterwards. A `telegram:<id>` account
 * that never bound reminders has no `telegramChatId`, so it is not touched
 * and the answer is "nothing was linked" — even though `findUidByChat` would
 * still resolve the chat to it.
 *
 * Idempotent: true when anything was removed, false when nothing was linked.
 */
export async function unlinkChat(chatId: string | number): Promise<boolean> {
  const cid = String(chatId);
  const rowRef = db.collection("telegramChats").doc(cid);
  const row = await rowRef.get();

  const candidates = new Set<string>();
  const rowUid = row.exists ? row.data()?.uid : null;
  if (typeof rowUid === "string" && rowUid) candidates.add(rowUid);
  if (/^\d+$/.test(cid)) candidates.add(`telegram:${cid}`);
  try {
    const stale = await db.collection("profiles").where("telegramChatId", "==", cid).limit(20).get();
    for (const doc of stale.docs) candidates.add(doc.id);
  } catch {
    // The two accounts named above are the ones that matter; a failed sweep
    // for leftovers must not stop the unlink the person asked for.
  }

  let changed = false;
  if (row.exists) {
    await rowRef.delete();
    changed = true;
  }
  for (const uid of candidates) {
    const ref = db.collection("profiles").doc(uid);
    const snap = await ref.get();
    if (!snap.exists || String(snap.data()?.telegramChatId ?? "") !== cid) continue;
    await ref.set(
      {
        telegramChatId: null,
        telegramUsername: null,
        telegramRemindersEnabled: false,
        telegramLinkedAt: null,
      },
      { merge: true },
    );
    changed = true;
  }
  if (changed) await revokeSessions(candidates);
  return changed;
}
