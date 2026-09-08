#!/usr/bin/env node
/**
 * Migrate admin image overrides from Firebase Storage → Cloudflare R2.
 *
 * Reads Firestore `cambridge_assets`, downloads any Firebase (or remote) file,
 * uploads to R2 under `cambridge/overrides/{slot}.{ext}`, updates the doc with
 * the public R2 URL, and optionally deletes the old Firebase object.
 *
 *   node scripts/media/migrate-asset-overrides-to-r2.mjs           # migrate
 *   node scripts/media/migrate-asset-overrides-to-r2.mjs --dry-run
 *   node scripts/media/migrate-asset-overrides-to-r2.mjs --keep-firebase  # don't delete FB objects
 *   node scripts/media/migrate-asset-overrides-to-r2.mjs --force          # re-upload even if already R2
 */

import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { createRequire } from "node:module";
import { S3Client, PutObjectCommand } from "@aws-sdk/client-s3";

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
      // Unescape \n in private keys
      v = v.replace(/\\n/g, "\n");
      if (process.env[k] === undefined) process.env[k] = v;
    }
  } catch {
    /* missing file ok */
  }
}
loadEnv(".env");
loadEnv(".env.local");

const dryRun = process.argv.includes("--dry-run");
const keepFirebase = process.argv.includes("--keep-firebase");
const force = process.argv.includes("--force");

const {
  R2_ACCOUNT_ID,
  R2_ACCESS_KEY_ID,
  R2_SECRET_ACCESS_KEY,
  R2_BUCKET,
  NEXT_PUBLIC_R2_PUBLIC_URL,
  NEXT_PUBLIC_FIREBASE_PROJECT_ID,
  FIREBASE_CLIENT_EMAIL,
  FIREBASE_PRIVATE_KEY,
} = process.env;

const R2_PUBLIC = (NEXT_PUBLIC_R2_PUBLIC_URL ?? "").replace(/\/+$/, "");

function die(msg) {
  console.error("✗", msg);
  process.exit(1);
}

if (!R2_ACCOUNT_ID || !R2_ACCESS_KEY_ID || !R2_SECRET_ACCESS_KEY || !R2_BUCKET) {
  die("Missing R2 env: R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, R2_BUCKET");
}
if (!R2_PUBLIC) die("Missing NEXT_PUBLIC_R2_PUBLIC_URL");
if (!NEXT_PUBLIC_FIREBASE_PROJECT_ID || !FIREBASE_CLIENT_EMAIL || !FIREBASE_PRIVATE_KEY) {
  die("Missing Firebase Admin env: NEXT_PUBLIC_FIREBASE_PROJECT_ID, FIREBASE_CLIENT_EMAIL, FIREBASE_PRIVATE_KEY");
}

const r2 = new S3Client({
  region: "auto",
  endpoint: `https://${R2_ACCOUNT_ID}.r2.cloudflarestorage.com`,
  credentials: {
    accessKeyId: R2_ACCESS_KEY_ID,
    secretAccessKey: R2_SECRET_ACCESS_KEY,
  },
});

// firebase-admin
const admin = require("firebase-admin");
if (!admin.apps.length) {
  admin.initializeApp({
    credential: admin.credential.cert({
      projectId: NEXT_PUBLIC_FIREBASE_PROJECT_ID,
      clientEmail: FIREBASE_CLIENT_EMAIL,
      privateKey: FIREBASE_PRIVATE_KEY,
    }),
    storageBucket:
      process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET ||
      `${NEXT_PUBLIC_FIREBASE_PROJECT_ID}.appspot.com`,
  });
}
const db = admin.firestore();
const bucket = admin.storage().bucket();

