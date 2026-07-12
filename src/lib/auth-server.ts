import { cache } from "react";
import { adminAuth } from "@/lib/firebase/admin";
import { cookies } from "next/headers";

/**
 * Validates the __session cookie and returns the decoded Firebase user.
 * Designed to be used in Server Components and API Routes.
 *
 * By default the cookie is verified cryptographically only — an offline check
 * with no network round-trip. Pass `{ checkRevoked: true }` on sensitive
 * routes (payments, admin, account changes): that adds a call to the Firebase
 * Auth backend so sessions revoked before their natural expiry are rejected.
 * Doing that on every routine read doubles auth latency for no benefit.
 *
 * Deduped per request via React `cache()` (primitive key so default-arg
 * object literals don't defeat the cache).
 */
const getUserCached = cache(async (checkRevoked: boolean) => {
  const cookieStore = await cookies();
  const sessionCookie = cookieStore.get("__session")?.value;
  if (!sessionCookie) return null;

  try {
    return await adminAuth.verifySessionCookie(sessionCookie, checkRevoked);
  } catch {
    return null;
  }
});

export async function getUser(opts: { checkRevoked?: boolean } = {}) {
  return getUserCached(opts.checkRevoked ?? false);
}
