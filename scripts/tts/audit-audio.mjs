#!/usr/bin/env node
/**
 * Listen to a rendered drill and check every completion answer is audible.
 *
 * The validator proves the answer is in the *script*. This proves it survived
 * the *voice*: Fish read "ME14" as the word "me" + fourteen, which no script
 * check can see. Runs whisper.cpp locally (free, ~15 s per drill).
 *
 *   node scripts/tts/audit-audio.mjs s1-local-history-society-table   # live audio vs live questions
 *   node scripts/tts/audit-audio.mjs <id> --mp3=/path/to/render.mp3  # a render vs the script
 *   node scripts/tts/audit-audio.mjs <id> --json      # machine-readable
 *
 * Exit 0 always — this is a report. `missing` lists answers not heard.
 * Needs `whisper-cli` + a ggml model (WHISPER_MODEL, default ~/.whisper-models/ggml-base.en.bin).
 */
import { existsSync, readFileSync, mkdtempSync, rmSync, mkdirSync, readdirSync } from "node:fs";
import { join, resolve, dirname } from "node:path";
import { tmpdir, homedir } from "node:os";
import { execFileSync, spawnSync } from "node:child_process";
import { ONES, TENS } from "../lib/spoken-numbers.mjs";

const HERE = dirname(new URL(import.meta.url).pathname);
const ROOT = resolve(HERE, "../..");
const MODEL = process.env.WHISPER_MODEL || join(homedir(), ".whisper-models", "ggml-base.en.bin");

const ORDINALS = {
  first: 1, second: 2, third: 3, fourth: 4, fifth: 5, sixth: 6, seventh: 7, eighth: 8, ninth: 9,
  tenth: 10, eleventh: 11, twelfth: 12, thirteenth: 13, fourteenth: 14, fifteenth: 15, sixteenth: 16,
  seventeenth: 17, eighteenth: 18, nineteenth: 19, twentieth: 20, thirtieth: 30,
};

