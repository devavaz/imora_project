import { initializeApp, getApps, getApp } from "firebase/app";
import { getAuth } from "firebase/auth";

/**
 * Pick the authDomain Firebase Auth uses for Google popup/redirect helpers.
 *
 * Why this is not just the env var:
 * - next.config.ts proxies `/__/auth/*` → firebaseapp.com and sets
 *   `frame-src 'self'`. That only works when authDomain is the **same host**
 *   as the page (so the helper iframe is same-origin).
 * - `auth.get9.uz` is a valid Firebase Hosting auth domain, but embedding it
 *   from www.get9.uz is cross-origin and blocked by CSP → `auth/internal-error`
 *   on Google sign-in.
 * - Local `next dev` often does not proxy external rewrites cleanly, so we use
 *   the default `*.firebaseapp.com` auth domain there instead.
 */
function resolveAuthDomain(): string {
  const projectId = process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID || "ielts-fc87f";
  const projectAuthDomain = `${projectId}.firebaseapp.com`;
  const envDomain = (process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN || "").trim();

  if (typeof window !== "undefined") {
    const host = window.location.hostname;

    if (host === "localhost" || host === "127.0.0.1") {
      return projectAuthDomain;
    }

    // Deployed app hosts that serve the /__/auth rewrite (see next.config.ts).
    if (
      host === "www.get9.uz" ||
      host === "get9.uz" ||
      host === "partner.get9.uz"
    ) {
      return host;
    }
  }

  // Prefer same-origin production host over a separate auth.* subdomain when
  // env still points at auth.get9.uz (cross-origin iframes break under CSP).
  if (envDomain === "auth.get9.uz" || envDomain === "www.auth.get9.uz") {
    return "www.get9.uz";
  }

  return envDomain || projectAuthDomain;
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
