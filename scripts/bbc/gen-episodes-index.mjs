#!/usr/bin/env node
/**
 * Generate the list-view index the /podcast hub reads.
 *
 * The catalogue is 378 files of transcripts and vocab under
 * `content/podcast/episodes/`. The hub only needs id, show, title, summary,
 * date and duration — building that live meant loading every body on every
 * cold start of /podcast, sitemap, and the free-episode picker. The index is a
 * fraction of the size and loads as a static import; an episode page imports
 * the one body it needs (`src/lib/content/podcast.ts`).
 *
 *   npm run bbc:gen-index
 *
 * `episodes-index.test.ts` fails if the committed file drifts.
 */
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { loadEpisodes } from "../lib/podcast-episodes.mjs";

const ROOT = resolve(fileURLToPath(new URL(".", import.meta.url)), "../..");
const OUT = join(ROOT, "src/data/bbc/episodes-index.json");

export function buildIndex() {
  return loadEpisodes()
    // An episode synced with --no-transcribe waits here until backfill gives
    // it text: listed, it would open onto an empty Transcript tab.
    .filter((e) => (e.transcript ?? "").trim().length >= 300)
    .map((e) => ({
      id: e.id,
      show: e.show ?? "6min",
      title: e.title,
      summary: e.summary,
      date: e.date,
      durationSec: e.durationSec,
    }))
    .sort((a, b) => (b.date ?? "").localeCompare(a.date ?? ""));
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const rows = buildIndex();
  const json = `${JSON.stringify(rows)}\n`;
  const before = existsSync(OUT) ? readFileSync(OUT, "utf8") : "";
  writeFileSync(OUT, json);
  console.log(
    `episodes-index.json: ${rows.length} episodes · ${(json.length / 1024).toFixed(0)}KB` +
      (before === json ? "  — unchanged" : "  — updated"),
  );
}
