/**
 * Host Firebase opens for `/__/auth/handler` (Google popup / redirect).
 *
 * Production: `www.imora.uz`, which reverse-proxies the helper (next.config.ts).
 * Never `auth.imora.uz` (that Vercel host has no deployment) and never the apex
 * (`imora.uz` 308s to www and the popup's origin check fails).
 *
 * Dev: Firebase Hosting (`*.firebaseapp.com`). `localhost:3000` makes the SDK
 * iframe `https://localhost:3000` (no cert); `www.imora.uz` cannot be framed
 * from localhost because the helper sends `X-Frame-Options: SAMEORIGIN`.
 */
export const FIREBASE_AUTH_HOSTING = "ielts-fc87f.firebaseapp.com";
export const FIREBASE_AUTH_PUBLIC = "www.imora.uz";

export function resolveAuthDomain(): string {
  if (process.env.NODE_ENV !== "production") {
    return FIREBASE_AUTH_HOSTING;
  }
  const envDomain = (process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN || "").trim();
  if (!envDomain || envDomain === "auth.imora.uz" || envDomain === "imora.uz") {
    return FIREBASE_AUTH_PUBLIC;
  }
  return envDomain;
}
