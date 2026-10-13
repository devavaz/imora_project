import { cache } from "react";
import { adminAuth } from "@/lib/firebase/admin";
import { cookies, headers } from "next/headers";

/**
 * Validates the session and returns the decoded Firebase user.
 * Designed to be used in Server Components and API Routes.
 *
 * The session is a Firebase session cookie, and it arrives one of two ways:
 *
 *   1. the `__session` cookie — the website, always tried first;
 *   2. `Authorization: Bearer <same value>` — the Telegram Mini App, which
 *      runs in a cross-site iframe on Telegram Web/Desktop where a
 *      `SameSite=Lax` cookie is neither stored nor sent. It gets the value in
 *      a response body from `POST /api/auth/telegram/miniapp` and carries it
 *      itself.
 *
 * Both are the same credential checked by the same call, so a route cannot
 * tell them apart and none needed changing. The header does not open a CSRF
 * hole the cookie had closed: a browser attaches a cookie to a request on its
 * own and never an `Authorization` header, so a forged cross-site request
 * cannot carry one.
 *
 * By default the cookie is verified cryptographically only — an offline check
 * with no network round-trip. Pass `{ checkRevoked: true }` on sensitive
 * routes (payments, admin, account changes): that adds a call to the Firebase
 * Auth backend so sessions revoked before their natural expiry are rejected.
 * Doing that on every routine read doubles auth latency for no benefit.
 *
 * The **Bearer path always checks revocation**, deliberately. That token sits
 * in the Mini App's JS-reachable storage for days and is minted off a
 * Telegram link whose Confirm button a stranger can press; "Unlink" (web or
 * `/unlink`) revokes the uid's sessions, and this check is what makes that
 * revocation end the Mini App session instead of leaving it live to expiry.
 * Mini App traffic is a fraction of the site's, so the extra round-trip stays
 * off the hot path.
 *
 * Deduped per request via React `cache()` (primitive key so default-arg
 * object literals don't defeat the cache).
 */
async function verify(session: string, checkRevoked: boolean) {
  try {
    return await adminAuth.verifySessionCookie(session, checkRevoked);
  } catch {
    return null;
  }
}

/**
 * The session a caller put in `Authorization`, or null.
 *
 * Several routes already read this header for something else — a cron or
 * admin secret, or a Firebase *ID* token (`/api/auth/send-verification`) — and
 * some of those also call `getUser()`. A secret is not three dot-separated
 * segments, so it never reaches Firebase; an ID token is, and is refused there
 * on its issuer, offline. Either way the answer is null and that route goes on
 * to its own check, as before.
 */
export function bearerSession(authorization: string | null): string | null {
  const m = /^Bearer\s+(\S+)$/i.exec(authorization?.trim() ?? "");
  return m && m[1].split(".").length === 3 ? m[1] : null;
}

const getUserCached = cache(async (checkRevoked: boolean) => {
  const cookieStore = await cookies();
  const sessionCookie = cookieStore.get("__session")?.value;
  if (sessionCookie) {
    const user = await verify(sessionCookie, checkRevoked);
    if (user) return user;
    // A cookie that no longer verifies falls through: a stale one left in the
    // jar must not lock out a request that also carries a good header.
  }

  const bearer = bearerSession((await headers()).get("authorization"));
  return bearer ? verify(bearer, true) : null;
});

export async function getUser(opts: { checkRevoked?: boolean } = {}) {
  return getUserCached(opts.checkRevoked ?? false);
}
