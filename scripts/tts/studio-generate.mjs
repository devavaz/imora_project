#!/usr/bin/env node
/**
 * Admin TTS studio renderer.
 *
 * Snapshots the currently published MP3 (so Kokoro/Gemini can both be played),
 * synthesizes one provider, copies the render into .tmp/tts-studio/, then
 * uploads the new file as the live student audio.
 *
 *   node scripts/tts/studio-generate.mjs --script=s1-car-hire --provider=gemini
 *   node scripts/tts/studio-generate.mjs --script=s1-car-hire --provider=kokoro
 *   node scripts/tts/studio-generate.mjs --script=s1-car-hire --provider=fish
 *   node scripts/tts/studio-generate.mjs --script=s1-car-hire --provider=polly
 *   node scripts/tts/studio-generate.mjs --script=s1-car-hire --provider=elevenlabs
 *   node scripts/tts/studio-generate.mjs --script=s1-car-hire --provider=gemini --rewrite
 *   node scripts/tts/studio-generate.mjs --all-kokoro --provider=gemini
 *
 * Product URLs stay clean (audio/<id>.mp3). Provider names live only in
 * .tmp/tts-studio/ (admin cache) and episode.ttsProvider (admin metadata).
 */
import {
  readFileSync,
  writeFileSync,
  existsSync,
  mkdirSync,
  copyFileSync,
  statSync,
} from "node:fs";
import { resolve, join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { execFileSync } from "node:child_process";
import { listKokoroTargets } from "./regen-gemini.mjs";
import { withLock } from "./lock.mjs";
import { auditDrill } from "./audit-audio.mjs";
import { EPISODES_DIR, loadEpisodes } from "../lib/tts-episodes.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, "../..");
const SCRIPTS_DIR = join(ROOT, "src/data/tts/scripts");
const MANIFEST = EPISODES_DIR;
const STUDIO_DIR = join(ROOT, ".tmp", "tts-studio");
const META_PATH = join(STUDIO_DIR, "meta.json");

const SHELL_ENV_KEYS = new Set(Object.keys(process.env));
function loadEnv(file, { override = false } = {}) {
  try {
    for (const line of readFileSync(resolve(ROOT, file), "utf-8").split("\n")) {
      const t = line.trim();
      if (!t || t.startsWith("#")) continue;
      const i = t.indexOf("=");
      if (i === -1) continue;
      const k = t.slice(0, i).trim();
      let v = t.slice(i + 1).trim();
      if (
        (v.startsWith('"') && v.endsWith('"')) ||
        (v.startsWith("'") && v.endsWith("'"))
      ) {
        v = v.slice(1, -1);
      }
      if (SHELL_ENV_KEYS.has(k)) continue;
      if (override || process.env[k] === undefined) process.env[k] = v;
    }
  } catch {
    /* missing env file is fine */
  }
}
loadEnv(".env");
loadEnv(".env.local", { override: true });

function argVal(k) {
  const a = process.argv.find((x) => x.startsWith(`--${k}=`));
  return a ? a.slice(k.length + 3) : "";
}

function cleanScriptId(id) {
  return String(id)
    .replace(/\.mp3$/, "")
    .replace(/-(kokoro|edge|both)$/, "")
    .replace(/^tts-/, "")
    .replace(/^polly-/, "");
}

function resolveScriptId(rawId) {
  const candidates = [
    rawId,
    cleanScriptId(rawId),
    rawId.replace(/-kokoro$/, ""),
    rawId.replace(/^polly-/, "s1-"),
    rawId.replace(/^tts-/, ""),
  ];
  for (const c of [...new Set(candidates)]) {
    if (existsSync(join(SCRIPTS_DIR, `${c}.json`))) return c;
  }
  return cleanScriptId(rawId);
}

function readJson(path, fallback) {
  try {
    return JSON.parse(readFileSync(path, "utf8"));
  } catch {
    return fallback;
  }
}

function readMeta() {
  const raw = readJson(META_PATH, { version: 1, drills: {} });
  return {
    version: 1,
    drills: raw?.drills && typeof raw.drills === "object" ? raw.drills : {},
  };
}

function writeMeta(meta) {
  mkdirSync(STUDIO_DIR, { recursive: true });
  writeFileSync(
    META_PATH,
    JSON.stringify({ ...meta, updatedAt: new Date().toISOString() }, null, 2) +
      "\n",
  );
}

function studioPath(scriptId, provider) {
  return join(STUDIO_DIR, `${scriptId}-${provider}.mp3`);
}

function usableFile(p) {
  try {
    return existsSync(p) && statSync(p).size > 1000;
  } catch {
    return false;
  }
}

function inferPublishedProvider(ep) {
  if (!ep) return null;
  const tagged = String(ep.ttsProvider || "").toLowerCase();
  if (
    tagged === "kokoro" ||
    tagged === "gemini" ||
    tagged === "polly" ||
    tagged === "fish" ||
    tagged === "elevenlabs"
  ) {
    return tagged;
  }
  const id = String(ep.id || "");
  const credit = String(ep.credit || "");
  if (
    /kokoro/i.test(credit) ||
    /-(kokoro|edge)$/.test(id) ||
    /^tts-/.test(id)
  ) {
    return "kokoro";
  }
  if (/gemini/i.test(credit)) return "gemini";
  if (/polly/i.test(credit) || /^polly-/.test(id)) return "polly";
  if (/fish/i.test(credit)) return "fish";
  if (/eleven/i.test(credit)) return "elevenlabs";
  if (ep.audioUrl) return "kokoro";
  return null;
}

function findEpisode(scriptId) {
  const episodes = existsSync(MANIFEST) ? loadEpisodes() : [];
  const matches = episodes.filter((e) => {
    const raw = String(e?.id || "");
    const drill = String(e?.drill?.id || "");
    return (
      cleanScriptId(raw) === scriptId ||
      cleanScriptId(drill) === scriptId ||
      raw === scriptId ||
      drill === scriptId
    );
  });
  if (!matches.length) return null;
  return matches.find((e) => e.id === scriptId) || matches[0];
}

function findLocalRender(scriptId, provider) {
  const candidates = [
    join(ROOT, "public", "drills", "audio", `${scriptId}.mp3`),
    join("/tmp/tts", scriptId, provider, `${scriptId}.mp3`),
    join("/tmp/tts-free", `${scriptId}-${provider}.mp3`),
    join(ROOT, "public", "tts-free", `${scriptId}-${provider}.mp3`),
    join(ROOT, "public", "tts-free", `${scriptId}.mp3`),
  ];
  return candidates.find(usableFile) || null;
}

async function snapshotPublished(scriptId) {
  const ep = findEpisode(scriptId);
  const provider = inferPublishedProvider(ep);
  if (!provider || !ep) return null;
  const dest = studioPath(scriptId, provider);
  if (usableFile(dest)) {
    console.log(`▸ snapshot ${provider} already cached`);
    return { provider, path: dest };
  }

  const local = findLocalRender(scriptId, provider);
  if (local) {
    mkdirSync(STUDIO_DIR, { recursive: true });
    copyFileSync(local, dest);
    console.log(`▸ snapshot ${provider} ← ${local}`);
    stampMeta(scriptId, provider, dest, { published: false });
    return { provider, path: dest };
  }

  const url = String(ep.audioUrl || ep.drill?.listening?.audioUrl || "");
  if (!/^https?:\/\//i.test(url)) return null;
  console.log(`▸ snapshot ${provider} ← ${url}`);
  const res = await fetch(url);
  if (!res.ok) {
    console.warn(`  warn: snapshot fetch ${res.status} ${url}`);
    return null;
  }
  const buf = Buffer.from(await res.arrayBuffer());
  if (buf.length < 1000) {
    console.warn("  warn: snapshot too small, skipped");
    return null;
  }
  mkdirSync(STUDIO_DIR, { recursive: true });
  writeFileSync(dest, buf);
  stampMeta(scriptId, provider, dest, { published: false });
  return { provider, path: dest };
}

function stampMeta(scriptId, provider, filePath, { published, narrator, audit }) {
  let durationSec = null;
  try {
    const out = execFileSync(
      "ffprobe",
      ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", filePath],
      { encoding: "utf8" },
    ).trim();
    const n = Math.round(Number(out));
    if (Number.isFinite(n) && n > 0) durationSec = n;
  } catch {
    /* ffprobe optional */
  }
  withLock(join(STUDIO_DIR, "meta.json.lock"), () => {
    const meta = readMeta();
    const row = meta.drills[scriptId] || {};
    row[provider] = {
      at: new Date().toISOString(),
      bytes: usableFile(filePath) ? statSync(filePath).size : 0,
      durationSec,
      ...(narrator ? { narrator } : {}),
      ...(audit ? { audit } : {}),
    };
    if (published) {
      row.publishedProvider = provider;
      delete row.needsAudio;
      // A fresh render reads today's script, whose opener says Get9.
      delete row.introSaysImora;
    }
    meta.drills[scriptId] = row;
    writeMeta(meta);
  });
}

function copyToStudio(scriptId, provider) {
  const src = findLocalRender(scriptId, provider);
  if (!src) {
    throw new Error(
      `No local ${provider} render for ${scriptId} after synth (expected public/drills/audio or /tmp)`,
    );
  }
  mkdirSync(STUDIO_DIR, { recursive: true });
  const dest = studioPath(scriptId, provider);
  copyFileSync(src, dest);
  console.log(`▸ studio cache → ${dest}`);
  const marker = join("/tmp/tts", scriptId, provider, ".narrator");
  const narrator = existsSync(marker) ? readFileSync(marker, "utf8").trim() || null : null;
  return { dest, narrator };
}

function run(cmd, args, extraEnv = {}) {
  execFileSync(cmd, args, {
    cwd: ROOT,
    stdio: "inherit",
    env: { ...process.env, ...extraEnv },
  });
}

function synthOne(scriptId, provider, rewrite) {
  if (rewrite) {
    if (provider !== "gemini") {
      throw new Error("--rewrite is only supported with --provider=gemini");
    }
    console.log("▸ rewrite script via agy (no synth) …");
    run("node", [join(HERE, "rewrite.mjs"), scriptId, "--provider=gemini", "--no-synth"]);
  }

  if (provider === "gemini") {
    if (!process.env.GEMINI_API_KEY && !process.env.GEMINI_API_KEYS) {
      throw new Error("GEMINI_API_KEY (or GEMINI_API_KEYS) required for Gemini TTS");
    }
    console.log("▸ synth Gemini + wire …");
    run("node", [
      join(HERE, "synth.mjs"),
      `--script=${scriptId}`,
      "--provider=gemini",
      "--wire",
      "--skip-validate",
    ]);
    return;
  }

  if (provider === "kokoro") {
    const py = join(ROOT, ".venv-tts", "bin", "python");
    if (!existsSync(py)) {
      throw new Error(
        `Kokoro venv missing at ${py}. Create it, then retry Generate Kokoro.`,
      );
    }
    console.log("▸ synth Kokoro + wire …");
    run(py, [
      join(HERE, "synth-free.py"),
      `--script=${scriptId}`,
      "--provider=kokoro",
      "--wire",
      "--overwrite",
    ]);
    return;
  }

  if (provider === "fish") {
    if (!process.env.FISH_API_KEY) {
      throw new Error("FISH_API_KEY required for Fish Audio TTS (set in get9 .env / .env.local)");
    }
    // Fish speakers, one fixed Gemini announcer (gemini-narrator.mjs).
    // TTS_NARRATOR=fish keeps the Fish narrator.
    const narrator = process.env.TTS_NARRATOR || "gemini";
    console.log(`▸ synth Fish (narrator: ${narrator}) + wire …`);
    run("node", [
      join(HERE, "synth.mjs"),
      `--script=${scriptId}`,
      "--provider=fish",
      `--narrator=${narrator}`,
      "--wire",
      "--skip-validate",
    ]);
    return;
  }

  if (provider === "polly") {
    console.log("▸ synth Amazon Polly + wire …");
    run("node", [
      join(HERE, "synth.mjs"),
      `--script=${scriptId}`,
      "--provider=polly",
      "--wire",
      "--skip-validate",
    ]);
    return;
  }

  if (provider === "elevenlabs") {
    if (!process.env.ELEVENLABS_API_KEY) {
      throw new Error("ELEVENLABS_API_KEY required for ElevenLabs TTS (set in get9 .env / .env.local)");
    }
    console.log("▸ synth ElevenLabs + wire …");
    run("node", [
      join(HERE, "synth.mjs"),
      `--script=${scriptId}`,
      "--provider=elevenlabs",
      "--wire",
      "--skip-validate",
    ]);
    return;
  }

  throw new Error(`Unsupported provider "${provider}" (gemini|kokoro|fish|polly|elevenlabs)`);
}

function uploadOne(scriptId, provider) {
  console.log("▸ upload R2 …");
  run(
    "node",
    [join(HERE, "upload-r2.mjs"), scriptId, "--purge-legacy"],
    { TTS_STUDIO_PROVIDER: provider },
  );
}

async function generateOne(rawId, { provider, rewrite }) {
  const scriptId = resolveScriptId(rawId);
  const scriptPath = join(SCRIPTS_DIR, `${scriptId}.json`);
  if (!existsSync(scriptPath)) {
    throw new Error(`No script at ${scriptPath}`);
  }

  console.log(
    `\n════ ${scriptId} → ${provider}${rewrite ? " (rewrite first)" : ""} ════`,
  );
  await snapshotPublished(scriptId);
  synthOne(scriptId, provider, rewrite);
  const render = copyToStudio(scriptId, provider);
  // Whisper listens to the render: is every completion answer audible? Report
  // only — the episode is already rewired by synth --wire, so blocking here
  // would strand it on a local audio path.
  let audit = null;
  try {
    const r = auditDrill(scriptId, { mp3: render.dest });
    if (!r.skipped) {
      audit = { missing: r.missing, checked: r.results.length, at: new Date().toISOString() };
      console.log(r.missing.length
        ? `⚠ audio audit: not heard — ${r.missing.join(", ")}`
        : `✓ audio audit: all ${r.results.length} completion answers heard`);
    }
  } catch (e) {
    console.warn(`  (audio audit skipped: ${e.message})`);
  }
  uploadOne(scriptId, provider);
  // Only mark the new provider and narrator live after the R2 upload succeeds.
  stampMeta(scriptId, provider, render.dest, { published: true, narrator: render.narrator, audit });
  console.log(`✅ ${scriptId} · ${provider} live`);
}

const args = process.argv.slice(2);
const rewrite = args.includes("--rewrite");
const allKokoro = args.includes("--all-kokoro");
const provider = (argVal("provider") || "gemini").toLowerCase();
const scriptFlag = argVal("script");
const positional = args.filter((a) => !a.startsWith("-"));

if (!["gemini", "kokoro", "fish", "polly", "elevenlabs"].includes(provider)) {
  console.error(`✗ unknown --provider "${provider}" (gemini|kokoro|fish|polly|elevenlabs)`);
  process.exit(1);
}

const targets = allKokoro
  ? listKokoroTargets().map((t) => t.scriptId)
  : [...(scriptFlag ? [scriptFlag] : []), ...positional].map((s) => s.trim()).filter(Boolean);

if (!targets.length) {
  console.error(
    "Usage: node scripts/tts/studio-generate.mjs --script=<id> --provider=gemini|kokoro|fish|polly|elevenlabs [--rewrite]\n" +
      "       node scripts/tts/studio-generate.mjs --all-kokoro --provider=gemini [--rewrite]",
  );
  process.exit(1);
}

console.log(`Will render ${targets.length} drill(s) with ${provider}: ${targets.join(", ")}`);

let failed = 0;
for (const raw of targets) {
  try {
    await generateOne(raw, { provider, rewrite });
  } catch (e) {
    failed += 1;
    console.error(`✗ ${raw}: ${e instanceof Error ? e.message : e}`);
  }
}

if (failed) {
  console.error(`\n✗ ${failed}/${targets.length} failed`);
  process.exit(1);
}
console.log(`\n✅ Done — ${targets.length} drill(s) on ${provider}`);
