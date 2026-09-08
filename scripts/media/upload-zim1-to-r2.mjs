/**
 * Upload ZIM "Practicing for IELTS 1" audio files to Cloudflare R2.
 *
 * Source:  ~/Desktop/Practicing for IELTS 1 CD/Practicing for IELTS N.mp3
 * R2 key:  cambridge/zim-1/test-N/listening.mp3
 *
 * Usage:
 *   node scripts/media/upload-zim1-to-r2.mjs
 *   node scripts/media/upload-zim1-to-r2.mjs --dry-run
 *   node scripts/media/upload-zim1-to-r2.mjs --skip-existing
 */

import { readFileSync, createReadStream, statSync } from "node:fs";
import { resolve } from "node:path";
import { S3Client, PutObjectCommand, HeadObjectCommand } from "@aws-sdk/client-s3";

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

const SOURCE_DIR = "/Users/avazbek/Desktop/Practicing for IELTS 1 CD";

const FILES = [1, 2, 3, 4, 5].map((n) => ({
  localPath: `${SOURCE_DIR}/Practicing for IELTS ${n}.mp3`,
  r2Key: `cambridge/zim-1/test-${n}/listening.mp3`,
}));

async function exists(key) {
  try {
    await client.send(new HeadObjectCommand({ Bucket: R2_BUCKET, Key: key }));
    return true;
  } catch {
    return false;
  }
}

async function main() {
  for (const { localPath, r2Key } of FILES) {
    let size;
    try {
      size = statSync(localPath).size;
    } catch {
      console.error(`✗ File not found: ${localPath}`);
      continue;
    }

    const mb = (size / 1024 / 1024).toFixed(1);

    if (dryRun) {
      console.log(`[dry-run] ${localPath}  →  ${r2Key}  (${mb} MB)`);
      continue;
    }

    if (skipExisting && (await exists(r2Key))) {
      console.log(`  skip  ${r2Key}  (already exists)`);
      continue;
    }

    process.stdout.write(`  upload  ${r2Key}  (${mb} MB) … `);
    await client.send(
      new PutObjectCommand({
        Bucket: R2_BUCKET,
        Key: r2Key,
        Body: createReadStream(localPath),
        ContentType: "audio/mpeg",
        ContentLength: size,
      })
    );
    console.log("✓");
  }
  if (!dryRun) console.log("Done.");
}

main().catch((err) => { console.error(err); process.exit(1); });
