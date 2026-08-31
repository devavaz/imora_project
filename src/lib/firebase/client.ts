import { initializeApp, getApps, getApp } from "firebase/app";
import { getAuth } from "firebase/auth";

/**
 * authDomain is the host Firebase opens for the Google popup/redirect
 * (`/__/auth/handler`). It is where the *helper* lives, not where the app runs
 * — localhost opens this same host, so a broken value breaks dev and prod
 * alike.
 *
 * `www.imora.uz` serves the helper: next.config.ts rewrites `/__/auth/*` to
 * `ielts-fc87f.firebaseapp.com` (Firebase's recommended reverse proxy), which
 * keeps the popup on the app's own domain and same-origin under CSP. It does
 * not need to be a Firebase Hosting domain — the proxy is the whole point.
 *
 * Use the www host, not the apex: `imora.uz/__/auth/handler` 308s to www, and
 * the popup posts its result back under an exact-origin check, so that hop
 * fails sign-in silently.
 *
 * The fallback must stay a host that actually answers. It was once
 * `auth.imora.uz`, which pointed at Vercel with no project bound to it — every
 * environment missing the env var 404'd on the handler and Google sign-in died
 * with `auth/internal-error`.
 */
function resolveAuthDomain(): string {
  const envDomain = (process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN || "").trim();
  // `auth.imora.uz` was a Firebase Hosting experiment — Google's popup then
  // showed that subdomain. `imora.uz` 308s to www and the helper's origin
  // check fails. Always serve the helper on www.
  if (!envDomain || envDomain === "auth.imora.uz" || envDomain === "imora.uz") {
    return "www.imora.uz";
  }
  return envDomain;
}

const firebaseConfig = {
  apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY,
  authDomain: resolveAuthDomain(),
  projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
  storageBucket: process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID,
  appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID,
};

// Initialize Firebase only if it hasn't been initialized already (important for Next.js hot reloading)
const app = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);
const auth = getAuth(app);

export { app, auth };
