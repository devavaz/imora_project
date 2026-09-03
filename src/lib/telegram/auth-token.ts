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

/**
 * Mint a custom token for an account that already exists under another
 * identity — a Google or email account that has claimed this Telegram id.
 *
 * **The uid is not derived from anything the caller sent.** It comes from
 * `telegramChats/<chatId>.uid`, a row that could only have been written by
 * someone signed in *as that account* (see `/api/auth/telegram/claim`). So the
 * sign-in requires both halves: a valid `initData` proves which Telegram
 * person is asking, and the stored link proves that person once proved they
 * own the account. Neither alone is enough, which is the property that makes
 * this safe to do without a password.
 *
 * No `createUser` here, unlike `mintTelegramCustomToken`: this account already
 * exists and is not ours to reshape. In particular its `displayName` stays
 * whatever it was — silently renaming someone's account to their Telegram
 * handle because they opened a Mini App would be the wrong side of surprising.
 */
export async function mintLinkedCustomToken(
  uid: string,
  telegramId: string,
): Promise<string | null> {
  try {
    await adminAuth.getUser(uid);
  } catch {
    // The link points at an account that no longer exists — a deleted one,
    // most likely. Answering null lets the caller fall back to the ordinary
    // `telegram:<id>` path rather than failing the sign-in outright.
    return null;
  }
  return adminAuth.createCustomToken(uid, { telegram_id: telegramId, linked: true });
}
