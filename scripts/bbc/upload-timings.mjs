#!/usr/bin/env node
/**
 * Upload karaoke word-timing JSON to Cloudflare R2.
 *
 * Local path:  src/data/bbc/timings/<id>.json   (authoring cache)
 * R2 key:      bbc/timings/<id>.json            (production source of truth)
 * Public URL:  $NEXT_PUBLIC_R2_PUBLIC_URL/bbc/timings/<id>.json
 *
 * Usage:
 *   npm run bbc:upload-timings
 *   npm run bbc:upload-timings -- --only=p0nsp28m
 *   npm run bbc:upload-timings -- --dry
 *   npm run bbc:upload-timings -- --force   # re-upload even if HEAD says it exists
 */

import { readFileSync, readdirSync, existsSync } from "node:fs";
import { resolve, dirname, join } from "node:path";
import { S3Client, PutObjectCommand, HeadObjectCommand } from "@aws-sdk/client-s3";

const ROOT = resolve(dirname(new URL(import.meta.url).pathname), "../..");
const TIMINGS_DIR = join(ROOT, "src/data/bbc/timings");

function loadEnv(file) {
  try {
    for (const line of readFileSync(resolve(ROOT, file), "utf-8").split("\n")) {
      const t = line.trim();
      if (!t || t.startsWith("#")) continue;
      const i = t.indexOf("=");
      if (i === -1) continue;
      const k = t.slice(0, i).trim();
      let v = t.slice(i + 1).trim();
      if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) {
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

const args = process.argv.slice(2);
const dry = args.includes("--dry");
const force = args.includes("--force");
const only = (args.find((a) => a.startsWith("--only=")) || "").split("=")[1] || "";

const {
  R2_ACCOUNT_ID,
  R2_ACCESS_KEY_ID,
  R2_SECRET_ACCESS_KEY,
  R2_BUCKET,
  NEXT_PUBLIC_R2_PUBLIC_URL,
} = process.env;

if (!R2_ACCOUNT_ID || !R2_ACCESS_KEY_ID || !R2_SECRET_ACCESS_KEY || !R2_BUCKET) {
  console.error(
    "✗ Missing R2 env vars (R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, R2_BUCKET)",
  );
  process.exit(1);
}

const r2 = new S3Client({
  region: "auto",
  endpoint: `https://${R2_ACCOUNT_ID}.r2.cloudflarestorage.com`,
  credentials: {
    accessKeyId: R2_ACCESS_KEY_ID,
    secretAccessKey: R2_SECRET_ACCESS_KEY,
  },
});
const publicBase = (NEXT_PUBLIC_R2_PUBLIC_URL || "").replace(/\/+$/, "");

function objectKey(id) {
  return `bbc/timings/${id}.json`;
}

async function existsOnR2(key) {
  try {
    await r2.send(new HeadObjectCommand({ Bucket: R2_BUCKET, Key: key }));
    return true;
  } catch {
    return false;
  }
}

async function uploadOne(id, filePath) {
  const key = objectKey(id);
  if (!force && (await existsOnR2(key))) {
    console.log(`  ⏭  ${id} already on R2`);
    return "skipped";
  }
  const body = readFileSync(filePath);
  if (dry) {
    console.log(`  (dry) would upload ${key} (${body.length} bytes)`);
    return "dry";
  }
  await r2.send(
    new PutObjectCommand({
      Bucket: R2_BUCKET,
      Key: key,
      Body: body,
      ContentType: "application/json; charset=utf-8",
      CacheControl: "public, max-age=3600",
      ContentLength: body.length,
    }),
  );
  const url = publicBase ? `${publicBase}/${key}` : key;
  console.log(`  ✓ ${id} → ${url}`);
  return "uploaded";
}

if (!existsSync(TIMINGS_DIR)) {
  console.error(`✗ No timings dir at ${TIMINGS_DIR}`);
  process.exit(1);
}

let files = readdirSync(TIMINGS_DIR).filter((f) => f.endsWith(".json"));
if (only) {
  files = files.filter((f) => f === `${only}.json`);
  if (!files.length) {
    console.error(`✗ Local timings not found: ${only}.json`);
    process.exit(1);
  }
}

console.log(`Uploading ${files.length} timing file(s) to R2 (bbc/timings/)…`);
let uploaded = 0;
let skipped = 0;
let failed = 0;

for (const f of files) {
  const id = f.replace(/\.json$/, "");
  if (!/^p[0-9a-z]+$/i.test(id)) {
    console.log(`  ⏭  ${id} (non-programme id)`);
    skipped++;
    continue;
  }
  try {
    const status = await uploadOne(id, join(TIMINGS_DIR, f));
    if (status === "uploaded" || status === "dry") uploaded++;
    else skipped++;
  } catch (err) {
    console.error(`  ✗ ${id}: ${err.message || err}`);
    failed++;
  }
}

console.log(`\nDone. uploaded=${uploaded} skipped=${skipped} failed=${failed}`);
if (failed) process.exit(1);
