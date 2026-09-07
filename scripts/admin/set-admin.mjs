#!/usr/bin/env node
// Grant (or revoke) the `admin: true` Firebase custom claim.
//
//   node scripts/admin/set-admin.mjs <email-or-uid>            # grant admin
//   node scripts/admin/set-admin.mjs <email-or-uid> --revoke   # remove admin
//
// The claim lands in the user's verified session cookie on their next login
// (or token refresh), and isAdminUser() in src/lib/admin.ts trusts it.

import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import admin from "firebase-admin";

// ── env (.env then .env.local, first wins) ──────────────────────────────────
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
      if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) v = v.slice(1, -1);
      if (process.env[k] === undefined) process.env[k] = v;
    }
  } catch {}
}
loadEnv(".env");
loadEnv(".env.local");

const target = process.argv[2];
const revoke = process.argv.includes("--revoke");
if (!target || target.startsWith("--")) {
  console.error("Usage: node scripts/admin/set-admin.mjs <email-or-uid> [--revoke]");
  process.exit(1);
}

const projectId = process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID;
const clientEmail = process.env.FIREBASE_CLIENT_EMAIL;
const privateKey = process.env.FIREBASE_PRIVATE_KEY?.replace(/\\n/g, "\n");
if (!projectId || !clientEmail || !privateKey) {
  console.error("✗ Missing Firebase admin env vars (NEXT_PUBLIC_FIREBASE_PROJECT_ID, FIREBASE_CLIENT_EMAIL, FIREBASE_PRIVATE_KEY).");
  process.exit(1);
}
if (!admin.apps.length) {
  admin.initializeApp({ credential: admin.credential.cert({ projectId, clientEmail, privateKey }) });
}
const auth = admin.auth();

const userRecord = target.includes("@")
  ? await auth.getUserByEmail(target)
  : await auth.getUser(target);

// Preserve any existing claims; only flip `admin`.
const claims = { ...(userRecord.customClaims ?? {}) };
if (revoke) delete claims.admin;
else claims.admin = true;

await auth.setCustomUserClaims(userRecord.uid, claims);

console.log(
  `✓ ${revoke ? "Revoked admin from" : "Granted admin to"} ${userRecord.email ?? userRecord.uid} (uid ${userRecord.uid}).`,
);
console.log("  They must sign out and back in (or refresh their token) for it to take effect.");
process.exit(0);
