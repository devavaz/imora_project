/**
 * Seed a single, long-lived login code for manual/browser testing.
 *   npx tsx scripts/seed-login-code.ts          # seeds 246810, valid 10 min
 *   npx tsx scripts/seed-login-code.ts 135790    # custom code
 */
import { loadEnvConfig } from "@next/env";
import * as admin from "firebase-admin";

loadEnvConfig(process.cwd());

admin.initializeApp({
  credential: admin.credential.cert({
    projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
    clientEmail: process.env.FIREBASE_CLIENT_EMAIL,
    privateKey: process.env.FIREBASE_PRIVATE_KEY?.replace(/\\n/g, "\n"),
  }),
});

const code = (process.argv[2] || "246810").replace(/\D/g, "").slice(0, 6).padStart(6, "0");

async function main() {
  const expiresAt = Date.now() + 10 * 60_000;
  await admin.firestore().collection("loginCodes").doc(code).set({
    telegramId: "900000777",
    firstName: "Browser",
    lastName: "Test",
    username: "browsertest",
    photoUrl: null,
    expiresAt,
    ttlAt: admin.firestore.Timestamp.fromMillis(expiresAt),
    consumed: false,
  });
  console.log(`✓ seeded code ${code} (valid 10 min) for telegram:900000777`);
  process.exit(0);
}
main().catch((e) => { console.error(e); process.exit(1); });
