#!/usr/bin/env node
/**
 * Upload tts-free rendered MP3s to R2 and patch episodes.json with the R2 URL.
 * On success, deletes the local public copy and /tmp/tts-free working files.
 *
 *   node scripts/tts/upload-r2.mjs                        # upload all tts-free mp3s
 *   node scripts/tts/upload-r2.mjs s1-bicycle-hire-enquiry-kokoro   # specific id
 *   node scripts/tts/upload-r2.mjs --keep-local …         # upload but keep local files
 */
import { readFileSync, writeFileSync, readdirSync, existsSync, unlinkSync, rmSync } from "node:fs";
import { resolve, join, dirname } from "node:path";
import { S3Client, PutObjectCommand } from "@aws-sdk/client-s3";

const HERE = dirname(new URL(import.meta.url).pathname);
const ROOT = resolve(HERE, "../..");
const PUBLIC_DIR = join(ROOT, "public", "tts-free");
const TMP_DIR = "/tmp/tts-free";
const MANIFEST = join(ROOT, "src", "data", "tts", "episodes.json");

function loadEnv(file) {
  try {
    for (const line of readFileSync(resolve(ROOT, file), "utf-8").split("\n")) {
      const t = line.trim(); if (!t || t.startsWith("#")) continue;
      const i = t.indexOf("="); if (i === -1) continue;
      const k = t.slice(0, i).trim(); let v = t.slice(i + 1).trim();
      if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) v = v.slice(1, -1);
      if (process.env[k] === undefined) process.env[k] = v;
    }
  } catch {}
}
loadEnv(".env"); loadEnv(".env.local");

const { R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, R2_BUCKET, NEXT_PUBLIC_R2_PUBLIC_URL } = process.env;
if (!R2_ACCOUNT_ID || !R2_ACCESS_KEY_ID || !R2_SECRET_ACCESS_KEY || !R2_BUCKET) {
  console.error("✗ Missing R2 env vars (R2_ACCOUNT_ID / R2_ACCESS_KEY_ID / R2_SECRET_ACCESS_KEY / R2_BUCKET)");
  process.exit(1);
}

const r2 = new S3Client({
  region: "auto",
  endpoint: `https://${R2_ACCOUNT_ID}.r2.cloudflarestorage.com`,
  credentials: { accessKeyId: R2_ACCESS_KEY_ID, secretAccessKey: R2_SECRET_ACCESS_KEY },
});
const publicBase = (NEXT_PUBLIC_R2_PUBLIC_URL || "").replace(/\/+$/, "");

// Collect target IDs
const rawArgs = process.argv.slice(2);
const keepLocal = rawArgs.includes("--keep-local");
const targets = rawArgs.filter((a) => a !== "--keep-local");
let ids;
if (targets.length) {
  ids = targets.map((t) => t.replace(/\.mp3$/, ""));
} else {
  ids = existsSync(PUBLIC_DIR)
    ? readdirSync(PUBLIC_DIR)
        .filter((f) => f.endsWith(".mp3"))
        .map((f) => f.replace(/\.mp3$/, ""))
    : [];
}

function removeLocal(id) {
  const publicMp3 = join(PUBLIC_DIR, `${id}.mp3`);
  const tmpMp3 = join(TMP_DIR, `${id}.mp3`);
  const tmpSegDir = join(TMP_DIR, id);
  let removed = 0;
  for (const p of [publicMp3, tmpMp3]) {
    if (existsSync(p)) {
      unlinkSync(p);
      removed++;
    }
  }
  if (existsSync(tmpSegDir)) {
    rmSync(tmpSegDir, { recursive: true, force: true });
    removed++;
  }
  return removed;
}

const manifest = existsSync(MANIFEST) ? JSON.parse(readFileSync(MANIFEST, "utf8")) : [];

for (const id of ids) {
  const mp3 = join(PUBLIC_DIR, `${id}.mp3`);
  if (!existsSync(mp3)) { console.warn(`  skip ${id} — not found in public/tts-free/`); continue; }

  const key = `tts/${id}.mp3`;
  const buf = readFileSync(mp3);
  process.stdout.write(`▸ uploading ${key} (${(buf.length / 1024).toFixed(0)} KB) … `);
  await r2.send(new PutObjectCommand({
    Bucket: R2_BUCKET,
    Key: key,
    Body: buf,
    ContentLength: buf.length,
    ContentType: "audio/mpeg",
    CacheControl: "public, max-age=31536000, immutable",
  }));
  const url = `${publicBase}/${key}`;
  console.log(`✓  ${url}`);

  // Patch manifest
  const idx = manifest.findIndex((e) => e.id === id);
  if (idx >= 0) {
    manifest[idx].audioUrl = url;
    if (manifest[idx].drill?.listening) manifest[idx].drill.listening.audioUrl = url;
  } else {
    console.warn(`  warn: no manifest entry for ${id} — skipping URL patch`);
  }

  // Local copies are only needed until R2 has the object
  if (!keepLocal) {
    const n = removeLocal(id);
    if (n) console.log(`  🗑  removed ${n} local file(s)/dir(s) for ${id}`);
  }
}

writeFileSync(MANIFEST, JSON.stringify(manifest, null, 2) + "\n");
console.log(`\nManifest updated → ${MANIFEST}`);
