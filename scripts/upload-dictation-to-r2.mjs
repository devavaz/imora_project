/**
 * Upload dictation audio files (public/dictation/**) to Cloudflare R2.
 *
 * Keys mirror the local path minus the "public/" prefix, e.g.:
 *   public/dictation/topics/topic-01.mp3  →  dictation/topics/topic-01.mp3
 *
 * Run:
 *   node scripts/upload-dictation-to-r2.mjs              # upload all
 *   node scripts/upload-dictation-to-r2.mjs --dry-run    # list without uploading
 *   node scripts/upload-dictation-to-r2.mjs --skip-existing
 */

import { readFileSync, readdirSync, statSync, createReadStream } from "node:fs";
import { resolve, join, relative, extname } from "node:path";
import {
  S3Client,
  PutObjectCommand,
  HeadObjectCommand,
} from "@aws-sdk/client-s3";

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

const { R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, R2_BUCKET } = process.env;
if (!R2_ACCOUNT_ID || !R2_ACCESS_KEY_ID || !R2_SECRET_ACCESS_KEY || !R2_BUCKET) {
  console.error("✗ Missing R2 env vars: R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, R2_BUCKET");
  process.exit(1);
}

const client = new S3Client({
  region: "auto",
  endpoint: `https://${R2_ACCOUNT_ID}.r2.cloudflarestorage.com`,
  credentials: { accessKeyId: R2_ACCESS_KEY_ID, secretAccessKey: R2_SECRET_ACCESS_KEY },
});

function walk(dir) {
  const out = [];
  let entries;
  try { entries = readdirSync(dir); } catch { return out; }
  for (const name of entries) {
    const full = join(dir, name);
    const st = statSync(full);
    if (st.isDirectory()) out.push(...walk(full));
    else if (extname(name).toLowerCase() === ".mp3") out.push(full);
  }
  return out;
}

const ROOT = process.cwd();
const PUBLIC = join(ROOT, "public");
const ASSET_ROOT = join(PUBLIC, "dictation");

const files = walk(ASSET_ROOT);
if (files.length === 0) {
  console.error(`✗ No .mp3 files found under ${ASSET_ROOT}`);
  process.exit(1);
}

const totalMB = files.reduce((s, f) => s + statSync(f).size, 0) / 1e6;
console.log(`${dryRun ? "DRY-RUN " : ""}Uploading ${files.length} file(s) (${totalMB.toFixed(1)} MB) → R2 bucket "${R2_BUCKET}"\n`);

let done = 0, skipped = 0;

for (const full of files) {
  const key = relative(PUBLIC, full).split("\\").join("/");
  const size = statSync(full).size;

  if (skipExisting && !dryRun) {
    try {
      await client.send(new HeadObjectCommand({ Bucket: R2_BUCKET, Key: key }));
      skipped++;
      console.log(`  ⏭  ${key} (exists)`);
      continue;
    } catch {
      // not found → upload
    }
  }

  if (dryRun) {
    console.log(`  · ${key} (${(size / 1e6).toFixed(1)} MB)`);
    done++;
    continue;
  }

  try {
    await client.send(
      new PutObjectCommand({
        Bucket: R2_BUCKET,
        Key: key,
        Body: createReadStream(full),
        ContentType: "audio/mpeg",
        ContentLength: size,
      })
    );
    done++;
    console.log(`  ✓ ${key} (${(size / 1e6).toFixed(1)} MB)`);
  } catch (err) {
    console.error(`  ✗ ${key}: ${err.message}`);
  }
}

console.log(`\n${dryRun ? "DRY-RUN: " : ""}${done} uploaded, ${skipped} skipped.`);
