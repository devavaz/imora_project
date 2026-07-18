import type { ActionCodeSettings } from "firebase/auth";

/** Public app origin for email action continue URLs (never firebaseapp.com). */
export function appOrigin(): string {
  const raw =
    process.env.NEXT_PUBLIC_APP_URL?.trim() ||
    (typeof window !== "undefined" ? window.location.origin : "https://get9.uz");
  return raw.replace(/\/$/, "") || "https://get9.uz";
}

/**
 * Shared ActionCodeSettings for verification + password reset emails.
 * Links land on our branded handler (`/auth/action`) after Firebase Console
 * is pointed there; `url` is the continue destination after success.
 */
export function authEmailActionSettings(
  continuePath: string = "/home",
): ActionCodeSettings {
  const origin = appOrigin();
  const path = continuePath.startsWith("/") ? continuePath : `/${continuePath}`;
  return {
    url: `${origin}${path}`,
    handleCodeInApp: false,
  };
}
