#!/usr/bin/env node
/**
 * Give a drill that is already live the fixed Gemini announcer, without
 * re-rendering its speakers.
 *
 * Takes the published MP3, finds where the opening Narrator line ends (the 4s
 * question-reading pause after it) and where the closing Narrator line starts
 * (the last pause before the final speech), and replaces just those two lines
 * with gemini-narrator.mjs clips. Everything between — speakers, gaps, sound
 * cues, room tone — is the original audio, untouched.
 *
 * The live file is replaced only after the splice passes its checks and the
 * upload succeeds; any failure leaves the old audio live. The pre-swap MP3 is
 * kept as .tmp/tts-studio/<id>-<provider>.orig.mp3.
 *
 *   node scripts/tts/narrator-swap.mjs <id> [<id> …]
 *   node scripts/tts/narrator-swap.mjs <id> --dry-run   # splice to .narrator-preview.mp3, no upload
 *   node scripts/tts/narrator-swap.mjs <id> --force     # redo a drill already swapped
 */
import { readFileSync, writeFileSync, existsSync, mkdirSync, copyFileSync, statSync, rmSync } from "node:fs";
import { resolve, join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { execFileSync, spawnSync } from "node:child_process";
import { withLock } from "./lock.mjs";
import { roomToneMix } from "./sfx.mjs";
import { loadEpisodes, saveEpisode } from "../lib/tts-episodes.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, "../..");
const SCRIPTS_DIR = join(ROOT, "src/data/tts/scripts");
const STUDIO_DIR = join(ROOT, ".tmp", "tts-studio");
const META_PATH = join(STUDIO_DIR, "meta.json");

function loadEnv(file, { override = false } = {}) {
  try {
    for (const line of readFileSync(resolve(ROOT, file), "utf-8").split("\n")) {
      const t = line.trim();
      if (!t || t.startsWith("#")) continue;
      const i = t.indexOf("=");
      if (i === -1) continue;
      const k = t.slice(0, i).trim();
      let v = t.slice(i + 1).trim();
      if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) v = v.slice(1, -1);
      if (override || process.env[k] === undefined) process.env[k] = v;
    }
  } catch {}
}
loadEnv(".env");
loadEnv(".env.local", { override: true });

// Imported after the env load so the narrator module sees GEMINI_* / TTS_NARRATOR_VOICE.
const { geminiNarratorWav, NARRATOR_VOICE } = await import("./gemini-narrator.mjs");

const LEAD_MS = 250; // synth.mjs lead-in
const TAIL_MS = 400; // synth.mjs tail

// ── helpers ─────────────────────────────────────────────────────────────────
function usableFile(p) {
  try {
    return existsSync(p) && statSync(p).size > 1000;
  } catch {
    return false;
  }
}

function ff(args) {
  execFileSync("ffmpeg", ["-y", "-hide_banner", "-loglevel", "error", ...args], { stdio: "inherit" });
}

function duration(file) {
  return Number(
    execFileSync("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", file])
      .toString()
      .trim(),
  );
}

/** Room tone sits around -46 dBFS, so -40 dB separates it cleanly from speech. */
function silences(wav) {
  const r = spawnSync("ffmpeg", ["-hide_banner", "-i", wav, "-af", "silencedetect=noise=-40dB:d=0.18", "-f", "null", "-"], {
    encoding: "utf8",
  });
  const out = [];
  let start = null;
  for (const line of String(r.stderr).split("\n")) {
    const s = line.match(/silence_start: ([\d.]+)/);
    if (s) start = Number(s[1]);
    const e = line.match(/silence_end: ([\d.]+)/);
    if (e && start != null) {
      out.push({ start, end: Number(e[1]) });
      start = null;
    }
  }
  if (start != null) out.push({ start, end: Infinity }); // trailing silence to EOF
  return out;
}

/** Rough spoken length of a line at IELTS pace — only used as a sanity window. */
function estSec(text) {
  return String(text).split(/\s+/).filter(Boolean).length / 2.6;
}

function sil(dir, ms) {
  const f = join(dir, `sil-${ms}.wav`);
  if (!existsSync(f)) ff(["-f", "lavfi", "-i", "anullsrc=r=44100:cl=mono", "-t", String(ms / 1000), f]);
  return f;
}

