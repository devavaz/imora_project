#!/usr/bin/env node
/**
 * Upload listening-drill MP3s to R2 and patch episodes.json with the R2 URL.
 * On success, deletes local public + /tmp work copies (unless --keep-local).
 *
 * Product paths never include "tts" or "kokoro" in the R2 key or drill id.
 *
 *   node scripts/tts/upload-r2.mjs                        # all local drill audio
 *   node scripts/tts/upload-r2.mjs s1-bicycle-hire-enquiry  # specific script id
 *   node scripts/tts/upload-r2.mjs --keep-local …
 */
import { readFileSync, readdirSync, existsSync, unlinkSync, rmSync } from "node:fs";
import { resolve, join, dirname } from "node:path";
import { createHash } from "node:crypto";
import { S3Client, PutObjectCommand, DeleteObjectCommand } from "@aws-sdk/client-s3";
import { withLock } from "./lock.mjs";
import { EPISODES_DIR, loadEpisodes, replaceAllEpisodes } from "../lib/tts-episodes.mjs";

const HERE = dirname(new URL(import.meta.url).pathname);
const ROOT = resolve(HERE, "../..");
const PUBLIC_DIRS = [
  join(ROOT, "public", "drills", "audio"), // new product path
  join(ROOT, "public", "tts-free"), // legacy local renders
];
const TMP_DIR = "/tmp/tts-free";


function loadEnv(file) {
  try {
    for (const line of readFileSync(resolve(ROOT, file), "utf-8").split("\n")) {
      const t = line.trim();
      if (!t || t.startsWith("#")) continue;
      const i = t.indexOf("=");
      if (i === -1) continue;
      const k = t.slice(0, i).trim();
      let v = t.slice(i + 1).trim();
      if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'")))
        v = v.slice(1, -1);
      if (process.env[k] === undefined) process.env[k] = v;
    }
  } catch {}
}
loadEnv(".env");
loadEnv(".env.local");

const { R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, R2_BUCKET, NEXT_PUBLIC_R2_PUBLIC_URL } =
  process.env;
if (!R2_ACCOUNT_ID || !R2_ACCESS_KEY_ID || !R2_SECRET_ACCESS_KEY || !R2_BUCKET) {
  console.error(
    "✗ Missing R2 env vars (R2_ACCOUNT_ID / R2_ACCESS_KEY_ID / R2_SECRET_ACCESS_KEY / R2_BUCKET)",
  );
  process.exit(1);
}

const r2 = new S3Client({
  region: "auto",
  endpoint: `https://${R2_ACCOUNT_ID}.r2.cloudflarestorage.com`,
  credentials: { accessKeyId: R2_ACCESS_KEY_ID, secretAccessKey: R2_SECRET_ACCESS_KEY },
});
const publicBase = (NEXT_PUBLIC_R2_PUBLIC_URL || "").replace(/\/+$/, "");

/** Strip legacy provider suffixes so R2 keys stay clean. */
function cleanScriptId(id) {
  return id.replace(/\.mp3$/, "").replace(/-(kokoro|edge|both)$/, "");
}

function findLocalMp3(id) {
  const candidates = [
    join(ROOT, "public", "drills", "audio", `${id}.mp3`),
    join(ROOT, "public", "drills", "audio", `${cleanScriptId(id)}.mp3`),
    join(ROOT, "public", "tts-free", `${id}.mp3`),
    join(ROOT, "public", "tts-free", `${cleanScriptId(id)}.mp3`),
    join(ROOT, "public", "tts-free", `${cleanScriptId(id)}-kokoro.mp3`),
    join(ROOT, "public", "tts-free", `${cleanScriptId(id)}-edge.mp3`),
    join(TMP_DIR, `${id}.mp3`),
    join(TMP_DIR, `${cleanScriptId(id)}-kokoro.mp3`),
    join(TMP_DIR, `${cleanScriptId(id)}-edge.mp3`),
  ];
  for (const p of candidates) {
    if (existsSync(p)) return p;
  }
  return null;
}

function removeLocal(id) {
  const clean = cleanScriptId(id);
  const paths = [
    join(ROOT, "public", "drills", "audio", `${clean}.mp3`),
    join(ROOT, "public", "tts-free", `${id}.mp3`),
    join(ROOT, "public", "tts-free", `${clean}.mp3`),
    join(ROOT, "public", "tts-free", `${clean}-kokoro.mp3`),
    join(ROOT, "public", "tts-free", `${clean}-edge.mp3`),
    join(TMP_DIR, `${id}.mp3`),
    join(TMP_DIR, `${clean}-kokoro.mp3`),
    join(TMP_DIR, `${clean}-edge.mp3`),
  ];
  let removed = 0;
  for (const p of paths) {
    if (existsSync(p)) {
      unlinkSync(p);
      removed++;
    }
  }
  for (const seg of [
    join(TMP_DIR, id),
    join(TMP_DIR, clean),
    join(TMP_DIR, `${clean}-kokoro`),
    // synth.mjs work dir (provider-scoped under /tmp/tts/<id>/…)
    join("/tmp/tts", id),
    join("/tmp/tts", clean),
  ]) {
    if (existsSync(seg)) {
      rmSync(seg, { recursive: true, force: true });
      removed++;
    }
  }
  return removed;
}

