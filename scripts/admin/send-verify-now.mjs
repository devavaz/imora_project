/**
 * One-shot: generate a Firebase verification link and send it via Resend.
 *   node --env-file=.env --env-file=.env.local scripts/admin/send-verify-now.mjs email@example.com
 */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);

function loadEnv(file) {
  try {
    const raw = readFileSync(resolve(process.cwd(), file), "utf-8");
    for (const line of raw.split("\n")) {
      const t = line.trim();
      if (!t || t.startsWith("#")) continue;
      const i = t.indexOf("=");
      if (i === -1) continue;
      const k = t.slice(0, i).trim();
      let v = t.slice(i + 1).trim();
      if (
        (v.startsWith('"') && v.endsWith('"')) ||
        (v.startsWith("'") && v.endsWith("'"))
      ) {
        v = v.slice(1, -1);
      }
      if (process.env[k] === undefined) process.env[k] = v;
    }
  } catch {
    /* ignore */
  }
}
loadEnv(".env");
loadEnv(".env.local");

const email = (process.argv[2] || "").trim().toLowerCase();
if (!email.includes("@")) {
  console.error("Usage: node scripts/admin/send-verify-now.mjs user@email.com");
  process.exit(1);
}

const admin = require("firebase-admin");
if (!admin.apps.length) {
  admin.initializeApp({
    credential: admin.credential.cert({
      projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
      clientEmail: process.env.FIREBASE_CLIENT_EMAIL,
      privateKey: process.env.FIREBASE_PRIVATE_KEY.replace(/\\n/g, "\n"),
    }),
  });
}

const origin = (process.env.NEXT_PUBLIC_APP_URL || "https://imora.uz").trim();
const user = await admin.auth().getUserByEmail(email);
console.log("uid", user.uid);
console.log("verified", user.emailVerified);
if (user.emailVerified) {
  console.log("Already verified — nothing to send.");
  process.exit(0);
}

const firebaseLink = await admin.auth().generateEmailVerificationLink(email, {
  url: `${origin.replace(/\/$/, "")}/home`,
});
const { sendVerificationEmail } = await import("../../src/lib/email.ts");
await sendVerificationEmail(firebaseLink, email, user.displayName || undefined, origin);
console.log("sent via Resend to", email, "origin", origin);
