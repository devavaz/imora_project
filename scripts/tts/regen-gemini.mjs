#!/usr/bin/env node
/**
 * Re-render an existing listening drill with Gemini TTS (upgrade from Kokoro).
 * Keeps the same script JSON; only re-synths audio, rewires episodes.json, uploads R2.
 *
 *   node scripts/tts/regen-gemini.mjs s1-community-choir-kokoro
 *   node scripts/tts/regen-gemini.mjs s1-community-choir
 *   node scripts/tts/regen-gemini.mjs --all-kokoro
 *   node scripts/tts/regen-gemini.mjs s1-community-choir --rewrite   # agy rewrite first, then Gemini TTS
 *
 * Gemini TTS audio uses GEMINI_API_KEY (speech endpoint).
 * --rewrite uses agy CLI (COURSES_CLI) for script edits — subscription tokens, not Anthropic.
 */
import { readFileSync, writeFileSync, existsSync, unlinkSync, rmSync } from "node:fs";
import { resolve, join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { execFileSync } from "node:child_process";

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, "../..");
const SCRIPTS_DIR = join(ROOT, "src/data/tts/scripts");
const MANIFEST = join(ROOT, "src/data/tts/episodes.json");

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
      if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'")))
        v = v.slice(1, -1);
      if (SHELL_ENV_KEYS.has(k)) continue;
      if (override || process.env[k] === undefined) process.env[k] = v;
    }
  } catch {}
}
loadEnv(".env");
loadEnv(".env.local", { override: true });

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

function isKokoroVoice(voice) {
  return /^(bm_|bf_)/i.test(String(voice || ""));
}

function scriptHasKokoroVoices(scriptId) {
  const p = join(SCRIPTS_DIR, `${scriptId}.json`);
  if (!existsSync(p)) return false;
  try {
    const j = JSON.parse(readFileSync(p, "utf8"));
    const voices = Object.values(j.voices || {});
    return voices.some(isKokoroVoice);
  } catch {
    return false;
  }
}

function isKokoroEpisode(ep) {
  const rawId = String(ep?.id || "");
  const drillId = String(ep?.drill?.id || "");
  if (/-(kokoro|edge)$/.test(rawId) || /-(kokoro|edge)$/.test(drillId)) return true;
  if (/^tts-/.test(rawId) || /^tts-/.test(drillId)) return true;
  const credit = String(ep?.credit || "");
  if (/kokoro/i.test(credit)) return true;
  if (/kokoro/i.test(String(ep?.title || ""))) return true;
  return false;
}

/** Episode rows that still look Kokoro (legacy id or Kokoro credit). */
export function listKokoroTargets() {
  const episodes = existsSync(MANIFEST)
    ? JSON.parse(readFileSync(MANIFEST, "utf8"))
    : [];
  const byScript = new Map();

  for (const ep of episodes) {
    if (!isKokoroEpisode(ep)) continue;
    const rawId = String(ep?.id || "");
    if (!rawId) continue;
    const scriptId = resolveScriptId(rawId);
    const legacyId = /-(kokoro|edge)$/.test(rawId) || /^tts-/.test(rawId);
    const kokoroVoices = scriptHasKokoroVoices(scriptId);

    const prev = byScript.get(scriptId);
    if (prev && !legacyId) continue;
    byScript.set(scriptId, {
      episodeId: rawId,
      scriptId,
      title: String(ep.title || scriptId)
        .replace(/\s*·\s*Get9\s+Kokoro\s*$/i, "")
        .replace(/\s+Kokoro\s*$/i, "")
        .trim(),
      section: ep.section ?? null,
      durationSec: ep.durationSec ?? null,
      audioUrl: ep.audioUrl || ep.drill?.listening?.audioUrl || null,
      difficulty: ep.drill?.difficulty || null,
      questionType: ep.drill?.questionType || ep.drill?.group?.type || null,
      legacyId,
      kokoroVoices,
    });
  }

  return [...byScript.values()].sort((a, b) =>
    a.scriptId.localeCompare(b.scriptId),
  );
}

