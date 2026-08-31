import { adminAuth } from "@/lib/firebase/admin";

/**
 * The Telegram identity carried by a login code or an approved login session.
 * Both paths end in the same Firebase user, so both mint through here — there
 * were two copies of this block and a third would have drifted.
 */
export interface TelegramIdentity {
  telegramId: string;
  firstName: string;
  lastName?: string;
  username?: string;
  photoUrl?: string;
}

/**
 * Upsert the `telegram:<id>` Firebase user and mint a custom token for it.
 * The uid is derived from the Telegram id, so the same person signing in via
 * the 6-digit code or the one-tap deep link lands on the same account.
 */
export async function mintTelegramCustomToken(id: TelegramIdentity): Promise<string> {
  const uid = `telegram:${id.telegramId}`;
  const displayName = id.lastName ? `${id.firstName} ${id.lastName}` : id.firstName;

  try {
    await adminAuth.getUser(uid);
    await adminAuth.updateUser(uid, {
      displayName,
      photoURL: id.photoUrl ?? undefined,
    });
  } catch {
    await adminAuth.createUser({
      uid,
      displayName,
      photoURL: id.photoUrl ?? undefined,
    });
  }

  return adminAuth.createCustomToken(uid, {
    telegram_id: id.telegramId,
    display_name: displayName,
    username: id.username ?? null,
    photo_url: id.photoUrl ?? null,
  });
}
