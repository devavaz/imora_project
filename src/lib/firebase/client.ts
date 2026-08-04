import { initializeApp, getApps, getApp } from "firebase/app";
import { getAuth } from "firebase/auth";

/**
 * Pick the authDomain Firebase Auth uses for Google popup/redirect helpers.
 *
 * Production uses the Firebase Hosting custom domain `auth.imora.uz`. That
 * domain’s `/__/auth/handler` is registered on the Google OAuth client
 * (…rpd52ihvevc01u7lgh7tmke9cuabqhnt). Using www.imora.uz as authDomain would
 * send redirect_uri=https://www.imora.uz/__/auth/handler, which is not
 * registered → Error 400 redirect_uri_mismatch.
 *
 * Local `next dev` uses the default `*.firebaseapp.com` domain (also
 * registered) because external rewrites for /__/auth are unreliable in dev.
 *
 * CSP must allow framing the auth domain — see next.config.ts `frame-src`.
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
  }

  // Custom Firebase auth host — OAuth redirect URIs already configured there.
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