function isAlreadyR2(doc) {
  if (doc.storage === "r2") return true;
  if (doc.url && R2_PUBLIC && doc.url.startsWith(R2_PUBLIC)) return true;
  if (doc.url && /\.r2\.dev\//i.test(doc.url)) return true;
  return false;
}

function isFirebase(doc) {
  if (doc.storage === "firebase") return true;
  if (doc.url?.includes("firebasestorage.googleapis.com")) return true;
  return false;
}

function extFromContentType(ct, url, path) {
  const s = `${ct || ""} ${url || ""} ${path || ""}`.toLowerCase();
  if (s.includes("png") || s.endsWith(".png")) return "png";
  if (s.includes("webp") || s.endsWith(".webp")) return "webp";
  if (s.includes("svg") || s.endsWith(".svg")) return "svg";
  if (s.includes("jpeg") || s.includes("jpg") || s.endsWith(".jpg") || s.endsWith(".jpeg"))
    return "jpg";
  return "png";
}

async function downloadFirebase(path) {
  const file = bucket.file(path);
  const [buf] = await file.download();
  let contentType = "image/png";
  try {
    const [meta] = await file.getMetadata();
    if (meta?.contentType) contentType = meta.contentType;
  } catch {
    /* ignore */
  }
  return { buffer: buf, contentType };
}

async function downloadUrl(url) {
  // strip cache-bust query for fetch
  const clean = url.split("?")[0];
  const res = await fetch(url.includes("?") ? url : clean);
  if (!res.ok) throw new Error(`HTTP ${res.status} fetching ${clean}`);
  const contentType = res.headers.get("content-type") || "image/png";
  const ab = await res.arrayBuffer();
  return { buffer: Buffer.from(ab), contentType };
}

console.log(
  `${dryRun ? "DRY-RUN " : ""}Migrate cambridge_assets → R2 bucket "${R2_BUCKET}"\n` +
    `Public base: ${R2_PUBLIC}\n` +
    `keep-firebase=${keepFirebase} force=${force}\n`,
);

const snap = await db.collection("cambridge_assets").get();
if (snap.empty) {
  console.log("No documents in cambridge_assets. Nothing to migrate.");
  process.exit(0);
}

let migrated = 0;
let skipped = 0;
let failed = 0;

for (const doc of snap.docs) {
  const slot = doc.id;
  const data = doc.data() || {};
  const label = slot.slice(0, 72);

  try {
    if (isAlreadyR2(data) && !force) {
      console.log(`· skip (already R2)  ${label}`);
      skipped++;
      continue;
    }

    let buffer;
    let contentType;

    if (data.path && isFirebase(data)) {
      console.log(`↓ firebase path     ${label}`);
      if (!dryRun) {
        ({ buffer, contentType } = await downloadFirebase(data.path));
      }
    } else if (data.url) {
      console.log(`↓ url               ${label}`);
      if (!dryRun) {
        ({ buffer, contentType } = await downloadUrl(data.url));
      }
    } else {
      console.log(`· skip (no path/url) ${label}`);
      skipped++;
      continue;
    }

    const ext = extFromContentType(contentType, data.url, data.path);
    const key = `cambridge/overrides/${slot}.${ext}`;
    const url = `${R2_PUBLIC}/${key}?v=${Date.now()}`;

    if (dryRun) {
      console.log(`  would upload → ${key}`);
      migrated++;
      continue;
    }

    await r2.send(
      new PutObjectCommand({
        Bucket: R2_BUCKET,
        Key: key,
        Body: buffer,
        ContentType: contentType || `image/${ext}`,
        CacheControl: "public, max-age=3600",
      }),
    );

    const override = {
      url,
      path: key,
      updatedAt: new Date().toISOString(),
      storage: "r2",
    };
    await db.collection("cambridge_assets").doc(slot).set(override);

    if (!keepFirebase && data.path && isFirebase(data) && data.path !== key) {
      try {
        await bucket.file(data.path).delete();
        console.log(`  deleted firebase  ${data.path}`);
      } catch (e) {
        console.log(`  (firebase delete skipped: ${e.message})`);
      }
    }

    console.log(`✓ migrated          ${label} → ${key} (${buffer.length} bytes)`);
    migrated++;
  } catch (e) {
    console.error(`✗ failed            ${label}: ${e.message}`);
    failed++;
  }
}

console.log(
  `\nDone. migrated=${migrated} skipped=${skipped} failed=${failed}` +
    (dryRun ? " (dry-run)" : ""),
);
process.exit(failed ? 1 : 0);
