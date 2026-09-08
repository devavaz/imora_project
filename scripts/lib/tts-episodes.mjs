/**
 * The TTS listening catalogue on disk: `content/tts/episodes/<id>.json`, one
 * file per episode. Every script that reads or writes an episode goes through
 * here, and `src/lib/content/tts.ts` is the app's door onto the same files.
 *
 * It was one `src/data/tts/episodes.json` of 458 episodes and 3.4MB, and the
 * cost was paid three times over. The app parsed all 458 transcripts, question
 * groups and answer keys on every cold start to serve the one drill a reader
 * opened. It was read with `fs`, so it needed a hand-kept
 * `outputFileTracingIncludes` entry, and a missing one is silent. And every
 * synth, upload and rewrite rewrote a 3.4MB blob, so "what changed in this
 * episode" was an unreadable diff and another 3.4MB object in the pack.
 *
 * One file per episode is one row per change, a lazy import per drill, and
 * nothing to remember in `next.config.ts`.
 *
 * Ordering is the index's business (`gen-episodes-index.mjs`); files carry
 * none, so `loadEpisodes` sorts by id to keep script output stable.
 */
import { existsSync, mkdirSync, readdirSync, readFileSync, unlinkSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
export const EPISODES_DIR = join(ROOT, "content/tts/episodes");

const SAFE_ID = /^[A-Za-z0-9_-]+$/;

export function episodePath(id) {
  if (!SAFE_ID.test(id)) throw new Error(`Unsafe episode id: ${id}`);
  return join(EPISODES_DIR, `${id}.json`);
}

/** Every episode on disk, sorted by id. */
export function loadEpisodes() {
  if (!existsSync(EPISODES_DIR)) return [];
  return readdirSync(EPISODES_DIR)
    .filter((f) => f.endsWith(".json"))
    .sort()
    .map((f) => JSON.parse(readFileSync(join(EPISODES_DIR, f), "utf8")));
}

export function loadEpisode(id) {
  const path = episodePath(id);
  return existsSync(path) ? JSON.parse(readFileSync(path, "utf8")) : null;
}

/**
 * Write one episode. The file *is* the episode; the only derived thing is
 * `episodes-index.json`, which `tts:gen-index` (and prebuild) rebuilds.
 */
export function saveEpisode(episode) {
  if (!episode?.id) throw new Error("Episode has no id");
  mkdirSync(EPISODES_DIR, { recursive: true });
  writeFileSync(episodePath(episode.id), `${JSON.stringify(episode, null, 2)}\n`);
}

/**
 * Write a whole list back.
 *
 * The scripts this replaced all did read-modify-write over one array, so this
 * is the shape they expect — but it only touches files whose contents actually
 * changed, because rewriting 458 files to edit one turns a readable commit
 * back into the blob this split was meant to end.
 */
export function saveEpisodes(episodes) {
  mkdirSync(EPISODES_DIR, { recursive: true });
  let written = 0;
  for (const episode of episodes) {
    if (!episode?.id) throw new Error("Episode has no id");
    const path = episodePath(episode.id);
    const next = `${JSON.stringify(episode, null, 2)}\n`;
    if (existsSync(path) && readFileSync(path, "utf8") === next) continue;
    writeFileSync(path, next);
    written += 1;
  }
  return written;
}

/**
 * Write a whole manifest back, deleting any episode no longer in it.
 *
 * The faithful translation of the `writeFileSync(MANIFEST, allEpisodes)` these
 * scripts used to end on: the array *was* the corpus, so an entry dropped from
 * it (`synth.mjs` de-duplicating, `regen-gemini.mjs` replacing) has to take its
 * file with it. Destructive by design, so every caller keeps the `withLock`
 * it already had — two concurrent studio jobs each writing the whole corpus is
 * the one case where the per-file split does not remove the race on its own.
 */
export function replaceAllEpisodes(episodes) {
  const kept = new Set(episodes.map((e) => e?.id));
  const written = saveEpisodes(episodes);
  let removed = 0;
  if (existsSync(EPISODES_DIR)) {
    for (const file of readdirSync(EPISODES_DIR)) {
      if (!file.endsWith(".json")) continue;
      if (kept.has(file.slice(0, -".json".length))) continue;
      unlinkSync(join(EPISODES_DIR, file));
      removed += 1;
    }
  }
  return { written, removed };
}

export function deleteEpisode(id) {
  const path = episodePath(id);
  if (existsSync(path)) unlinkSync(path);
}