function concatWavs(dir, name, files) {
  const list = join(dir, `${name}.txt`);
  writeFileSync(list, files.map((f) => `file '${f}'`).join("\n"));
  const out = join(dir, `${name}.wav`);
  ff(["-f", "concat", "-safe", "0", "-i", list, "-ar", "44100", "-ac", "1", "-c:a", "pcm_s16le", out]);
  return out;
}

function withRoomTone(dir, name, dry) {
  const out = join(dir, `${name}-rt.wav`);
  ff(["-i", dry, "-filter_complex", `[0:a]anull[dry];${roomToneMix()}`, "-map", "[out]", "-ar", "44100", "-ac", "1", "-c:a", "pcm_s16le", out]);
  return out;
}

// ── studio meta / episodes ──────────────────────────────────────────────────
function readMeta() {
  try {
    const raw = JSON.parse(readFileSync(META_PATH, "utf8"));
    return { version: 1, ...raw, drills: raw.drills || {} };
  } catch {
    return { version: 1, drills: {} };
  }
}

function patchMeta(scriptId, provider, patch) {
  withLock(join(STUDIO_DIR, "meta.json.lock"), () => {
    const meta = readMeta();
    const row = meta.drills[scriptId] || {};
    row[provider] = { ...(row[provider] || {}), ...patch };
    row.publishedProvider = provider;
    // The re-voiced intro says Get9 (gemini-narrator.mjs), so the old brand is gone.
    delete row.introSaysImora;
    meta.drills[scriptId] = row;
    mkdirSync(STUDIO_DIR, { recursive: true });
    writeFileSync(META_PATH, JSON.stringify({ ...meta, updatedAt: new Date().toISOString() }, null, 2) + "\n");
  });
}

function findEpisode(scriptId) {
  const eps = loadEpisodes().filter((e) => e?.id === scriptId || e?.drill?.id === scriptId);
  return eps.find((e) => e.id === scriptId) || eps[0] || null;
}

const PROVIDERS = ["kokoro", "gemini", "fish", "polly", "elevenlabs"];

function liveProvider(scriptId, ep) {
  const side = readMeta().drills[scriptId]?.publishedProvider;
  if (PROVIDERS.includes(side)) return side;
  const tagged = String(ep?.ttsProvider || "").toLowerCase();
  if (PROVIDERS.includes(tagged)) return tagged;
  const credit = String(ep?.credit || "");
  if (/gemini/i.test(credit)) return "gemini";
  if (/polly/i.test(credit)) return "polly";
  if (/fish/i.test(credit)) return "fish";
  if (/eleven/i.test(credit)) return "elevenlabs";
  return "kokoro";
}

