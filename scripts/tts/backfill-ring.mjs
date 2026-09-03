#!/usr/bin/env node
/**
 * Add a phone ring to listening drills that already shipped.
 *
 * ~90 of our published Section 1 drills are phone calls whose recording cuts
 * from the narrator straight into a receptionist's greeting, because the cue
 * support in synth.mjs did not exist when they were rendered. Re-synthesizing
 * them would cost a full TTS run each, for a change that touches four seconds
 * of audio and no speech at all.
 *
 * So this does not re-synthesize. It fetches the published MP3, finds the
 * narrator's preparation pause by listening for it, splices the ring into the
 * tail of that pause, and writes the result to public/drills/audio/ — the same
 * place `synth.mjs --wire` leaves a fresh render, so the existing
 * `upload-r2.mjs` publishes it with no new plumbing.
 *
 * The splice point is computed exactly as synth.mjs computes it for a new
 * drill, so a backfilled recording and a freshly rendered one are indis-
 * tinguishable.
 *
 *   node scripts/tts/backfill-ring.mjs --dry              # report, touch nothing
 *   node scripts/tts/backfill-ring.mjs --only=s1-boat-hire
 *   node scripts/tts/backfill-ring.mjs --limit=5
 *   node scripts/tts/backfill-ring.mjs --room-tone        # also lay the bed under it
 *
 * It never uploads. Publishing stays an explicit, separate step:
 *   node scripts/tts/upload-r2.mjs <id>
 */
import { readFileSync, writeFileSync, existsSync, mkdirSync, readdirSync, copyFileSync } from "node:fs";
import { resolve, join, dirname } from "node:path";
import { execFileSync, spawnSync } from "node:child_process";
import { withLock } from "./lock.mjs";
import { sfxClip, roomToneMix } from "./sfx.mjs";

const HERE = dirname(new URL(import.meta.url).pathname);
const ROOT = resolve(HERE, "../..");
const SCRIPTS_DIR = join(ROOT, "src/data/tts/scripts");
const MANIFEST = join(ROOT, "src/data/tts/episodes.json");
const MANIFEST_LOCK = join(ROOT, ".tmp", "episodes.json.lock");
const PUBLIC_DIR = join(ROOT, "public/drills/audio");
const TMP = "/tmp/tts-backfill-ring";

const arg = (k, d) => { const a = process.argv.find((x) => x.startsWith(`--${k}=`)); return a ? a.slice(k.length + 3) : d; };
const flag = (k) => process.argv.includes(`--${k}`);
const DRY = flag("dry");
const FORCE = flag("force");
const ROOM_TONE = flag("room-tone");
const ONLY = arg("only", "");
const LIMIT = Number(arg("limit", "0")) || 0;
const CUE = arg("cue", "phone_ring");

/**
 * A drill is a phone call if its own context says so *or* its narrator says so.
 * Both are checked because neither is reliable alone — nine scripts describe a
 * phone call in `context` while the narrator only says "a conversation", and
 * twenty-three do the reverse with a bare title like "Boat Hire Options".
 */
const CTX_PHONE = /phone|telephone|calls? (?:the|a|an)\b|rings? up/i;
const NARRATOR_PHONE = /phone call|telephone (?:call|conversation|message)|phone conversation|telephoning|calls? (?:the|a|an)\b/i;

/**
 * A recorded message is a phone call that nobody answers — no handset, no
 * "hello". Ringing one and then thudding a receiver onto it would be wrong, so
 * these are reported for a human to cue by hand rather than guessed at.
 */
const RECORDED_MSG = /recorded (?:telephone )?(?:message|announcement|information)|answering machine/i;

