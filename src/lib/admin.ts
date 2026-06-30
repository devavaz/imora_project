// Admin gate.
//
// Why two checks: login is via a Telegram-minted custom token, and the email on
// that token is NOT verified by an identity provider — so matching on email
// alone is spoofable. The trustworthy signal is a Firebase **custom claim**
// (`admin: true`), which only the server can set via the Admin SDK and which is
// embedded in the verified session cookie. Email is kept ONLY as a bootstrap
// fallback so the first owner can reach the admin page and grant the claim.
//
// Grant the claim with: `node scripts/set-admin.mjs <email-or-uid>`

export const OWNER_EMAIL = "avazbeksj@gmail.com";

/** Cosmetic, email-based check — for client UI (e.g. showing the nav link). */
export function isOwner(email?: string | null): boolean {
  return (email ?? "").toLowerCase() === OWNER_EMAIL;
}

/**
 * Authoritative admin check for the SERVER. Pass the decoded session token from
 * `getUser()`. Trusts the verified `admin` custom claim; falls back to the
 * bootstrap email so the owner is never locked out before the claim is set.
 */
export function isAdminUser(
  user?: { admin?: unknown; email?: string | null } | null,
): boolean {
  if (!user) return false;
  if (user.admin === true) return true;
  return isOwner(user.email);
}