/** Collapse text to a comparable stream: lowercase words, number words → digits. */
export function canon(text) {
  let t = String(text).toLowerCase()
    .replace(/£/g, " ")
    .replace(/(\d)(st|nd|rd|th)\b/g, "$1")
    .replace(/(\d)[.:](\d\d)\b/g, "$1$2")
    .replace(/[^a-z0-9' ]+/g, " ");
  const words = t.split(/\s+/).filter(Boolean);
  const out = [];
  for (let i = 0; i < words.length; i++) {
    const w = words[i];
    if (w in ORDINALS) { out.push(String(ORDINALS[w])); continue; }
    if (w in TENS) {
      const next = words[i + 1];
      if (next in ONES && ONES[next] > 0 && ONES[next] < 10) { out.push(String(TENS[w] + ONES[next])); i++; continue; }
      if (next in ORDINALS && ORDINALS[next] < 10) { out.push(String(TENS[w] + ORDINALS[next])); i++; continue; }
      out.push(String(TENS[w])); continue;
    }
    if (w in ONES && !["o", "oh"].includes(w)) { out.push(String(ONES[w])); continue; }
    out.push(w.replace(/'s$/, ""));
  }
  // "oh" is zero only inside a dictated number ("oh seven seven…"), and
  // "double seven" is two sevens.
  for (let i = 0; i < out.length; i++) {
    const nearDigit = /^\d+$/.test(out[i - 1] || "") || /^\d+$/.test(out[i + 1] || "");
    if ((out[i] === "oh" || out[i] === "o") && nearDigit) out[i] = "0";
    if (out[i] === "double" && /^\d$/.test(out[i + 1] || "")) out[i] = out[i + 1];
  }
  return out.join(" ").replace(/\b(\d) (\d{2})\b/g, "$1$2"); // "7 30" → "730"
}

export function auditDrill(id, { mp3 } = {}) {
  const script = JSON.parse(readFileSync(join(ROOT, "src/data/tts/scripts", `${id}.json`), "utf8"));
  const type = script.drill?.group?.type || "";
  let answers = script.drill?.answers || {};
  // An explicit render is judged against the script it was made from; with no
  // file given, the live R2 audio is judged against the live episode.
  let file = mp3 || null;
  const work = mkdtempSync(join(tmpdir(), "audit-"));
  try {
    if (!file) {
      // Live audio is judged against the live questions — the script on disk may
      // be a newer, not-yet-generated rewrite.
      const ep = JSON.parse(readFileSync(join(ROOT, "content/tts/episodes", `${id}.json`), "utf8"));
      const url = ep.audioUrl;
      if (!/^https?:/.test(url || "")) return { id, skipped: "no audio found" };
      answers = ep.drill?.answers || answers;
      file = join(work, "remote.mp3");
      execFileSync("curl", ["-sfL", "-o", file, url]);
    }
    if (!existsSync(MODEL)) return { id, skipped: `no whisper model at ${MODEL}` };
    const wav = join(work, "a.wav");
    execFileSync("ffmpeg", ["-y", "-i", file, "-ar", "16000", "-ac", "1", wav], { stdio: "ignore" });
    // One pass over a whole drill drops whole stretches after the long write-
    // pauses (measured: 606 of 749 words heard). Cutting at the drill's own
    // silences and transcribing each piece hears ~99%.
    const sd = spawnSync("ffmpeg", ["-i", wav, "-af", "silencedetect=n=-40dB:d=0.35", "-f", "null", "-"], { encoding: "utf8" }).stderr;
    const cuts = [];
    let start = null;
    for (const m of sd.matchAll(/silence_(start|end): ([\d.]+)/g)) {
      if (m[1] === "start") start = Number(m[2]);
      else if (start != null) { cuts.push(((start + Number(m[2])) / 2).toFixed(2)); start = null; }
    }
    const chunkDir = join(work, "chunks");
    mkdirSync(chunkDir);
    execFileSync("ffmpeg", ["-loglevel", "error", "-i", wav, ...(cuts.length ? ["-f", "segment", "-segment_times", cuts.join(",")] : ["-f", "segment", "-segment_time", "25"]), "-c", "copy", join(chunkDir, "%03d.wav")]);
    const chunks = readdirSync(chunkDir).sort().flatMap((f) => ["-f", join(chunkDir, f)]);
    const heard = execFileSync("whisper-cli", ["-m", MODEL, ...chunks, "-nt", "-np"], {
      encoding: "utf8", stdio: ["ignore", "pipe", "ignore"], maxBuffer: 1 << 24,
    });
    const h = ` ${canon(heard)} `;
    const results = [];
    for (const [n, v] of Object.entries(answers)) {
      const vals = (Array.isArray(v) ? v : [v]).map(String);
      if (vals.every((x) => /^[A-Za-z]$/.test(x.trim()))) continue; // letter answers aren't spoken
      // Codes are dictated letter-by-letter; compare with spaces removed.
      const hit = vals.some((x) => {
        const c = canon(x);
        if (!c) return false;
        if (h.includes(` ${c} `) || h.includes(` ${c}s `)) return true;
        const squash = c.replace(/\s+/g, "");
        return squash.length >= 4 && h.replace(/\s+/g, "").includes(squash);
      });
      results.push({ n: Number(n), answer: vals[0], heard: hit });
    }
    return { id, type, missing: results.filter((r) => !r.heard).map((r) => `Q${r.n} "${r.answer}"`), results };
  } finally {
    rmSync(work, { recursive: true, force: true });
  }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const id = process.argv.slice(2).find((a) => !a.startsWith("--"));
  const mp3 = process.argv.find((a) => a.startsWith("--mp3="))?.slice(6);
  if (!id) { console.error("Usage: node scripts/tts/audit-audio.mjs <id> [--mp3=file] [--json]"); process.exit(1); }
  const r = auditDrill(id, { mp3 });
  if (process.argv.includes("--json")) { console.log(JSON.stringify(r)); process.exit(0); }
  if (r.skipped) { console.log(`~ ${id}: audit skipped — ${r.skipped}`); process.exit(0); }
  if (!r.missing.length) console.log(`✓ ${id}: all ${r.results.length} completion answers heard in the audio`);
  else console.log(`⚠ ${id}: not heard in the audio — ${r.missing.join(", ")} (check the render before students do)`);
}
