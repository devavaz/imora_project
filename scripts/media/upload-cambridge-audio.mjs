/**
 * Upload Cambridge listening audio (public/cambridge/**.mp3) to Firebase Storage.
 *
 * Files are stored under the same key as their path, minus the leading slash —
 * e.g. public/cambridge/cambridge-19/test-1/listening-section-1.mp3
 *   →  key "cambridge/cambridge-19/test-1/listening-section-1.mp3"
 * which is exactly what /api/cambridge-audio signs. Idempotent: re-running
 * re-uploads (overwrites) the same keys.
 *
 * Run:
 *   node scripts/media/upload-cambridge-audio.mjs
 *   node scripts/media/upload-cambridge-audio.mjs --dry-run
 *   node scripts/media/upload-cambridge-audio.mjs --skip-existing
 */

import { readFileSync, readdirSync, statSync } from "node:fs";
import { resolve, join, relative } from "node:path";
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

const dryRun = process.argv.includes("--dry-run");
const skipExisting = process.argv.includes("--skip-existing");

// ── admin init ──────────────────────────────────────────────────────────────
const projectId = process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID;
const clientEmail = process.env.FIREBASE_CLIENT_EMAIL;
const privateKey = process.env.FIREBASE_PRIVATE_KEY?.replace(/\\n/g, "\n");
const bucketName = process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET;
if (!projectId || !clientEmail || !privateKey || !bucketName) {
  console.error(
    "✗ Missing env vars. Need NEXT_PUBLIC_FIREBASE_PROJECT_ID, FIREBASE_CLIENT_EMAIL, FIREBASE_PRIVATE_KEY, NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET."
  );
  process.exit(1);
}
if (!admin.apps.length) {
  admin.initializeApp({
    credential: admin.credential.cert({ projectId, clientEmail, privateKey }),
    storageBucket: bucketName,
  });
}
const bucket = admin.storage().bucket();

// ── collect .mp3 files under public/cambridge ───────────────────────────────
const ROOT = process.cwd();
const PUBLIC = join(ROOT, "public");
const AUDIO_ROOT = join(PUBLIC, "cambridge");

function walk(dir) {
  const out = [];
  let entries;
  try {
    entries = readdirSync(dir);
  } catch {
    return out;
  }
  for (const name of entries) {
    const full = join(dir, name);
    const st = statSync(full);
    if (st.isDirectory()) out.push(...walk(full));
    else if (/\.mp3$/i.test(name)) out.push(full);
  }
  return out;
}

const files = walk(AUDIO_ROOT);
if (files.length === 0) {
  console.error(`✗ No .mp3 files found under ${AUDIO_ROOT}`);
  process.exit(1);
}

console.log(
  `${dryRun ? "DRY-RUN " : ""}Uploading ${files.length} audio file(s) → bucket "${bucketName}"\n`
);

let done = 0;
let skipped = 0;
let bytes = 0;

for (const full of files) {
  // key = path relative to public/, forward slashes, no leading slash
  const key = relative(PUBLIC, full).split("\\").join("/");
  const size = statSync(full).size;

  if (skipExisting && !dryRun) {
    const [exists] = await bucket.file(key).exists();
    if (exists) {
      skipped++;
      console.log(`  ⏭  ${key} (exists)`);
      continue;
    }
  }

  if (dryRun) {
    console.log(`  · ${key} (${(size / 1e6).toFixed(1)} MB)`);
    done++;
    bytes += size;
    continue;
  }

  await bucket.upload(full, {
    destination: key,
    metadata: { contentType: "audio/mpeg", cacheControl: "public, max-age=31536000, immutable" },
  });
  done++;
  bytes += size;
  console.log(`  ✓ ${key} (${(size / 1e6).toFixed(1)} MB)`);
}

console.log(
  `\n${dryRun ? "Would upload" : "Uploaded"} ${done} file(s)` +
    (skipped ? `, skipped ${skipped}` : "") +
    ` · ${(bytes / 1e6).toFixed(1)} MB total`
);
process.exit(0);