/** The MP3 students hear now: the studio cache it was published from, else R2. */
async function fetchLive(scriptId, provider, ep, dest) {
  const cached = join(STUDIO_DIR, `${scriptId}-${provider}.mp3`);
  if (usableFile(cached)) {
    copyFileSync(cached, dest);
    return `studio cache (${provider})`;
  }
  const url = String(ep?.audioUrl || ep?.drill?.listening?.audioUrl || "");
  if (!/^https?:\/\//i.test(url)) throw new Error("no live audio URL");
  const res = await fetch(url, { cache: "no-store" });
  if (!res.ok) throw new Error(`fetch ${res.status} ${url}`);
  const buf = Buffer.from(await res.arrayBuffer());
  if (buf.length < 1000) throw new Error("live audio too small");
  writeFileSync(dest, buf);
  return url;
}

// ── the splice ──────────────────────────────────────────────────────────────
/**
 * Locate the two narrator lines in the live audio.
 * intro: from the first speech to the start of the long question-reading pause.
 * outro: the last speech run, found as the latest pause whose following speech
 *        is about as long as the closing line should be (a comma pause inside
 *        the line leaves too little speech after it and is skipped).
 */
function locate(script, wav) {
  const turns = script.turns;
  const total = duration(wav);
  const sil = silences(wav);

  const lead = sil[0] && sil[0].start < 0.05 ? sil[0].end : 0;
  const gap0 = (turns[0].gapAfterMs ?? 700) / 1000;
  if (gap0 < 2) throw new Error(`intro pause is only ${gap0}s — too short to find safely`);
  const introGap = sil.find((s) => s.start > lead + 0.5 && s.end - s.start >= Math.max(1.5, gap0 * 0.6));
  if (!introGap) throw new Error("could not find the pause after the intro");
  const introEnd = introGap.start;
  const introEst = estSec(turns[0].text);
  const introLen = introEnd - lead;
  if (introLen < introEst * 0.45 || introLen > introEst * 2.2) {
    throw new Error(`intro looks wrong: ${introLen.toFixed(1)}s of speech, expected ~${introEst.toFixed(1)}s`);
  }

  const last = turns[turns.length - 1];
  if (turns.length < 3 || last.speaker !== "Narrator") return { total, introEnd, outroStart: null };
  if (turns[turns.length - 2].sfxAfter) throw new Error("sound cue before the outro — splice by hand");

  const trailing = sil.find((s) => s.end === Infinity || s.end >= total - 0.05);
  const speechEnd = trailing ? trailing.start : total;
  const prev = turns[turns.length - 2];
  const prevGap = (prev.gapAfterMs ?? (prev.speaker === "Narrator" ? 700 : 350)) / 1000;
  const outroEst = estSec(last.text);
  let outroStart = null;
  const cands = sil.filter(
    (s) => s !== trailing && s.start > introGap.end && s.end < speechEnd - 0.3 && s.end - s.start >= Math.max(0.18, prevGap * 0.5),
  );
  for (let k = cands.length - 1; k >= 0; k--) {
    const after = speechEnd - cands[k].end;
    if (after < outroEst * 0.45) continue;
    if (after <= outroEst * 2.2) outroStart = cands[k].end;
    break;
  }
  if (outroStart == null) throw new Error("could not find the closing narrator line");
  return { total, introEnd, outroStart };
}

async function swapOne(scriptId, { dryRun, force }) {
  const scriptPath = join(SCRIPTS_DIR, `${scriptId}.json`);
  if (!existsSync(scriptPath)) throw new Error(`no script at ${scriptPath}`);
  const script = JSON.parse(readFileSync(scriptPath, "utf8"));
  if (script.turns?.[0]?.speaker !== "Narrator") throw new Error("script does not open with a Narrator line");

  const ep = findEpisode(scriptId);
  if (!ep || ep.needsAudio) throw new Error("no live audio for this drill");
  const provider = liveProvider(scriptId, ep);
  const row = readMeta().drills[scriptId];
  // A drill still saying "Imora" is redone even if swapped: that swap predates the Get9 opener.
  if (!force && !dryRun && row?.[provider]?.narrator === "gemini" && !row?.introSaysImora) {
    console.log(`▸ ${scriptId} already has the Gemini narrator — skipped (--force to redo)`);
    return "skipped";
  }

  const work = join("/tmp/tts-narrator", scriptId);
  rmSync(work, { recursive: true, force: true });
  mkdirSync(work, { recursive: true });

  const srcMp3 = join(work, "live.mp3");
  console.log(`▸ live audio (${provider}) ← ${await fetchLive(scriptId, provider, ep, srcMp3)}`);
  const srcWav = join(work, "live.wav");
  ff(["-i", srcMp3, "-ar", "44100", "-ac", "1", "-c:a", "pcm_s16le", srcWav]);

  const { total, introEnd, outroStart } = locate(script, srcWav);
  console.log(
    `▸ intro ends ${introEnd.toFixed(2)}s` +
      (outroStart != null ? ` · outro starts ${outroStart.toFixed(2)}s` : " · no closing narrator line") +
      ` · ${total.toFixed(1)}s total`,
  );

  const last = script.turns[script.turns.length - 1];
  console.log(`▸ narrator: Gemini ${NARRATOR_VOICE}`);
  const introWav = await geminiNarratorWav(script.turns[0].text);
  const outroWav = outroStart != null ? await geminiNarratorWav(last.text) : null;

  // Keep the original from the end of the intro speech — that keeps its
  // question-reading pause and any sound cue inside it exactly as they were.
  const middle = join(work, "middle.wav");
  ff(["-i", srcWav, "-af", `atrim=start=${introEnd}${outroStart != null ? `:end=${outroStart}` : ""},asetpts=N/SR/TB`, "-c:a", "pcm_s16le", middle]);

  const head = withRoomTone(work, "head", concatWavs(work, "head-dry", [sil(work, LEAD_MS), introWav]));
  const pieces = [head, middle];
  if (outroWav) {
    const after = last.gapAfterMs ?? 800;
    pieces.push(withRoomTone(work, "tail", concatWavs(work, "tail-dry", [outroWav, sil(work, after), sil(work, TAIL_MS)])));
  }
  const spliced = concatWavs(work, "spliced", pieces);
  const outMp3 = join(work, `${scriptId}.mp3`);
  ff(["-i", spliced, "-ar", "44100", "-b:a", "128k", outMp3]);
  const newDur = duration(outMp3);
  if (!Number.isFinite(newDur) || Math.abs(newDur - total) > 25) {
    throw new Error(`spliced length ${newDur.toFixed(1)}s is far from the original ${total.toFixed(1)}s — not publishing`);
  }
  console.log(`Stitched → ${outMp3} (${Math.floor(newDur / 60)}:${String(Math.round(newDur % 60)).padStart(2, "0")})`);

  mkdirSync(STUDIO_DIR, { recursive: true });
  if (dryRun) {
    const preview = join(STUDIO_DIR, `${scriptId}-${provider}.narrator-preview.mp3`);
    copyFileSync(outMp3, preview);
    console.log(`▸ dry run — preview at ${preview}`);
    return "preview";
  }

  // Keep the pre-swap audio once, for rollback.
  const backup = join(STUDIO_DIR, `${scriptId}-${provider}.orig.mp3`);
  if (!existsSync(backup)) copyFileSync(srcMp3, backup);

  // Publish the way studio-generate does: public copy → upload-r2 overwrites
  // audio/<id>.mp3. Until that upload succeeds, students keep the old audio.
  console.log("▸ upload R2 …");
  const publicDir = join(ROOT, "public", "drills", "audio");
  mkdirSync(publicDir, { recursive: true });
  copyFileSync(outMp3, join(publicDir, `${scriptId}.mp3`));
  execFileSync("node", [join(HERE, "upload-r2.mjs"), scriptId, "--purge-legacy"], {
    cwd: ROOT,
    stdio: "inherit",
    env: { ...process.env, TTS_STUDIO_PROVIDER: provider },
  });

  copyFileSync(outMp3, join(STUDIO_DIR, `${scriptId}-${provider}.mp3`));
  const durationSec = Math.round(newDur);
  patchMeta(scriptId, provider, {
    narrator: "gemini",
    narratorAt: new Date().toISOString(),
    bytes: statSync(outMp3).size,
    durationSec,
  });
  withLock(join(ROOT, ".tmp", "episodes.json.lock"), () => {
    const cur = findEpisode(scriptId);
    if (cur && cur.durationSec !== durationSec) saveEpisode({ ...cur, durationSec });
  });
  rmSync(work, { recursive: true, force: true });
  console.log(`✅ ${scriptId} · Gemini narrator live`);
  return "done";
}

// ── main ────────────────────────────────────────────────────────────────────
const args = process.argv.slice(2);
const dryRun = args.includes("--dry-run");
const force = args.includes("--force");
const ids = args.filter((a) => !a.startsWith("-")).map((s) => s.trim()).filter(Boolean);
if (!ids.length) {
  console.error("Usage: node scripts/tts/narrator-swap.mjs <id> [<id> …] [--dry-run] [--force]");
  process.exit(1);
}

console.log(`Will give ${ids.length} drill(s) the Gemini narrator: ${ids.join(", ")}`);
let failed = 0;
let i = 0;
for (const id of ids) {
  i += 1;
  console.log(`\n════ ${i}/${ids.length} ${id} ════`);
  try {
    await swapOne(id, { dryRun, force });
  } catch (e) {
    failed += 1;
    console.error(`✗ ${id}: ${e instanceof Error ? e.message : e} — old audio stays live`);
  }
}
if (failed) {
  console.error(`\n✗ ${failed}/${ids.length} failed`);
  process.exit(1);
}
console.log(`\n✅ Done — ${ids.length} drill(s) on the Gemini narrator`);
