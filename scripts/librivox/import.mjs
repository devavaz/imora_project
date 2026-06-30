/**
 * LibriVox importer — downloads PUBLIC-DOMAIN audiobook audio (British readers)
 * from the LibriVox API, trims to a drill-sized excerpt, uploads to Cloudflare
 * R2, and writes an episode manifest.
 *
 * LibriVox recordings are PUBLIC DOMAIN — free for commercial use, no
 * attribution required — so they serve from the PUBLIC R2 domain (no gating).
 * Default reader is Ruth Golding (id 2607), a standard-British (RP) narrator.
 *
 * NOTE: LibriVox is pre-1928 literature (classic fiction/essays), so it's great
 * for British-accent listening but a weak topical match for IELTS. For
 * exam-realistic British content, prefer owned British-TTS scripts.
 *
 * Needs ffmpeg (trim) + R2 env. Run:
 *   node scripts/librivox/import.mjs                       # 1 Ruth Golding excerpt
 *   node scripts/librivox/import.mjs --reader=2607 --limit=3 --maxsec=420
 */

import { readFileSync, mkdirSync, writeFileSync } from "node:fs";
import { resolve, join } from "node:path";
import { execFileSync } from "node:child_process";
import { S3Client, PutObjectCommand } from "@aws-sdk/client-s3";

function loadEnv(file) {
  try {
    for (const line of readFileSync(resolve(process.cwd(), file), "utf-8").split("\n")) {
      const t = line.trim();
      if (!t || t.startsWith("#")) continue;
      const i = t.indexOf("="); if (i === -1) continue;
      const k = t.slice(0, i).trim();
      let v = t.slice(i + 1).trim();
      if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) v = v.slice(1, -1);
      if (process.env[k] === undefined) process.env[k] = v;
    }
  } catch {}
}
loadEnv(".env"); loadEnv(".env.local");

const arg = (k, d) => { const a = process.argv.find((x) => x.startsWith(`--${k}=`)); return a ? a.split("=")[1] : d; };
const dryRun = process.argv.includes("--dry-run");
const reader = arg("reader", "2607");
const readerName = arg("name", "Ruth Golding");
const limit = parseInt(arg("limit", "1"), 10);
const maxsec = parseInt(arg("maxsec", "420"), 10); // trim cap → drill-sized excerpt
const UA = "Mozilla/5.0 Chrome/124.0 Safari/537.36";

const R2_PUBLIC = (process.env.NEXT_PUBLIC_R2_PUBLIC_URL || "").replace(/\/+$/, "");
function r2() {
  const { R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, R2_BUCKET } = process.env;
  if (!R2_ACCOUNT_ID || !R2_ACCESS_KEY_ID || !R2_SECRET_ACCESS_KEY || !R2_BUCKET) {
    console.error("✗ Missing R2 env vars."); process.exit(1);
  }
  return new S3Client({ region: "auto", endpoint: `https://${R2_ACCOUNT_ID}.r2.cloudflarestorage.com`,
    credentials: { accessKeyId: R2_ACCESS_KEY_ID, secretAccessKey: R2_SECRET_ACCESS_KEY } });
}
const BUCKET = process.env.R2_BUCKET;
const slugify = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 50);

// ── fetch reader's works, collect their solo-read sections ──────────────────
console.log(`${dryRun ? "DRY-RUN " : ""}LibriVox import — ${readerName} (reader ${reader}), ${limit} excerpt(s), ≤${maxsec}s\n`);
const api = `https://librivox.org/api/feed/audiobooks/?reader=${reader}&format=json&extended=1&limit=80`;
const data = JSON.parse(await (await fetch(api, { headers: { "User-Agent": UA } })).text());

const sections = [];
for (const b of data.books || []) {
  for (const s of b.sections || []) {
    const readers = (s.readers || []).map((r) => r.display_name);
    if (readers.length === 1 && readers[0] === readerName && s.listen_url) {
      sections.push({ book: b.title, title: s.title, url: s.listen_url, playtime: +s.playtime || 0,
        year: b.copyright_year, source: b.url_librivox });
    }
  }
}
sections.sort((a, b) => a.playtime - b.playtime);
const chosen = sections.slice(0, limit);
if (chosen.length === 0) { console.error("✗ No solo sections found for this reader."); process.exit(1); }

const tmp = "/tmp/librivox"; mkdirSync(tmp, { recursive: true });
const outDir = join(process.cwd(), "src/data/librivox"); mkdirSync(outDir, { recursive: true });
const client = dryRun ? null : r2();
const manifest = [];

for (const sec of chosen) {
  const slug = `${slugify(sec.book)}-${slugify(sec.title)}`.slice(0, 60);
  const key = `librivox/${slug}.mp3`;
  const audioUrl = R2_PUBLIC ? `${R2_PUBLIC}/${key}` : `/${key}`;
  const dur = Math.min(sec.playtime, maxsec);
  console.log(`  ${sec.book} — ${sec.title}  (${(sec.playtime/60)|0}m → ${(dur/60)|0}:${String(dur%60).padStart(2,"0")} excerpt)`);
  if (dryRun) { manifest.push({ slug, ...sec }); continue; }

  const raw = join(tmp, `${slug}.src.mp3`), trimmed = join(tmp, `${slug}.mp3`);
  writeFileSync(raw, Buffer.from(execFileSync("curl", ["-sL", "-A", UA, sec.url], { maxBuffer: 256 * 1024 * 1024 })));
  // trim to a clean drill-sized excerpt (re-encode for accuracy)
  execFileSync("ffmpeg", ["-y", "-t", String(maxsec), "-i", raw, "-c:a", "libmp3lame", "-q:a", "4", trimmed], { stdio: "ignore" });
  const buf = readFileSync(trimmed);
  await client.send(new PutObjectCommand({ Bucket: BUCKET, Key: key, Body: buf, ContentLength: buf.length,
    ContentType: "audio/mpeg", CacheControl: "public, max-age=31536000, immutable" }));
  console.log(`  ✓ ${key}  (${(buf.length/1e6).toFixed(1)} MB)`);

  manifest.push({
    id: slug, title: `${sec.book} — ${sec.title}`, book: sec.book, reader: readerName,
    durationSec: dur, audioUrl, r2Key: key, sourceUrl: sec.source, sourceMp3: sec.url,
    credit: `${readerName}, LibriVox (public domain)`,
    localTrimmed: trimmed, transcript: null, drill: null,
  });
}

if (!dryRun) {
  writeFileSync(join(outDir, "episodes.json"), JSON.stringify(manifest, null, 2));
  console.log(`\nWrote ${manifest.length} → src/data/librivox/episodes.json`);
}
