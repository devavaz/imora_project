/**
 * VOA Learning English importer — downloads public-domain episode audio from a
 * VOA RSS feed and uploads it to Cloudflare R2, writing an episode manifest.
 *
 * VOA-produced Learning English audio is PUBLIC DOMAIN (credit "Voice of
 * America"), so unlike Cambridge it can be served from the PUBLIC R2 domain —
 * no gated route needed. Audio URLs resolve to NEXT_PUBLIC_R2_PUBLIC_URL.
 *
 * This step needs NO Gemini. Transcript + IELTS questions are added later by
 * scripts/voa/gen-drill.mjs (Gemini).
 *
 * Run:
 *   node scripts/voa/import.mjs                       # 5 shortest Science & Tech
 *   node scripts/voa/import.mjs --zone=955 --limit=8  # Health & Lifestyle
 *   node scripts/voa/import.mjs --sort=recent --limit=10
 *   node scripts/voa/import.mjs --dry-run
 */

import { readFileSync, mkdirSync, writeFileSync } from "node:fs";
import { resolve, join } from "node:path";
import { S3Client, PutObjectCommand } from "@aws-sdk/client-s3";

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

// ── args ────────────────────────────────────────────────────────────────────
const arg = (k, d) => {
  const a = process.argv.find((x) => x.startsWith(`--${k}=`));
  return a ? a.split("=")[1] : d;
};
const dryRun = process.argv.includes("--dry-run");
const zone = arg("zone", "1579");
const limit = parseInt(arg("limit", "5"), 10);
const sort = arg("sort", "short"); // "short" | "recent"

// VOA Learning English shows (zoneId → slug). The IELTS-strongest are the
// topic-monologue shows: Science & Technology, Health & Lifestyle.
const SHOWS = {
  "1579": "science-technology",
  "955": "health-lifestyle",
  "986": "arts-culture",
  "1581": "american-stories",
  "3521": "as-it-is",
  "1689": "learning-english-podcast",
};
const slug = SHOWS[zone] || `zone-${zone}`;

const UA =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36";

// ── R2 (only needed for the real upload) ────────────────────────────────────
const R2_PUBLIC = (process.env.NEXT_PUBLIC_R2_PUBLIC_URL || "").replace(/\/+$/, "");
function r2Client() {
  const { R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, R2_BUCKET } = process.env;
  if (!R2_ACCOUNT_ID || !R2_ACCESS_KEY_ID || !R2_SECRET_ACCESS_KEY || !R2_BUCKET) {
    console.error("✗ Missing R2 env vars (R2_ACCOUNT_ID/ACCESS_KEY_ID/SECRET_ACCESS_KEY/BUCKET).");
    process.exit(1);
  }
  return new S3Client({
    region: "auto",
    endpoint: `https://${R2_ACCOUNT_ID}.r2.cloudflarestorage.com`,
    credentials: { accessKeyId: R2_ACCESS_KEY_ID, secretAccessKey: R2_SECRET_ACCESS_KEY },
  });
}
const BUCKET = process.env.R2_BUCKET;

// ── helpers ─────────────────────────────────────────────────────────────────
function durSeconds(hms) {
  if (!hms) return 0;
  const p = hms.split(":").map(Number);
  return p.length === 3 ? p[0] * 3600 + p[1] * 60 + p[2] : p.length === 2 ? p[0] * 60 + p[1] : p[0];
}
function tag(item, name) {
  const m = new RegExp(`<${name}[^>]*>([\\s\\S]*?)</${name}>`).exec(item);
  return m ? m[1].trim() : "";
}

// ── fetch + parse feed ──────────────────────────────────────────────────────
const feedUrl = `https://learningenglish.voanews.com/podcast/?zoneId=${zone}&format=RSS`;
console.log(`${dryRun ? "DRY-RUN " : ""}VOA import — ${slug} (zone ${zone}), ${sort} ${limit}\n`);

const xml = await (await fetch(feedUrl, { headers: { "User-Agent": UA } })).text();
const items = [...xml.matchAll(/<item>([\s\S]*?)<\/item>/g)].map((m) => {
  const it = m[1];
  const enclosure = /enclosure[^>]*url="([^"]+)"[^>]*length="(\d+)"/.exec(it) || /enclosure[^>]*url="([^"]+)"/.exec(it);
  return {
    title: tag(it, "title").replace(/<!\[CDATA\[|\]\]>/g, "").trim(),
    articleUrl: tag(it, "link"),
    pubDate: tag(it, "pubDate"),
    durationSec: durSeconds(tag(it, "itunes:duration")),
    mp3: enclosure ? enclosure[1] : "",
    bytes: enclosure && enclosure[2] ? Number(enclosure[2]) : 0,
  };
}).filter((x) => x.mp3);

let chosen = [...items];
chosen.sort((a, b) => (sort === "short" ? a.durationSec - b.durationSec : 0));
chosen = chosen.slice(0, limit);

// ── process ─────────────────────────────────────────────────────────────────
const client = dryRun ? null : r2Client();
const outDir = join(process.cwd(), "src/data/voa", slug);
mkdirSync(outDir, { recursive: true });

const manifest = [];
for (const ep of chosen) {
  const id = (/\/a\/(\d+)\.html/.exec(ep.articleUrl) || [, ""])[1] ||
    (/([0-9a-f-]{8,})/.exec(ep.mp3) || [, "x"])[1];
  const date = new Date(ep.pubDate).toISOString().slice(0, 10);
  const key = `voa/${slug}/${date}-${id}.mp3`;
  const audioUrl = R2_PUBLIC ? `${R2_PUBLIC}/${key}` : `/${key}`;
  const mins = `${Math.floor(ep.durationSec / 60)}:${String(ep.durationSec % 60).padStart(2, "0")}`;

  if (dryRun) {
    console.log(`  · ${date}  ${mins}  ${ep.title.slice(0, 60)}`);
  } else {
    const buf = Buffer.from(await (await fetch(ep.mp3, { headers: { "User-Agent": UA } })).arrayBuffer());
    await client.send(new PutObjectCommand({
      Bucket: BUCKET, Key: key, Body: buf, ContentLength: buf.length,
      ContentType: "audio/mpeg", CacheControl: "public, max-age=31536000, immutable",
    }));
    console.log(`  ✓ ${key}  (${(buf.length / 1e6).toFixed(1)} MB, ${mins})`);
  }

  manifest.push({
    id, title: ep.title, show: slug, date,
    durationSec: ep.durationSec,
    audioUrl,                       // public R2 URL (or local path until R2 set)
    r2Key: key,
    sourceMp3: ep.mp3,
    articleUrl: ep.articleUrl,
    credit: "Voice of America",
    transcript: null,               // filled by scripts/voa/gen-drill.mjs (Gemini)
    drill: null,                    // filled by scripts/voa/gen-drill.mjs (Gemini)
  });
}

const manifestPath = join(outDir, "episodes.json");
if (!dryRun) {
  writeFileSync(manifestPath, JSON.stringify(manifest, null, 2));
  console.log(`\nWrote ${manifest.length} episode(s) → ${manifestPath.replace(process.cwd() + "/", "")}`);
} else {
  console.log(`\nWould import ${chosen.length} episode(s) → src/data/voa/${slug}/episodes.json`);
}
