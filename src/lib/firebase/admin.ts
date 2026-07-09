import * as admin from "firebase-admin";

// Fail loudly with the exact missing variable names. Swallowing the init
// error just moves the crash to the first admin.auth()/firestore() call
// below, with a far less useful "no app" message.
function requireEnv(name: string): string {
  const value = process.env[name];
  if (!value) {
    throw new Error(
      `Firebase Admin SDK: missing required env var ${name}. ` +
        "Set it in .env.local (dev) or the hosting platform's env config (prod).",
    );
  }
  return value;
}

if (!admin.apps.length) {
  admin.initializeApp({
    credential: admin.credential.cert({
      projectId: requireEnv("NEXT_PUBLIC_FIREBASE_PROJECT_ID"),
      clientEmail: requireEnv("FIREBASE_CLIENT_EMAIL"),
      // Replace escaped newline characters to make sure the private key is parsed correctly
      privateKey: requireEnv("FIREBASE_PRIVATE_KEY").replace(/\\n/g, "\n"),
    }),
    // Enables the default Storage bucket so `admin.storage().bucket()` and V4
    // signed URLs work (used to serve gated Cambridge listening audio).
    storageBucket: process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET,
  });
}

export const adminAuth = admin.auth();
export const adminDb = admin.firestore();
export const adminStorage = admin.storage();