function purgeOldAudio(id) {
  const clean = cleanScriptId(id);
  const files = [
    join(ROOT, "public", "drills", "audio", `${id}.mp3`),
    join(ROOT, "public", "drills", "audio", `${clean}.mp3`),
    join(ROOT, "public", "tts-free", `${id}.mp3`),
    join(ROOT, "public", "tts-free", `${clean}.mp3`),
    join(ROOT, "public", "tts-free", `${clean}-kokoro.mp3`),
  ];
  let n = 0;
  for (const p of files) {
    if (existsSync(p)) {
      unlinkSync(p);
      n++;
    }
  }
  for (const dir of [
    join("/tmp/tts", id),
    join("/tmp/tts", clean),
    join("/tmp/tts-free", id),
    join("/tmp/tts-free", clean),
    join("/tmp/tts-free", `${clean}-kokoro`),
  ]) {
    if (existsSync(dir)) {
      rmSync(dir, { recursive: true, force: true });
      n++;
    }
  }
  console.log(`▸ Purged old local audio/tmp for ${clean}${n ? ` (${n} path(s))` : ""}`);
}

function regenOne(rawId, { rewrite = false } = {}) {
  const id = resolveScriptId(rawId);
  const scriptPath = join(SCRIPTS_DIR, `${id}.json`);
  if (!existsSync(scriptPath)) {
    throw new Error(`No script at ${scriptPath}`);
  }

  if (!process.env.GEMINI_API_KEY && !process.env.GEMINI_API_KEYS) {
    throw new Error("GEMINI_API_KEY (or GEMINI_API_KEYS) required for Gemini TTS");
  }

  console.log(`\n════ Regenerating ${id} → Gemini TTS${rewrite ? " (agy rewrite first)" : ""} ════`);

  if (rewrite) {
    console.log("▸ Rewrite via agy + Gemini synth …");
    execFileSync(
      "node",
      [join(HERE, "rewrite.mjs"), id, "--provider=gemini"],
      { cwd: ROOT, stdio: "inherit", env: process.env },
    );
    return;
  }

  purgeOldAudio(id);

  console.log("▸ Synth (gemini) + wire …");
  execFileSync(
    "node",
    [join(HERE, "synth.mjs"), `--script=${id}`, "--provider=gemini", "--wire"],
    { cwd: ROOT, stdio: "inherit", env: process.env },
  );

  console.log("▸ Upload R2 …");
  execFileSync(
    "node",
    [join(HERE, "upload-r2.mjs"), id, "--purge-legacy"],
    { cwd: ROOT, stdio: "inherit", env: process.env },
  );

  // Drop any leftover -kokoro twin if wire left a duplicate somehow
  if (existsSync(MANIFEST)) {
    const manifest = JSON.parse(readFileSync(MANIFEST, "utf8"));
    const legacy = new Set([
      `${id}-kokoro`,
      `${id}-edge`,
      `tts-${id}`,
      `tts-${id}-kokoro`,
      `tts-${id}-edge`,
    ]);
    const next = manifest.filter((e) => {
      if (e?.id === id) return true;
      return !legacy.has(e?.id) && !legacy.has(e?.drill?.id);
    });
    if (next.length !== manifest.length) {
      writeFileSync(MANIFEST, JSON.stringify(next, null, 2) + "\n");
      console.log(`▸ Removed ${manifest.length - next.length} legacy manifest row(s)`);
    }
  }

  console.log(`✅ ${id} · Gemini TTS live`);
}

// ── CLI (skip when imported) ─────────────────────────────────────────────────
const isMain =
  Boolean(process.argv[1]) &&
  resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isMain) {
  const args = process.argv.slice(2);
  const rewrite = args.includes("--rewrite");
  const allKokoro = args.includes("--all-kokoro");
  const targets = args.filter((a) => !a.startsWith("-"));

  if (!allKokoro && !targets.length) {
    console.error(
      "Usage: node scripts/tts/regen-gemini.mjs <script-id> [--rewrite]\n" +
        "       node scripts/tts/regen-gemini.mjs --all-kokoro [--rewrite]",
    );
    process.exit(1);
  }

  const ids = allKokoro
    ? listKokoroTargets().map((t) => t.scriptId)
    : targets;

  if (!ids.length) {
    console.log("Nothing to regenerate.");
    process.exit(0);
  }

  console.log(`Will regenerate ${ids.length} drill(s): ${ids.join(", ")}`);
  let failed = 0;
  for (const raw of ids) {
    try {
      regenOne(raw, { rewrite });
    } catch (e) {
      failed++;
      console.error(`✗ ${raw}: ${e instanceof Error ? e.message : e}`);
    }
  }
  if (failed) {
    console.error(`\n✗ ${failed}/${ids.length} failed`);
    process.exit(1);
  }
  console.log(`\n✅ Done — ${ids.length} drill(s) on Gemini TTS`);
}
