/**
 * Give every word of a script we wrote a time in the audio we rendered from it.
 *
 * Whisper reports word timestamps for what it *heard*; we need timestamps for
 * what we *wrote*. The two sequences are near-identical — we authored the text
 * the voice read — but not identical: a recogniser writes a spelled-out number
 * as digits, drops a contraction, or splits one word into two. So a longest
 * common subsequence pins the words Whisper got right and everything between
 * two pinned words is interpolated across the gap. A misheard word then costs
 * a fraction of a second rather than the whole line.
 *
 * Lifted out of `scripts/tts/align-answers.ts` when the shadowing drill needed
 * the same alignment for a different purpose (a karaoke highlight rather than
 * an answer replay). One aligner, because the failure mode of two is that the
 * fix for a mis-heard contraction lands in only one of them.
 */
import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, rmSync } from "node:fs";
import { basename, join } from "node:path";

/** Lowercase, strip punctuation, collapse space — the form both sides compare in. */
export function normaliseWord(s) {
  return String(s)
    .toLowerCase()
    .replace(/[‘’]/g, "'")
    .replace(/[^a-z0-9' ]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * The words of our own text, each with where it sits in the string.
 *
 * @param {string} text
 * @returns {{ text: string; start: number; end: number }[]}
 */
export function scriptWords(text) {
  /** @type {{ text: string; start: number; end: number }[]} */
  const out = [];
  const re = /[A-Za-z0-9'’]+/g;
  let m;
  while ((m = re.exec(text))) {
    const word = normaliseWord(m[0]);
    if (word) out.push({ text: word, start: m.index, end: m.index + m[0].length });
  }
  return out;
}

/**
 * Word timestamps from the `whisper` CLI, cached beside the audio.
 *
 * The JSON is the resumable artefact — a second run over the same clip never
 * pays for the transcription twice. The cache key is the audio file's own
 * basename because that is what the CLI names its output; keying it on
 * anything else reads a file whisper never wrote.
 *
 * `force` is for a re-render: the audio at this path is new, so a JSON left
 * from the previous take would time it with the old clip's onsets.
 *
 * @param {string} audioPath
 * @param {{ model?: string; cacheDir: string; force?: boolean }} opts
 * @returns {{ word: string; start: number; end: number }[]}
 */
export function whisperWords(audioPath, { model = "base", cacheDir, force = false }) {
  mkdirSync(cacheDir, { recursive: true });
  const jsonPath = join(cacheDir, `${basename(audioPath).replace(/\.[^.]+$/, "")}.json`);
  if (force) rmSync(jsonPath, { force: true });
  if (!existsSync(jsonPath)) {
    const res = spawnSync(
      "whisper",
      [audioPath, "--model", model, "--language", "en", "--word_timestamps", "True",
       "--output_format", "json", "--output_dir", cacheDir, "--verbose", "False"],
      { encoding: "utf8", maxBuffer: 64 * 1024 * 1024 },
    );
    if (res.status !== 0) throw new Error(`whisper failed (${res.status}) — ${String(res.stderr).slice(0, 200)}`);
  }
  const json = JSON.parse(readFileSync(jsonPath, "utf8"));
  /** @type {{ word: string; start: number; end: number }[]} */
  const out = [];
  for (const seg of json.segments ?? []) {
    for (const w of seg.words ?? []) {
      const word = String(w.word ?? "").trim();
      if (word) out.push({ word, start: Number(w.start), end: Number(w.end) });
    }
  }
  return out;
}

/** Seconds of audio, from ffprobe. */
export function audioSeconds(path) {
  const out = execFileSync(
    "ffprobe",
    ["-v", "error", "-show_entries", "format=duration", "-of", "default=nw=1:nk=1", path],
    { encoding: "utf8" },
  );
  return Number(Number(out.trim()).toFixed(2));
}

/**
 * A time for every word of `script`, aligned against what Whisper `heard`.
 *
 * @param {{ text: string }[]} script
 * @param {{ word: string; start: number }[]} heard
 * @returns {(number | null)[]}
 */
export function timeLine(script, heard) {
  const a = script.map((w) => w.text);
  const b = heard.map((w) => normaliseWord(w.word).replace(/\s+/g, ""));

  // LCS over word tokens. A listening script tops out near 1,200 words a side,
  // so the straightforward O(n·m) table is a few million cells — well inside
  // what a one-off alignment run can spend, and far easier to trust than a
  // heuristic.
  const n = a.length;
  const m = b.length;
  const dp = new Uint32Array((n + 1) * (m + 1));
  const at = (i, j) => i * (m + 1) + j;
  for (let i = n - 1; i >= 0; i--) {
    for (let j = m - 1; j >= 0; j--) {
      dp[at(i, j)] =
        a[i] === b[j] ? dp[at(i + 1, j + 1)] + 1 : Math.max(dp[at(i + 1, j)], dp[at(i, j + 1)]);
    }
  }

  /** @type {(number | null)[]} */
  const times = new Array(n).fill(null);
  let i = 0;
  let j = 0;
  while (i < n && j < m) {
    if (a[i] === b[j]) {
      times[i] = heard[j].start;
      i++;
      j++;
    } else if (dp[at(i + 1, j)] >= dp[at(i, j + 1)]) i++;
    else j++;
  }

  // Fill the gaps: before the first anchor, after the last, and evenly between.
  const anchors = times.map((t, k) => (t === null ? -1 : k)).filter((k) => k >= 0);
  if (!anchors.length) return times;
  const first = anchors[0];
  const last = anchors[anchors.length - 1];
  for (let k = 0; k < first; k++) times[k] = times[first];
  for (let k = last + 1; k < n; k++) times[k] = times[last];
  for (let p = 0; p < anchors.length - 1; p++) {
    const lo = anchors[p];
    const hi = anchors[p + 1];
    if (hi - lo <= 1) continue;
    const t0 = times[lo];
    const t1 = times[hi];
    for (let k = lo + 1; k < hi; k++) times[k] = t0 + ((t1 - t0) * (k - lo)) / (hi - lo);
  }
  return times;
}

/** How many of our words Whisper actually pinned — the alignment's confidence. */
export function anchorRatio(script, heard) {
  const a = script.map((w) => w.text);
  const b = new Set(heard.map((w) => normaliseWord(w.word).replace(/\s+/g, "")));
  if (!a.length) return 0;
  return a.filter((w) => b.has(w)).length / a.length;
}
