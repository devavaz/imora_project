/**
 * The podcast catalogue on disk: `content/podcast/episodes/<id>.json`, one
 * file per episode. Every script that writes an episode goes through here.
 *
 * It was one `episodes.json` of 378 episodes and 2.6MB, which meant every
 * sync rewrote a 2.6MB file (one more 2.6MB blob in a 370MB git pack), the app
 * parsed all 378 transcripts to serve one, and a diff of "what changed in this
 * episode" was unreadable. One file per episode is one row per change.
 *
 * Ordering is the index's business (`gen-episodes-index.mjs` sorts newest
 * first); files carry no order.
 */
import { existsSync, mkdirSync, readdirSync, readFileSync, unlinkSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
export const EPISODES_DIR = join(ROOT, "content/podcast/episodes");

const SAFE_ID = /^[A-Za-z0-9_-]+$/;

export function episodePath(id) {
  if (!SAFE_ID.test(id)) throw new Error(`Unsafe episode id: ${id}`);
  return join(EPISODES_DIR, `${id}.json`);
}

/** Every episode on disk, in no particular order. */
export function loadEpisodes() {
  if (!existsSync(EPISODES_DIR)) return [];
  return readdirSync(EPISODES_DIR)
    .filter((f) => f.endsWith(".json"))
    .map((f) => JSON.parse(readFileSync(join(EPISODES_DIR, f), "utf8")));
}

export function loadEpisode(id) {
  const path = episodePath(id);
  return existsSync(path) ? JSON.parse(readFileSync(path, "utf8")) : null;
}

/** Write one episode. The file is the episode; nothing else needs updating
 *  except the index, which `bbc:gen-index` / prebuild rebuilds. */
export function saveEpisode(episode) {
  if (!episode?.id) throw new Error("Episode has no id");
  mkdirSync(EPISODES_DIR, { recursive: true });
  writeFileSync(episodePath(episode.id), JSON.stringify(episode, null, 2) + "\n");
}

export function saveEpisodes(episodes) {
  for (const e of episodes) saveEpisode(e);
}

export function deleteEpisode(id) {
  const path = episodePath(id);
  if (existsSync(path)) unlinkSync(path);
}
