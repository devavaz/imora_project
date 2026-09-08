// Admin gate.
//
// Why two checks: login is via a Telegram-minted custom token, and the email on
// that token is NOT verified by an identity provider — so matching on email
// alone is spoofable. The trustworthy signal is a Firebase **custom claim**
// (`admin: true`), which only the server can set via the Admin SDK and which is
// embedded in the verified session cookie. Email is kept ONLY as a bootstrap
// fallback so the first owner can reach the admin page and grant the claim.
//
// Grant the claim with: `node scripts/admin/set-admin.mjs <email-or-uid>`

export const OWNER_EMAIL = "avazbeksj@gmail.com";

/** Cosmetic, email-based check — for client UI (e.g. showing the nav link). */
export function isOwner(email?: string | null): boolean {
  return (email ?? "").toLowerCase() === OWNER_EMAIL;
}

/**
 * Authoritative admin check for the SERVER. Pass the decoded session token from
 * `getUser()`.
 *
 * **The claim is the answer; the email is a bootstrap and is treated as one.**
 * `admin: true` can only have been written by the Admin SDK
 * (`scripts/admin/set-admin.mjs`) and rides in the cryptographically verified session
 * cookie, so it is proof. The `OWNER_EMAIL` branch exists for exactly one
 * moment — the first owner reaching the admin page to grant that claim — and it
 * is the weaker of the two, because an `email` on a token is only as good as
 * the provider that put it there. Custom-token logins (Telegram) carry no email
 * at all, and an unverified one is a claim about an address, not possession of
 * it. So the fallback now also demands `email_verified`: an identity provider
 * has to have stood behind the address before it opens anything.
 *
 * Adding a second address here would be the wrong way to add a second admin —
 * it would widen the spoofable branch instead of using the provable one. Grant
 * the claim: `node scripts/admin/set-admin.mjs <email-or-uid>`.
 */
export function isAdminUser(
  user?: { admin?: unknown; email?: string | null; email_verified?: unknown } | null,
): boolean {
  if (!user) return false;
  if (user.admin === true) return true;
  return user.email_verified === true && isOwner(user.email);
}
