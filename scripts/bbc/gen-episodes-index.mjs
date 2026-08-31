#!/usr/bin/env node
/**
 * Generate the list-view index the /podcast hub reads.
 *
 * episodes.json is ~2.7MB of transcripts and vocab. The hub only needs id,
 * show, title, summary, date and duration — building that live meant parsing
 * the whole catalog on every cold start of /podcast, sitemap, and the free-
 * episode picker. The index is a fraction of the size and loads as a static
 * import; episode pages load the bodies via fs when they actually need them.
 *
 *   npm run bbc:gen-index
 *
 * `episodes-index.test.ts` fails if the committed file drifts.
 */
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(fileURLToPath(new URL(".", import.meta.url)), "../..");
const SRC = join(ROOT, "src/data/bbc/episodes.json");
const OUT = join(ROOT, "src/data/bbc/episodes-index.json");

export function buildIndex() {
  const raw = JSON.parse(readFileSync(SRC, "utf8"));
  if (!Array.isArray(raw)) throw new Error("episodes.json is not an array");
  return raw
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
  const srcBytes = existsSync(SRC) ? readFileSync(SRC).byteLength : 0;
  console.log(
    `episodes-index.json: ${rows.length} episodes · ${(json.length / 1024).toFixed(0)}KB ` +
      `(${srcBytes ? ((json.length / srcBytes) * 100).toFixed(1) : "?"}% of ${(srcBytes / 1048576).toFixed(1)}MB source)` +
      (before === json ? "  — unchanged" : "  — updated"),
  );
}