/** Drop legacy R2 keys (tts/*, *-kokoro) so only audio/<cleanId>.mp3 remains. */
async function purgeLegacyR2(cleanId) {
  const keys = [
    `tts/${cleanId}.mp3`,
    `tts/${cleanId}-kokoro.mp3`,
    `tts/${cleanId}-edge.mp3`,
    `audio/${cleanId}-kokoro.mp3`,
    `audio/${cleanId}-edge.mp3`,
  ];
  let n = 0;
  for (const Key of keys) {
    try {
      await r2.send(new DeleteObjectCommand({ Bucket: R2_BUCKET, Key }));
      n++;
    } catch {
      /* ignore missing */
    }
  }
  return n;
}

function listLocalIds() {
  const ids = new Set();
  for (const dir of PUBLIC_DIRS) {
    if (!existsSync(dir)) continue;
    for (const f of readdirSync(dir)) {
      if (f.endsWith(".mp3")) ids.add(cleanScriptId(f));
    }
  }
  return [...ids];
}

const rawArgs = process.argv.slice(2);
const keepLocal = rawArgs.includes("--keep-local");
const purgeLegacy = rawArgs.includes("--purge-legacy");
const targets = rawArgs.filter((a) => a !== "--keep-local" && a !== "--purge-legacy");
const ids = targets.length
  ? targets.map((t) => cleanScriptId(t))
  : listLocalIds();

if (!ids.length) {
  console.error("✗ No local drill MP3s found under public/drills/audio or public/tts-free");
  process.exit(1);
}

function patchManifest(id, cleanId, url) {
  withLock(join(ROOT, ".tmp", "episodes.json.lock"), () => {
    const manifest = loadEpisodes();
    const legacyIds = new Set([
      cleanId,
      id,
      `${cleanId}-kokoro`,
      `${cleanId}-edge`,
      `tts-${cleanId}`,
      `tts-${cleanId}-kokoro`,
      `tts-${cleanId}-edge`,
    ]);
    let patched = false;
    for (let i = 0; i < manifest.length; i++) {
      const e = manifest[i];
      const did = e?.drill?.id;
      if (legacyIds.has(e?.id) || legacyIds.has(did)) {
        e.id = cleanId;
        e.audioUrl = url;
        e.credit = e.credit?.includes("Get9")
          ? "Get9 · original IELTS listening practice"
          : e.credit;
        if (e.title) {
          e.title = String(e.title)
            .replace(/\s*·\s*Get9\s+(Kokoro|Edge)\s*$/i, "")
            .replace(/\s+Kokoro\s*$/i, "")
            .trim();
        }
        if (e.drill) {
          e.drill.id = cleanId;
          e.drill.source = `listening/${cleanId}`;
          if (e.drill.listening) e.drill.listening.audioUrl = url;
        }
        if (process.env.TTS_STUDIO_PROVIDER) {
          e.ttsProvider = process.env.TTS_STUDIO_PROVIDER;
        }
        delete e.needsAudio;
        patched = true;
      }
    }
    // `e.id` is rewritten to `cleanId` above, so an entry can change file:
    // replaceAll writes the new one and takes the old name with it.
    replaceAllEpisodes(manifest);
    return patched;
  });
}

for (const id of ids) {
  const mp3 = findLocalMp3(id);
  if (!mp3) {
    console.warn(`  skip ${id} — not found in public/drills/audio or public/tts-free`);
    continue;
  }

  const cleanId = cleanScriptId(id);
  const key = `audio/${cleanId}.mp3`;
  const buf = readFileSync(mp3);
  process.stdout.write(`▸ uploading ${key} (${(buf.length / 1024).toFixed(0)} KB) … `);
  await r2.send(
    new PutObjectCommand({
      Bucket: R2_BUCKET,
      Key: key,
      Body: buf,
      ContentLength: buf.length,
      ContentType: "audio/mpeg",
      CacheControl: "public, max-age=31536000, immutable",
    }),
  );
  // The key is served `immutable` for a year, so a re-render at the same key
  // would never reach a browser that already played it. The content hash in
  // the query gives each render its own URL; R2 ignores the query.
  const url = `${publicBase}/${key}?v=${createHash("md5").update(buf).digest("hex").slice(0, 8)}`;
  console.log(`✓  ${url}`);

  const patched = patchManifest(id, cleanId, url);
  if (!patched) {
    console.warn(`  warn: no manifest entry for ${cleanId} — uploaded audio only`);
  }

  if (purgeLegacy) {
    const n = await purgeLegacyR2(cleanId);
    if (n) console.log(`  🗑  purged ${n} legacy R2 key(s) for ${cleanId}`);
  }

  if (!keepLocal) {
    const n = removeLocal(id);
    if (n) console.log(`  🗑  removed ${n} local file(s)/dir(s) for ${cleanId}`);
  }
}

console.log(`\nManifest updated → ${EPISODES_DIR}`);
