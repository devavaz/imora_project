"use client";

// Client-side session cookie helpers.
//
// Minting the __session cookie (`POST /api/auth/session`) calls Firebase's
// createSessionCookie API server-side — a real network round-trip — and used
// to run on every page load via onIdTokenChanged. The cookie lives 5 days, so
// we stamp localStorage after a successful mint and skip re-minting while the
// stamp is fresh. `fetchWithSessionRetry` heals the rare case where the stamp
// is fresh but the cookie is gone (user cleared cookies): one re-mint + retry.

import type { User } from "firebase/auth";

const STAMP_PREFIX = "imora.sessionMint.";
// Re-mint daily; the cookie itself lasts 5 days, so this keeps a wide margin.
const REMINT_AFTER_MS = 20 * 60 * 60 * 1000;

export function hasFreshSessionStamp(uid: string): boolean {
  try {
    const at = Number(localStorage.getItem(STAMP_PREFIX + uid));
    return at > 0 && Date.now() - at < REMINT_AFTER_MS;
  } catch {
    return false;
  }
}

/**
 * Whether this browser may still be holding a `__session` cookie, without
 * forgetting anything: true when a stamp exists, and true when storage cannot
 * be read at all (private mode), where nothing can be ruled out. The
 * non-destructive half of `clearSessionStamps`, so the caller can check
 * first, DELETE the server session, and clear only once that succeeded — a
 * stamp cleared before a DELETE that then fails leaves the cookie alive for
 * days with nothing left to trigger a retry.
 */
export function hasAnySessionStamp(): boolean {
  try {
    for (let i = localStorage.length - 1; i >= 0; i--) {
      if (localStorage.key(i)?.startsWith(STAMP_PREFIX)) return true;
    }
    return false;
  } catch {
    return true;
  }
}

/**
 * Forget every minted-session stamp. Returns whether this browser may still be
 * holding a `__session` cookie: true when a stamp was found, and true when
 * storage could not be read at all (private mode), where nothing was ever
 * stamped and so nothing can be ruled out.
 */
export function clearSessionStamps(): boolean {
  try {
    let had = false;
    for (let i = localStorage.length - 1; i >= 0; i--) {
      const key = localStorage.key(i);
      if (key?.startsWith(STAMP_PREFIX)) {
        localStorage.removeItem(key);
        had = true;
      }
    }
    return had;
  } catch {
    return true;
  }
}

/**
 * Exchange the Firebase ID token for the HttpOnly __session cookie.
 * @param forceRefresh — force a new ID token (picks up admin claim changes).
 */
export async function mintSessionCookie(
  user: User,
  opts?: { forceRefresh?: boolean },
): Promise<boolean> {
  try {
    const idToken = await user.getIdToken(opts?.forceRefresh === true);
    const res = await fetch("/api/auth/session", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "same-origin",
      body: JSON.stringify({ idToken }),
    });
    if (res.ok) {
      try {
        localStorage.setItem(STAMP_PREFIX + user.uid, String(Date.now()));
      } catch {}
    }
    return res.ok;
  } catch {
    return false;
  }
}

/**
 * Make sure the HttpOnly __session cookie exists before a privileged action
 * (admin image upload, etc.). The UI can show as "admin" from client Firebase
 * state while the cookie is missing (stamp still "fresh" after cookie clear).
 *
 * - forceRefresh: true → always mint (admin mutations; ignore stamp)
 * - forceRefresh: false → mint only if stamp is missing/stale
 *
 * Returns false when signed out or mint fails.
 */
export async function ensureSessionCookie(opts?: {
  forceRefresh?: boolean;
}): Promise<boolean> {
  const { auth } = await import("@/lib/firebase/client");
  const user = auth.currentUser;
  if (!user) return false;
  if (opts?.forceRefresh) {
    return mintSessionCookie(user, { forceRefresh: true });
  }
  if (hasFreshSessionStamp(user.uid)) return true;
  return mintSessionCookie(user, { forceRefresh: false });
}

/**
 * fetch() that recovers from a missing/expired session cookie: on 401, re-mint
 * from the signed-in Firebase user and retry once.
 */
export async function fetchWithSessionRetry(
  input: RequestInfo | URL,
  init?: RequestInit,
): Promise<Response> {
  const withCreds: RequestInit = { credentials: "same-origin", ...init };
  let res = await fetch(input, withCreds);
  if (res.status === 401) {
    const { auth } = await import("@/lib/firebase/client");
    const user = auth.currentUser;
    if (user && (await mintSessionCookie(user, { forceRefresh: true }))) {
      res = await fetch(input, withCreds);
    }
  }
  return res;
}
