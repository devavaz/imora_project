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

/**
 * During `next build`, Next imports API route modules to collect page data.
 * CI (and local builds without .env) often lack Admin secrets — only the
 * public NEXT_PUBLIC_* keys are set. Initialize lazily on first use so
 * module import does not crash the build; still throw hard on real requests
 * when credentials are missing.
 */
function ensureAdminApp(): void {
  if (admin.apps.length) return;

  const projectId = process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID;
  const clientEmail = process.env.FIREBASE_CLIENT_EMAIL;
  const privateKeyRaw = process.env.FIREBASE_PRIVATE_KEY;
  const missing =
    !projectId
      ? "NEXT_PUBLIC_FIREBASE_PROJECT_ID"
      : !clientEmail
        ? "FIREBASE_CLIENT_EMAIL"
        : !privateKeyRaw
          ? "FIREBASE_PRIVATE_KEY"
          : null;

  if (missing) {
    const building =
      process.env.NEXT_PHASE === "phase-production-build" ||
      process.env.npm_lifecycle_event === "build";
    if (building) {
      // Leave uninitialized; first real call will throw with requireEnv.
      return;
    }
    throw new Error(
      `Firebase Admin SDK: missing required env var ${missing}. ` +
        "Set it in .env.local (dev) or the hosting platform's env config (prod).",
    );
  }

  admin.initializeApp({
    credential: admin.credential.cert({
      projectId: projectId!,
      clientEmail: clientEmail!,
      privateKey: privateKeyRaw!.replace(/\\n/g, "\n"),
    }),
    // Enables the default Storage bucket so `admin.storage().bucket()` and V4
    // signed URLs work (used to serve gated Cambridge listening audio).
    storageBucket: process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET,
  });
}

function getAuth(): admin.auth.Auth {
  ensureAdminApp();
  if (!admin.apps.length) {
    // Surface the first missing secret clearly (post-build / runtime).
    requireEnv("NEXT_PUBLIC_FIREBASE_PROJECT_ID");
    requireEnv("FIREBASE_CLIENT_EMAIL");
    requireEnv("FIREBASE_PRIVATE_KEY");
  }
  return admin.auth();
}

function getDb(): admin.firestore.Firestore {
  ensureAdminApp();
  if (!admin.apps.length) {
    requireEnv("NEXT_PUBLIC_FIREBASE_PROJECT_ID");
    requireEnv("FIREBASE_CLIENT_EMAIL");
    requireEnv("FIREBASE_PRIVATE_KEY");
  }
  return admin.firestore();
}

function getStorage(): admin.storage.Storage {
  ensureAdminApp();
  if (!admin.apps.length) {
    requireEnv("NEXT_PUBLIC_FIREBASE_PROJECT_ID");
    requireEnv("FIREBASE_CLIENT_EMAIL");
    requireEnv("FIREBASE_PRIVATE_KEY");
  }
  return admin.storage();
}

// Proxies keep the existing `adminAuth.foo()` call sites working while
// deferring init until a method/property is actually accessed.
export const adminAuth = new Proxy({} as admin.auth.Auth, {
  get(_target, prop, _receiver) {
    const auth = getAuth();
    const value = Reflect.get(auth, prop, auth);
    return typeof value === "function" ? value.bind(auth) : value;
  },
});

export const adminDb = new Proxy({} as admin.firestore.Firestore, {
  get(_target, prop, _receiver) {
    const db = getDb();
    const value = Reflect.get(db, prop, db);
    return typeof value === "function" ? value.bind(db) : value;
  },
});

export const adminStorage = new Proxy({} as admin.storage.Storage, {
  get(_target, prop, _receiver) {
    const storage = getStorage();
    const value = Reflect.get(storage, prop, storage);
    return typeof value === "function" ? value.bind(storage) : value;
  },
});
