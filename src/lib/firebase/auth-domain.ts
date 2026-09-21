/**
 * Host Firebase opens for `/__/auth/handler` (Google popup / redirect).
 *
 * Production: **the app's own host**. Every host this app serves rewrites
 * `/__/auth/*` to Firebase Hosting (next.config.ts), so same-origin is both
 * correct and the only thing that works — the helper sends
 * `X-Frame-Options: SAMEORIGIN`, so a *different* imora host cannot frame it.
 * That is what broke sign-in on beta.imora.uz: this returned `www.imora.uz`
 * for every production host, and www had no deployment behind it at all.
 *
 * The host must still be listed in Firebase Console → Authentication →
 * Settings → Authorized domains, so an unlisted Vercel preview URL fails with
 * `auth/unauthorized-domain`. It failed there before too (cross-origin frame),
 * and `NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN` still overrides for that case.
 *
 * Dev: Firebase Hosting (`*.firebaseapp.com`). `localhost:3000` makes the SDK
 * iframe `https://localhost:3000` (no cert), and a remote imora host cannot be
 * framed from localhost for the same SAMEORIGIN reason.
 */
export const FIREBASE_AUTH_HOSTING = "ielts-fc87f.firebaseapp.com";
export const FIREBASE_AUTH_PUBLIC = "beta.imora.uz";

export function resolveAuthDomain(): string {
  if (process.env.NODE_ENV !== "production") {
    return FIREBASE_AUTH_HOSTING;
  }
  // In the browser the live host is the truth, whatever the build was
  // configured with — beta, www, apex or a preview all serve their own
  // /__/auth/* rewrite. This runs during SSR too, where `window` is undefined;
  // authDomain is never rendered into HTML, so the env fallback below cannot
  // cause a hydration mismatch, and the popup flow is browser-only anyway.
  if (typeof window !== "undefined" && window.location.host) {
    return window.location.host;
  }
  const envDomain = (process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN || "").trim();
  // Known-bad values that have been set here before: `auth.imora.uz` (no
  // deployment) and hosts that 308 elsewhere, which fail the popup's origin
  // check. Reject them rather than bake a broken authDomain into the bundle.
  if (!envDomain || envDomain === "auth.imora.uz") {
    return FIREBASE_AUTH_PUBLIC;
  }
  return envDomain;
}
