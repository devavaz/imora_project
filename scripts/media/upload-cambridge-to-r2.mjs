/**
 * Upload Cambridge assets (public/cambridge/**) to Cloudflare R2.
 *
 * Both audio (.mp3) and images (.png/.jpg/.jpeg/.webp) are pushed under the
 * same key as their path minus the leading "public/" — e.g.
 *   public/cambridge/cambridge-19/test-1/listening-section-1.mp3
 *     →  key "cambridge/cambridge-19/test-1/listening-section-1.mp3"
 * which is exactly what /api/cambridge-audio reads (audio) and what the public
 * R2 domain serves (images, via NEXT_PUBLIC_R2_PUBLIC_URL).
 *
 * Run:
 *   node scripts/media/upload-cambridge-to-r2.mjs                # upload everything
 *   node scripts/media/upload-cambridge-to-r2.mjs --dry-run      # list, no upload
 *   node scripts/media/upload-cambridge-to-r2.mjs --skip-existing
 *   node scripts/media/upload-cambridge-to-r2.mjs --only=mp3     # or --only=img
 */

import { readFileSync, readdirSync, statSync, createReadStream } from "node:fs";
import { resolve, join, relative, extname } from "node:path";
import {
  S3Client,
  PutObjectCommand,
  HeadObjectCommand,
} from "@aws-sdk/client-s3";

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
const only = (process.argv.find((a) => a.startsWith("--only=")) || "").split("=")[1] || "";
// Optional key-prefix filter (relative to public/), e.g.
//   --prefix=cambridge/road-to-ielts-listening/test-7
// Restricts the upload to matching files — handy for re-pushing a few changed assets.
const prefix = (process.argv.find((a) => a.startsWith("--prefix=")) || "").split("=")[1] || "";

// ── R2 client ───────────────────────────────────────────────────────────────
const accountId = process.env.R2_ACCOUNT_ID;
const accessKeyId = process.env.R2_ACCESS_KEY_ID;
const secretAccessKey = process.env.R2_SECRET_ACCESS_KEY;
const bucket = process.env.R2_BUCKET;
if (!accountId || !accessKeyId || !secretAccessKey || !bucket) {
  console.error(
    "✗ Missing env vars. Need R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, R2_BUCKET.",
  );
  process.exit(1);
}
const client = new S3Client({
  region: "auto",
  endpoint: `https://${accountId}.r2.cloudflarestorage.com`,
  credentials: { accessKeyId, secretAccessKey },
});

// ── content types ───────────────────────────────────────────────────────────
const CONTENT_TYPE = {
  ".mp3": "audio/mpeg",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".svg": "image/svg+xml",
};
const IMG_EXT = new Set([".png", ".jpg", ".jpeg", ".webp", ".svg"]);

function wanted(ext) {
  if (only === "mp3") return ext === ".mp3";
  if (only === "img") return IMG_EXT.has(ext);
  return ext === ".mp3" || IMG_EXT.has(ext);
}

// ── collect files under public/cambridge ────────────────────────────────────
const ROOT = process.cwd();
const PUBLIC = join(ROOT, "public");
// Which public/ subtree to walk. Cambridge media is the default; drill plans and
// diagrams (public/drills/**) are generated assets that need the same trip to
// R2, because resolveCambridgeAsset sends every image to the public bucket as
// soon as NEXT_PUBLIC_R2_PUBLIC_URL is set — the /public copy is the upload
// source, never a runtime fallback.
const rootArg = (process.argv.find((a) => a.startsWith("--root=")) || "").split("=")[1] || "cambridge";
const ASSET_ROOT = join(PUBLIC, rootArg);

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
    else if (wanted(extname(name).toLowerCase())) out.push(full);
  }
  return out;
}

let files = walk(ASSET_ROOT);
if (prefix) {
  files = files.filter((full) =>
    relative(PUBLIC, full).split("\\").join("/").startsWith(prefix),
  );
}
if (files.length === 0) {
  console.error(`✗ No matching files found under ${ASSET_ROOT}`);
  process.exit(1);
}

console.log(
  `${dryRun ? "DRY-RUN " : ""}Uploading ${files.length} file(s) → R2 bucket "${bucket}"\n`,
);

let done = 0;
let skipped = 0;
let bytes = 0;

for (const full of files) {
  // key = path relative to public/, forward slashes, no leading slash
  const key = relative(PUBLIC, full).split("\\").join("/");
  const ext = extname(full).toLowerCase();
  const size = statSync(full).size;
  const contentType = CONTENT_TYPE[ext] || "application/octet-stream";

  if (skipExisting && !dryRun) {
    try {
      await client.send(new HeadObjectCommand({ Bucket: bucket, Key: key }));
      skipped++;
      console.log(`  ⏭  ${key} (exists)`);
      continue;
    } catch {
      // not found → fall through and upload
    }
  }

  if (dryRun) {
    console.log(`  · ${key} (${(size / 1e6).toFixed(1)} MB, ${contentType})`);
    done++;
    bytes += size;
    continue;
  }

  await client.send(
    new PutObjectCommand({
      Bucket: bucket,
      Key: key,
      Body: createReadStream(full),
      ContentLength: size,
      ContentType: contentType,
      CacheControl: "public, max-age=31536000, immutable",
    }),
  );
  done++;
  bytes += size;
  console.log(`  ✓ ${key} (${(size / 1e6).toFixed(1)} MB)`);
}

console.log(
  `\n${dryRun ? "Would upload" : "Uploaded"} ${done} file(s)` +
    (skipped ? `, skipped ${skipped}` : "") +
    ` · ${(bytes / 1e6).toFixed(1)} MB total`,
);
process.exit(0);
