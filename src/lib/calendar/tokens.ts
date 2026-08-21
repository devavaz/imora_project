/**
 * Google Calendar OAuth token storage.
 *
 * Tokens live in their own `calendar_tokens` collection, never on the profile
 * doc. `GET /api/profile`, `/api/profile-page` and `home-data` all return the
 * profile document verbatim, so a `calendarTokens` field there was shipped to
 * the browser on every profile read — a long-lived Google refresh token handed
 * to any XSS, browser extension, or devtools session. Keeping credentials in a
 * separate collection makes that leak structurally impossible rather than
 * something each new route has to remember to strip.
 *
 * The blob is encrypted at rest with AES-256-GCM. The key is derived from
 * CALENDAR_TOKEN_SECRET, falling back to CALENDAR_OAUTH_SECRET then
 * CRON_SECRET, so no new required env var is introduced. Rotating that secret
 * makes stored tokens undecryptable — handled as "needs reconnect", not as a
 * crash.
 */

import { createCipheriv, createDecipheriv, createHash, randomBytes } from "crypto";
import { db, FieldValue } from "@/lib/db";

const COLLECTION = "calendar_tokens";
const ALGORITHM = "aes-256-gcm";
const IV_BYTES = 12;
const TAG_BYTES = 16;

/** The subset of Google's token payload we persist. */
export interface CalendarTokens {
  access_token?: string | null;
  refresh_token?: string | null;
  expiry_date?: number | null;
  scope?: string | null;
  token_type?: string | null;
  id_token?: string | null;
}

function encryptionKey(): Buffer {
  const secret =
    process.env.CALENDAR_TOKEN_SECRET ||
    process.env.CALENDAR_OAUTH_SECRET ||
    process.env.CRON_SECRET ||
    "";
  if (!secret) {
    throw new Error(
      "Calendar token encryption secret is not configured (set CALENDAR_TOKEN_SECRET or CRON_SECRET)",
    );
  }
  // sha256 widens any-length secret to the 32 bytes AES-256 needs.
  return createHash("sha256").update(secret).digest();
}

export function encryptTokens(tokens: CalendarTokens): string {
  const iv = randomBytes(IV_BYTES);
  const cipher = createCipheriv(ALGORITHM, encryptionKey(), iv);
  const body = Buffer.concat([
    cipher.update(JSON.stringify(tokens), "utf8"),
    cipher.final(),
  ]);
  return Buffer.concat([iv, cipher.getAuthTag(), body]).toString("base64");
}

/** Returns null for anything that does not decrypt — wrong key, truncation, tampering. */
export function decryptTokens(blob: string): CalendarTokens | null {
  try {
    const raw = Buffer.from(blob, "base64");
    if (raw.length <= IV_BYTES + TAG_BYTES) return null;
    const decipher = createDecipheriv(
      ALGORITHM,
      encryptionKey(),
      raw.subarray(0, IV_BYTES),
    );
    decipher.setAuthTag(raw.subarray(IV_BYTES, IV_BYTES + TAG_BYTES));
    const plain = Buffer.concat([
      decipher.update(raw.subarray(IV_BYTES + TAG_BYTES)),
      decipher.final(),
    ]).toString("utf8");
    return JSON.parse(plain) as CalendarTokens;
  } catch {
    return null;
  }
}

/**
 * Read a user's tokens, transparently migrating the legacy plaintext
 * `profiles/{uid}.calendarTokens` field written by the old callback. The
 * migration deletes the profile field, so a returning user is fixed on their
 * next sync without having to reconnect.
 */
export async function loadCalendarTokens(uid: string): Promise<CalendarTokens | null> {
  const snap = await db.collection(COLLECTION).doc(uid).get();
  const blob = snap.exists ? (snap.data()?.enc as string | undefined) : undefined;
  if (typeof blob === "string" && blob) return decryptTokens(blob);

  const profileSnap = await db.collection("profiles").doc(uid).get();
  const legacy = profileSnap.exists
    ? (profileSnap.data()?.calendarTokens as CalendarTokens | undefined)
    : undefined;
  if (!legacy || typeof legacy !== "object") return null;

  await saveCalendarTokens(uid, legacy);
  await db
    .collection("profiles")
    .doc(uid)
    .set({ calendarTokens: FieldValue.delete() }, { merge: true });
  return legacy;
}

export async function saveCalendarTokens(
  uid: string,
  tokens: CalendarTokens,
): Promise<void> {
  await db
    .collection(COLLECTION)
    .doc(uid)
    .set(
      { enc: encryptTokens(tokens), updatedAt: new Date().toISOString() },
      { merge: true },
    );
}

/**
 * Merge a refresh response into what is stored. Google omits `refresh_token`
 * on refresh responses, so a naive overwrite would throw away the only
 * long-lived credential we have and force the user to reconnect.
 */
export async function mergeCalendarTokens(
  uid: string,
  incoming: CalendarTokens,
): Promise<CalendarTokens> {
  const existing = (await loadCalendarTokens(uid)) ?? {};
  const merged: CalendarTokens = {
    ...existing,
    ...incoming,
    refresh_token: incoming.refresh_token || existing.refresh_token || null,
  };
  await saveCalendarTokens(uid, merged);
  return merged;
}

export async function clearCalendarTokens(uid: string): Promise<void> {
  await db.collection(COLLECTION).doc(uid).delete();
  // Belt and braces: drop the legacy field too, in case this user never synced
  // after the migration landed.
  await db
    .collection("profiles")
    .doc(uid)
    .set({ calendarTokens: FieldValue.delete() }, { merge: true });
}

export async function hasCalendarConnection(uid: string): Promise<boolean> {
  const tokens = await loadCalendarTokens(uid);
  return Boolean(tokens?.refresh_token || tokens?.access_token);
}
