// Chat ↔ account binding, shared by the reminders API and the bot webhook.
//
// We keep two records in sync:
//   • profiles/{uid}.telegram*     — the user's reminder settings + chat id
//   • telegramChats/{chatId}.uid   — reverse lookup so bot commands (/today,
//                                     /stop) can find the account from a chat.

import { db } from "@/lib/db";
import { DEFAULT_HOUR, DEFAULT_TZ } from "./daily";

export async function bindTelegramChat(
  uid: string,
  chatId: string | number,
  { username, timezone }: { username?: string | null; timezone?: string } = {},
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
    db.collection("telegramChats").doc(cid).set({ uid, updatedAt: now }),
  ]);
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
}
