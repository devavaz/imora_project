import type { User } from "firebase/auth";

/**
 * Email/password accounts must verify before using the app.
 * OAuth (Google) and email-less providers (e.g. Telegram) are trusted.
 */
export function needsEmailVerification(user: User | null | undefined): boolean {
  if (!user) return false;
  if (user.emailVerified) return false;
  if (!user.email) return false;
  return user.providerData.some((p) => p.providerId === "password");
}
