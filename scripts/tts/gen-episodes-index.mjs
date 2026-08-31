#!/usr/bin/env node
/**
 * Generate the list-view index home and drill hubs read.
 *
 * episodes.json is ~3.4MB of transcripts, question groups and answer keys.
 * Listing only needs id, title, type, difficulty and a context line — building
 * that live meant parsing the whole catalog on every cold start of /home,
 * /drills/listening, and the planner. The index is a fraction of the size and
 * loads as a static import; drill pages load the bodies via fs when they
 * actually need them.
 *
 *   npm run tts:gen-index
 *
 * `episodes-index.test.ts` fails if the committed file drifts.
 */
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { cleanListeningTitle } from "../../src/data/tts/title.ts";

const ROOT = resolve(fileURLToPath(new URL(".", import.meta.url)), "../..");
const SRC = join(ROOT, "src/data/tts/episodes.json");
const OUT = join(ROOT, "src/data/tts/episodes-index.json");

function isDifficulty(v) {
  return v === "easy" || v === "medium" || v === "hard";
}

export function buildIndex() {
  const raw = JSON.parse(readFileSync(SRC, "utf8"));
  if (!Array.isArray(raw)) throw new Error("episodes.json is not an array");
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
      title,
      questionType: d.questionType,
      source: typeof d.source === "string" ? d.source : "",
      difficulty: isDifficulty(d.difficulty) ? d.difficulty : null,
      rev: typeof d.rev === "number" ? d.rev : 1,
      listeningContext: cleanListeningTitle(d.listening?.context) || "",
    });
  }
  return rows;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const rows = buildIndex();
  const json = `${JSON.stringify(rows)}\n`;
  const before = existsSync(OUT) ? readFileSync(OUT, "utf8") : "";
  writeFileSync(OUT, json);
  const srcBytes = existsSync(SRC) ? readFileSync(SRC).byteLength : 0;
  console.log(
    `episodes-index.json: ${rows.length} drills · ${(json.length / 1024).toFixed(0)}KB ` +
      `(${srcBytes ? ((json.length / srcBytes) * 100).toFixed(1) : "?"}% of ${(srcBytes / 1048576).toFixed(1)}MB source)` +
      (before === json ? "  — unchanged" : "  — updated"),
  );
}
