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

const STAMP_PREFIX = "get9.sessionMint.";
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

export function clearSessionStamps(): void {
  try {
    for (let i = localStorage.length - 1; i >= 0; i--) {
      const key = localStorage.key(i);
      if (key?.startsWith(STAMP_PREFIX)) localStorage.removeItem(key);
    }
  } catch {}
}

/** Exchange the Firebase ID token for the HttpOnly __session cookie. */
export async function mintSessionCookie(user: User): Promise<boolean> {
  try {
    const idToken = await user.getIdToken();
    const res = await fetch("/api/auth/session", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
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
 * fetch() that recovers from a missing/expired session cookie: on 401, re-mint
 * from the signed-in Firebase user and retry once.
 */
export async function fetchWithSessionRetry(
  input: RequestInfo | URL,
  init?: RequestInit,
): Promise<Response> {
  let res = await fetch(input, init);
  if (res.status === 401) {
    const { auth } = await import("@/lib/firebase/client");
    const user = auth.currentUser;
    if (user && (await mintSessionCookie(user))) {
      res = await fetch(input, init);
    }
  }
  return res;
}