function candidates() {
  const eps = JSON.parse(readFileSync(MANIFEST, "utf8"));
  const byId = new Map(eps.map((e) => [e.id, e]));
  const out = [];
  for (const f of readdirSync(SCRIPTS_DIR).filter((x) => x.endsWith(".json"))) {
    const s = JSON.parse(readFileSync(join(SCRIPTS_DIR, f), "utf8"));
    if (ONLY && s.id !== ONLY) continue;
    const ctx = String(s.context || "");
    const nar = String(s.turns?.[0]?.text || "");
    const isPhone = CTX_PHONE.test(ctx) || NARRATOR_PHONE.test(nar);
    if (!isPhone) { if (ONLY) console.error(`✗ ${ONLY} does not read as a phone call — pass --force to cue it anyway`); if (ONLY && !FORCE) process.exit(1); if (!FORCE) continue; }
    if (s.turns?.some((t) => t.sfxAfter) && !FORCE) { if (ONLY) console.log(`↩ ${s.id} already has a cue (use --force to redo)`); continue; }
    const ep = byId.get(s.id);
    if (!ep) { console.warn(`⚠ ${s.id}: no episode in the manifest — never rendered, nothing to patch`); continue; }
    out.push({ script: s, file: join(SCRIPTS_DIR, f), ep, recorded: RECORDED_MSG.test(ctx) || RECORDED_MSG.test(nar) });
  }
  return out;
}

