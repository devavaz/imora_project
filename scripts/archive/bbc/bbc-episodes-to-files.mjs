// One-off: split src/data/bbc/episodes.json into content/podcast/episodes/<id>.json.
//
// Ran once on 2026-09-07 when the podcast catalogue moved out of the app
// source tree (see content/README.md). Kept for provenance; episodes.json no
// longer exists, so this cannot be re-run.
//
//   node scripts/archive/bbc-episodes-to-files.mjs

import { readFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { saveEpisodes, loadEpisodes } from "../lib/podcast-episodes.mjs";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const episodes = JSON.parse(readFileSync(join(ROOT, "src/data/bbc/episodes.json"), "utf8"));
saveEpisodes(episodes.map((e) => ({ ...e, show: e.show ?? "6min" })));
console.log(`${episodes.length} episodes → content/podcast/episodes/ (${loadEpisodes().length} files)`);
