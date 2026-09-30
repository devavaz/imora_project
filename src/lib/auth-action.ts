import type { ActionCodeSettings, User } from "firebase/auth";
import { sendEmailVerification } from "firebase/auth";

/**
 * Origin used as Firebase ActionCodeSettings `url` (continue URI after the
 * email link). Must match a domain in Firebase Console → Authentication →
 * Settings → Authorized domains (e.g. imora.uz, www.imora.uz, localhost).
 *
 * Prefer the configured app URL; never use a random preview host that is not
 * allowlisted. Trailing slashes / whitespace are stripped.
 */
export function appOrigin(): string {
  const raw = process.env.NEXT_PUBLIC_APP_URL?.trim();
  if (raw) {
    try {
      const u = new URL(raw.includes("://") ? raw : `https://${raw}`);
      // Apex is the canonical allowlisted host. Firebase needs an exact match
      // in Authorized domains — prefer imora.uz when env points at www.
      if (u.hostname === "www.imora.uz") {
        return "https://imora.uz";
      }
      return `${u.protocol}//${u.host}`;
    } catch {
      /* fall through */
    }
  }
  return "https://imora.uz";
}

/**
 * Shared ActionCodeSettings for verification + password reset emails.
 * `url` is only the post-action continue destination — it does not change
 * the email action handler host (that is Console “action URL”).
 */
function authEmailActionSettings(
  continuePath: string = "/home",
): ActionCodeSettings {
  const origin = appOrigin();
  const path = continuePath.startsWith("/") ? continuePath : `/${continuePath}`;
  return {
    url: `${origin}${path}`,
    handleCodeInApp: false,
  };
}

/** True when Firebase rejected the continue URI domain. */
function isUnauthorizedContinueUri(err: unknown): boolean {
  if (!err || typeof err !== "object") return false;
  const code = "code" in err ? String((err as { code: unknown }).code) : "";
  return code === "auth/unauthorized-continue-uri";
}

/**
 * Send email verification with continue URL; fall back if domain not allowlisted.
 */
export async function sendVerification(
  user: User,
  continuePath: string = "/home",
): Promise<void> {
  try {
    await sendEmailVerification(user, authEmailActionSettings(continuePath));
  } catch (err) {
    if (!isUnauthorizedContinueUri(err)) throw err;
    console.warn(
      "[auth] continue URI not allowlisted; sending verification without ActionCodeSettings",
      appOrigin(),
    );
    await sendEmailVerification(user);
  }
}