/** Fetch the published MP3 once, cached under /tmp so a re-run is free. */
async function fetchAudio(ep) {
  mkdirSync(TMP, { recursive: true });
  const src = join(TMP, `${ep.id}.src.mp3`);
  if (existsSync(src) && readFileSync(src).length > 10_000) return src;
  const url = ep.audioUrl;
  if (!/^https?:/.test(url)) {
    const local = join(ROOT, "public", url.replace(/^\//, ""));
    if (!existsSync(local)) throw new Error(`local audio missing: ${local}`);
    copyFileSync(local, src);
    return src;
  }
  const r = await fetch(url);
  if (!r.ok) throw new Error(`fetch ${r.status} for ${url}`);
  writeFileSync(src, Buffer.from(await r.arrayBuffer()));
  return src;
}

/**
 * Find the narrator's preparation pause — the 4s hole the script asks for after
 * "you have some time to look at questions one to five".
 *
 * It is found by ear rather than by arithmetic: the turn wavs are long gone, and
 * their durations vary by provider, so there is no offset to compute. What is
 * reliable is that this is the first long silence in the file and nothing else
 * in a drill comes close — inter-turn gaps run 350–800ms against this one's
 * 2500–4000. Anything shorter than 2s, or later than 90s in, is not it, and the
 * drill is skipped rather than cued in the wrong place.
 */
function findPrepPause(mp3) {
  // silencedetect reports on stderr, not stdout — spawnSync so both are readable.
  const r = spawnSync("ffmpeg", ["-hide_banner", "-nostats", "-i", mp3, "-af", "silencedetect=noise=-45dB:d=1.8", "-f", "null", "-"], { encoding: "utf8", maxBuffer: 16 * 1024 * 1024 });
  const text = `${r.stdout || ""}${r.stderr || ""}`;
  const starts = [...text.matchAll(/silence_start:\s*([\d.]+)/g)].map((m) => +m[1]);
  const ends = [...text.matchAll(/silence_end:\s*([\d.]+)\s*\|\s*silence_duration:\s*([\d.]+)/g)].map((m) => ({ end: +m[1], dur: +m[2] }));
  for (let i = 0; i < Math.min(starts.length, ends.length); i++) {
    const { end, dur } = ends[i];
    if (dur >= 2.0 && starts[i] <= 90) return { start: starts[i], end, dur };
  }
  return null;
}

const dur = (f) => Number(execFileSync("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", f]).toString().trim());

/**
 * Splice the cue into the pause. The ring ends `tail` before the next voice —
 * the same arithmetic synth.mjs applies to a `gapAfterMs`, so backfilled and
 * freshly rendered drills land the cue in the same place.
 */
function splice(srcMp3, pause, clip, outMp3) {
  const tail = Math.min(0.3, pause.dur * 0.25);
  const cut = Math.max(0, pause.end - tail);
  const a = join(TMP, "a.wav"), b = join(TMP, "b.wav");
  const ff = (args) => execFileSync("ffmpeg", ["-y", "-hide_banner", "-loglevel", "error", ...args], { stdio: "ignore" });
  ff(["-i", srcMp3, "-af", `atrim=0:${cut},asetpts=N/SR/TB`, "-ar", "44100", "-ac", "1", a]);
  ff(["-i", srcMp3, "-af", `atrim=${cut},asetpts=N/SR/TB`, "-ar", "44100", "-ac", "1", b]);
  const graph = `[0][1][2]concat=n=3:v=0:a=1[dry];` + (ROOM_TONE ? roomToneMix() : `[dry]anull[out]`);
  ff(["-i", a, "-i", clip, "-i", b, "-filter_complex", graph, "-map", "[out]", "-ar", "44100", "-b:a", "128k", outMp3]);
  return { cut, tail };
}

// ── run ─────────────────────────────────────────────────────────────────────
const list = candidates();
const todo = LIMIT ? list.slice(0, LIMIT) : list;
console.log(`${list.length} drill(s) read as a phone call with no cue${LIMIT ? ` — processing ${todo.length}` : ""}${DRY ? " · DRY RUN" : ""}`);
const recorded = todo.filter((c) => c.recorded);
if (recorded.length) {
  console.log(`\n⚠ ${recorded.length} are recorded-message lines — a ring + handset pickup is wrong for these. Skipping; cue by hand if you want one:`);
  for (const c of recorded) console.log(`    ${c.script.id}`);
}

const ok = [], skipped = [];
for (const c of todo.filter((x) => !x.recorded)) {
  const id = c.script.id;
  try {
    const src = await fetchAudio(c.ep);
    const pause = findPrepPause(src);
    if (!pause) { skipped.push({ id, why: "no preparation pause ≥2s found in the first 90s" }); console.log(`  ✗ ${id}: no prep pause found — skipped`); continue; }
    if (DRY) { console.log(`  · ${id}: pause ${pause.start.toFixed(1)}–${pause.end.toFixed(1)}s (${pause.dur.toFixed(1)}s) → would cue at ${(pause.end - Math.min(0.3, pause.dur * 0.25)).toFixed(1)}s`); ok.push({ id }); continue; }

    mkdirSync(PUBLIC_DIR, { recursive: true });
    const clip = sfxClip(TMP, CUE, id);
    if (!clip) { console.error(`✗ unknown cue "${CUE}"`); process.exit(1); }
    const outMp3 = join(PUBLIC_DIR, `${id}.mp3`);
    const before = dur(src);
    const { cut } = splice(src, pause, clip, outMp3);
    const after = dur(outMp3);

    // Record the cue in the script so a future re-render keeps it, and so the
    // validator stops nominating this drill for backfill.
    const s = c.script;
    s.turns[0].sfxAfter = CUE;
    writeFileSync(c.file, JSON.stringify(s, null, 2) + "\n");

    // The manifest's duration now describes the file we just wrote, not the one
    // still on R2 — closed by the upload step below.
    withLock(MANIFEST_LOCK, () => {
      const eps = JSON.parse(readFileSync(MANIFEST, "utf8"));
      const row = eps.find((e) => e.id === id);
      if (row) row.durationSec = Math.round(after);
      writeFileSync(MANIFEST, JSON.stringify(eps, null, 2) + "\n");
    });

    ok.push({ id, cut, before, after });
    console.log(`  ✓ ${id}: ring at ${cut.toFixed(1)}s · ${before.toFixed(0)}s → ${after.toFixed(0)}s`);
  } catch (e) {
    skipped.push({ id, why: String(e.message || e).slice(0, 160) });
    console.log(`  ✗ ${id}: ${String(e.message || e).slice(0, 160)}`);
  }
}

console.log(`\n${ok.length} cued · ${skipped.length} skipped · ${recorded.length} recorded-message (left alone)`);
if (skipped.length) { console.log("\nSkipped:"); for (const s of skipped) console.log(`  ${s.id} — ${s.why}`); }
if (!DRY && ok.length) {
  console.log(
    `\n⚠ episodes.json now describes the local files, not what R2 is still serving.\n` +
    `  Publish to close the gap:\n    node scripts/tts/upload-r2.mjs ${ok.map((o) => o.id).join(" ")}`,
  );
}
