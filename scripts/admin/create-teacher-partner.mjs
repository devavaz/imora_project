#!/usr/bin/env node
// Create (or update) a teacher referral partner + code.
//
//   node scripts/admin/create-teacher-partner.mjs <email-or-uid> --code=DILNOZA
//   node scripts/admin/create-teacher-partner.mjs <email-or-uid> --code=GET9-PRO --tier=mentor
//   node scripts/admin/create-teacher-partner.mjs <email-or-uid> --code=DILNOZA --force
//
// Writes:
//   teacher_partners/{uid}
//   referral_codes/{CODE}
//   profiles/{uid}.isTeacherPartner + teacherPartnerCode

import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import admin from "firebase-admin";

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
    /* optional */
  }
}
loadEnv(".env");
loadEnv(".env.local");

const TIER_DEFAULTS = {
  tutor: { commissionPct: 20, discountPct: 10 },
  mentor: { commissionPct: 25, discountPct: 15 },
  studio: { commissionPct: 30, discountPct: 15 },
};

function arg(name) {
  const prefix = `--${name}=`;
  const hit = process.argv.find((a) => a.startsWith(prefix));
  return hit ? hit.slice(prefix.length) : null;
}

function normalizeCode(raw) {
  return String(raw || "")
    .trim()
    .toUpperCase()
    .replace(/\s+/g, "")
    .replace(/[^A-Z0-9-]/g, "");
}

const target = process.argv[2];
const codeRaw = arg("code");
const tierRaw = (arg("tier") || "tutor").toLowerCase();
const force = process.argv.includes("--force");
const displayNameArg = arg("name");

if (!target || target.startsWith("--") || !codeRaw) {
  console.error(
    "Usage: node scripts/admin/create-teacher-partner.mjs <email-or-uid> --code=CODE [--tier=tutor|mentor|studio] [--name=Display] [--force]",
  );
  process.exit(1);
}

if (!["tutor", "mentor", "studio"].includes(tierRaw)) {
  console.error("✗ tier must be tutor | mentor | studio");
  process.exit(1);
}

const code = normalizeCode(codeRaw);
if (code.length < 3 || code.length > 20) {
  console.error("✗ code must be 3–20 chars (A–Z, 0–9, hyphen)");
  process.exit(1);
}

const projectId = process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID;
const clientEmail = process.env.FIREBASE_CLIENT_EMAIL;
const privateKey = process.env.FIREBASE_PRIVATE_KEY?.replace(/\\n/g, "\n");
if (!projectId || !clientEmail || !privateKey) {
  console.error(
    "✗ Missing Firebase admin env (NEXT_PUBLIC_FIREBASE_PROJECT_ID, FIREBASE_CLIENT_EMAIL, FIREBASE_PRIVATE_KEY).",
  );
  process.exit(1);
}

if (!admin.apps.length) {
  admin.initializeApp({
    credential: admin.credential.cert({ projectId, clientEmail, privateKey }),
  });
}

const auth = admin.auth();
const db = admin.firestore();

const userRecord = target.includes("@")
  ? await auth.getUserByEmail(target)
  : await auth.getUser(target);

const uid = userRecord.uid;
const displayName =
  displayNameArg?.trim() ||
  userRecord.displayName ||
  userRecord.email?.split("@")[0] ||
  "Teacher";

const defaults = TIER_DEFAULTS[tierRaw];
const now = new Date().toISOString();

const codeRef = db.collection("referral_codes").doc(code);
const codeSnap = await codeRef.get();
if (codeSnap.exists) {
  const owner = codeSnap.data()?.teacherUid;
  if (owner && owner !== uid && !force) {
    console.error(
      `✗ Code ${code} already owned by ${owner}. Pass --force to reassign.`,
    );
    process.exit(1);
  }
}

const partnerRef = db.collection("teacher_partners").doc(uid);
const partnerSnap = await partnerRef.get();
const prev = partnerSnap.exists ? partnerSnap.data() : null;

if (prev?.code && prev.code !== code) {
  const oldRef = db.collection("referral_codes").doc(prev.code);
  const oldSnap = await oldRef.get();
  if (oldSnap.exists && oldSnap.data()?.teacherUid === uid) {
    await oldRef.delete();
    console.log(`  removed old code mapping ${prev.code}`);
  }
}

const partner = {
  uid,
  code,
  tier: tierRaw,
  commissionPct: defaults.commissionPct,
  discountPct: defaults.discountPct,
  status: "active",
  displayName,
  createdAt: prev?.createdAt ?? now,
  updatedAt: now,
};

const codeDoc = {
  code,
  teacherUid: uid,
  discountPct: partner.discountPct,
  commissionPct: partner.commissionPct,
  tier: partner.tier,
  status: "active",
  displayName,
  updatedAt: now,
};

const batch = db.batch();
batch.set(partnerRef, partner, { merge: true });
batch.set(codeRef, codeDoc);
batch.set(
  db.collection("profiles").doc(uid),
  {
    isTeacherPartner: true,
    teacherPartnerCode: code,
  },
  { merge: true },
);
await batch.commit();

const appUrl = process.env.NEXT_PUBLIC_APP_URL || "https://imora.uz";
console.log(`✓ Teacher partner ready`);
console.log(`  uid:       ${uid}`);
console.log(`  email:     ${userRecord.email ?? "(none)"}`);
console.log(`  name:      ${displayName}`);
console.log(`  tier:      ${tierRaw} (${defaults.commissionPct}% / students −${defaults.discountPct}%)`);
console.log(`  code:      ${code}`);
console.log(`  share:     ${appUrl}/pricing?ref=${code}`);
console.log(`  dashboard: ${appUrl}/teacher`);
process.exit(0);
