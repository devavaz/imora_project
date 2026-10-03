/**
 * Upload the reading mini tests' images to Cloudflare R2.
 *
 * Source:  ~/Desktop/practice/images/<file>
 * R2 key:  mini-tests/reading/<file>  (what `import-reading.mjs` writes into each passage)
 *
 * Only images a passage actually references are uploaded.
 *
 * Usage:
 *   node scripts/mini-tests/upload-images.mjs [--dry-run] [--skip-existing] [--source ~/Desktop/practice]
 */

import { readFileSync, readdirSync, existsSync } from "node:fs";
import { join, resolve, extname } from "node:path";
import { homedir } from "node:os";
import { S3Client, PutObjectCommand, HeadObjectCommand } from "@aws-sdk/client-s3";

function loadEnv(file) {
  try {
    for (const line of readFileSync(resolve(process.cwd(), file), "utf-8").split("\n")) {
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
const argSource = process.argv.indexOf("--source");
const SOURCE = argSource > -1 ? resolve(process.argv[argSource + 1]) : join(homedir(), "Desktop/practice");
const PREFIX = "mini-tests/reading";
const CONTENT = resolve("content/mini-tests/reading");
const TYPES = { ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".png": "image/png", ".gif": "image/gif", ".webp": "image/webp" };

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

async function exists(key) {
  try {
    await client.send(new HeadObjectCommand({ Bucket: R2_BUCKET, Key: key }));
    return true;
  } catch {
    return false;
  }
}

// Every image file name the imported passages point at.
const wanted = new Set();
const pattern = new RegExp(`/${PREFIX}/([^"?#\\\\]+)\\\\?"`, "g");
for (const f of readdirSync(CONTENT).filter((f) => f.endsWith(".json"))) {
  for (const m of readFileSync(join(CONTENT, f), "utf8").matchAll(pattern)) wanted.add(decodeURIComponent(m[1]));
}

let up = 0, skipped = 0, missing = 0;
for (const name of [...wanted].sort()) {
  const local = join(SOURCE, "images", name);
  if (!existsSync(local)) {
    console.error(`✗ missing locally: ${name}`);
    missing++;
    continue;
  }
  const key = `${PREFIX}/${name}`;
  if (dryRun) {
    console.log(`[dry-run] ${name} → ${key}`);
    continue;
  }
  if (skipExisting && (await exists(key))) {
    skipped++;
    continue;
  }
  await client.send(
    new PutObjectCommand({
      Bucket: R2_BUCKET,
      Key: key,
      Body: readFileSync(local),
      ContentType: TYPES[extname(name).toLowerCase()] ?? "application/octet-stream",
      CacheControl: "public, max-age=31536000, immutable",
    }),
  );
  up++;
  if (up % 50 === 0) console.log(`  … ${up} uploaded`);
}
console.log(`✓ ${up} uploaded, ${skipped} already there, ${missing} missing (${wanted.size} referenced)`);
