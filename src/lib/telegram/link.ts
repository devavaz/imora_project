// Chat ↔ account binding, shared by the reminders API and the bot webhook.
//
// We keep two records in sync:
//   • profiles/{uid}.telegram*     — the user's reminder settings + chat id
//   • telegramChats/{chatId}.uid   — reverse lookup so bot commands (/today,
//                                     /stop) can find the account from a chat.

import { adminDb } from "@/lib/firebase/admin";
import { DEFAULT_HOUR, DEFAULT_TZ } from "./daily";

export async function bindTelegramChat(
  uid: string,
  chatId: string | number,
  { username, timezone }: { username?: string | null; timezone?: string } = {},
): Promise<void> {
  const now = new Date().toISOString();
  const cid = String(chatId);
  await Promise.all([
    adminDb.collection("profiles").doc(uid).set(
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
    adminDb.collection("telegramChats").doc(cid).set({ uid, updatedAt: now }),
  ]);
}

/** Resolve the account bound to a chat, or null if none. */
export async function findUidByChat(chatId: string | number): Promise<string | null> {
  const snap = await adminDb.collection("telegramChats").doc(String(chatId)).get();
  return snap.exists ? ((snap.data()?.uid as string) ?? null) : null;
}

/** Forget the chat binding and stop reminders for this account. */
export async function unbindTelegramChat(uid: string): Promise<void> {
  const ref = adminDb.collection("profiles").doc(uid);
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
  if (chatId) ops.push(adminDb.collection("telegramChats").doc(chatId).delete());
  await Promise.all(ops);
}
