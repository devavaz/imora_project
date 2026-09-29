#!/usr/bin/env node
/**
 * Generate the list-view index home and drill hubs read.
 *
 * The catalogue is ~4MB of transcripts, question groups and answer keys
 * across `content/tts/episodes/`. Listing only needs id, title, type,
 * difficulty and a context line — building that live meant opening every
 * episode on every cold start of /home, /drills/listening, and the planner.
 * The index is a fraction of the size and loads as a static import; a drill
 * page `import()`s the one episode it opens (`src/lib/content/tts.ts`).
 *
 *   npm run tts:gen-index
 *
 * `episodes-index.test.ts` fails if the committed file drifts.
 */
import { existsSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { cleanListeningTitle } from "../../src/data/tts/title.ts";
import { EPISODES_DIR, loadEpisodes } from "../lib/tts-episodes.mjs";

const ROOT = resolve(fileURLToPath(new URL(".", import.meta.url)), "../..");
const OUT = join(ROOT, "src/data/tts/episodes-index.json");

function isDifficulty(v) {
  return v === "easy" || v === "medium" || v === "hard";
}

export function buildIndex() {
  // Sorted by id, which is the order `listeningPoolForType` puts the pool in
  // anyway; files carry no order of their own.
  const raw = loadEpisodes();
  const rows = [];
  for (const e of raw) {
    const d = e?.drill;
    if (!d) continue;
    const id = typeof d.id === "string" && d.id ? d.id : e.id;
    if (typeof id !== "string" || !id) continue;
    const title =
      cleanListeningTitle(d.title) ||
      cleanListeningTitle(e.title) ||
      cleanListeningTitle(d.listening?.context) ||
      "";
    rows.push({
      id,
      // Which file in `content/tts/episodes/` carries this drill. For all but
      // two episodes it is the drill id itself; `s4-crossword-puzzle-kokoro`
      // and one other carry a `tts-` prefixed drill id from an older
      // generator, and a naming rule with two exceptions is how a loader
      // 404s on exactly those. Explicit beats derivable here.
      episode: e.id,
      title,
      questionType: d.questionType,
      source: typeof d.source === "string" ? d.source : "",
      difficulty: isDifficulty(d.difficulty) ? d.difficulty : null,
      rev: typeof d.rev === "number" ? d.rev : 1,
      listeningContext: cleanListeningTitle(d.listening?.context) || "",
    });
  }
  // A rewrite ships as `<id>-v2` (then -v3 …) beside the original. Once the
  // new version is live, lists show it instead; the old row stays so links
  // and saved progress still open the old drill.
  const versionOf = (id) => {
    const m = /^(.*)-v(\d+)$/.exec(id);
    return m ? { base: m[1], v: Number(m[2]) } : { base: id, v: 1 };
  };
  const latest = new Map();
  for (const r of rows) {
    const { base, v } = versionOf(r.id);
    const cur = latest.get(base);
    if (!cur || v > versionOf(cur).v) latest.set(base, r.id);
  }
  for (const r of rows) {
    const newest = latest.get(versionOf(r.id).base);
    if (newest !== r.id) r.replacedBy = newest;
  }
  return rows;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const rows = buildIndex();
  const json = `${JSON.stringify(rows)}\n`;
  const before = existsSync(OUT) ? readFileSync(OUT, "utf8") : "";
  writeFileSync(OUT, json);
  const srcBytes = existsSync(EPISODES_DIR)
    ? loadEpisodes().reduce((n, e) => n + statSync(join(EPISODES_DIR, `${e.id}.json`)).size, 0)
    : 0;
  console.log(
    `episodes-index.json: ${rows.length} drills · ${(json.length / 1024).toFixed(0)}KB ` +
      `(${srcBytes ? ((json.length / srcBytes) * 100).toFixed(1) : "?"}% of ${(srcBytes / 1048576).toFixed(1)}MB source)` +
      (before === json ? "  — unchanged" : "  — updated"),
  );
}
