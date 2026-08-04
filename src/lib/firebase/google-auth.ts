/**
 * Google sign-in via Firebase Auth.
 *
 * Firebase always uses /__/auth/handler (auth.imora.uz in prod) — not a custom
 * /auth/google/callback like some apps. We still match the usual Google UX with
 * prompt=select_account so users always pick an account.
 */

import {
  GoogleAuthProvider,
  signInWithPopup,
  signInWithRedirect,
  getRedirectResult,
  type UserCredential,
} from "firebase/auth";
import { auth } from "@/lib/firebase/client";

export function createGoogleProvider(): GoogleAuthProvider {
  const provider = new GoogleAuthProvider();
  // Same as accounts.google.com/...&prompt=select_account — shows account chooser
  provider.setCustomParameters({ prompt: "select_account" });
  provider.addScope("email");
  provider.addScope("profile");
  return provider;
}

/** Prefer popup; fall back to full-page redirect (cleaner on mobile / blocked popups). */
export async function signInWithGoogle(): Promise<UserCredential | null> {
  const provider = createGoogleProvider();

  try {
    return await signInWithPopup(auth, provider);
  } catch (err) {
    const code = (err as { code?: string }).code;
    // User closed the window — not an error.
    if (code === "auth/popup-closed-by-user" || code === "auth/cancelled-popup-request") {
      return null;
    }
    // Popup blocked / not supported / helper iframe failed under CSP → redirect.
    // auth/internal-error is often a cross-origin authDomain + frame-src issue;
    // full-page redirect is more reliable when the popup path is broken.
    if (
      code === "auth/popup-blocked" ||
      code === "auth/operation-not-supported-in-this-environment" ||
      code === "auth/internal-error"
    ) {
      try {
        await signInWithRedirect(auth, provider);
        return null; // page navigates away
      } catch (redirectErr) {
        // Prefer the original popup error if redirect also fails.
        throw redirectErr ?? err;
      }
    }
    throw err;
  }
}

/** Call once on app load to finish a redirect-based Google sign-in. */
export async function completeGoogleRedirect(): Promise<UserCredential | null> {
  try {
    return await getRedirectResult(auth);
  } catch {
    return null;
  }
}
