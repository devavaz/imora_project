import { initializeApp, getApps, getApp } from "firebase/app";
import { getAuth } from "firebase/auth";

/**
 * authDomain is the host Firebase opens for Google popup/redirect
 * (`/__/auth/handler`). Must be the Firebase Hosting custom domain
 * (`auth.imora.uz`), including on localhost — otherwise the popup shows
 * `*.firebaseapp.com`. Do not use www.imora.uz as authDomain: Google only
 * accepts the Firebase Hosting helper (`https://auth.imora.uz/__/auth/handler`).
 *
 * CSP must allow framing this host — see next.config.ts `frame-src`.
 */
function resolveAuthDomain(): string {
  const envDomain = (process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN || "").trim();
  return envDomain || "auth.imora.uz";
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
