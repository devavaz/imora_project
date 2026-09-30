#!/usr/bin/env node
/**
 * How many universities each IELTS band opens — the table behind the
 * "Where this band takes you" card on the Reading/Listening score report.
 *
 *   npm run uni:unlocks
 *
 * Reads `content/admission/universities/index.json` and writes
 * `src/data/admission/band-unlocks.json`: for each level and each half band
 * from 4.0 to 9.0, how many universities list an IELTS minimum at or below
 * it, in how many countries, and how many of those offer a 100% scholarship.
 *
 * Why a generated table and not a live count: the score report is a client
 * component, and the corpus is 1.2 MB behind a `server-only` loader. The
 * table is ~3 KB.
 *
 * Nobody has to remember to run this. It runs in `prebuild` (so every deploy,
 * Vercel included, recounts from the index it ships) and in `predev`. The
 * universities list reads the same `index.json` and is also fixed at build
 * time, so the card and the list always count the same set of universities.
 *
 * A row with `band: null` is left out. It has no IELTS number — it asks for
 * something else (`englishNote`) — so it is not "opened" by any band, and
 * counting it would make every figure on the card wrong in the same direction.
 */
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const ROOT = new URL("../../", import.meta.url);
export const INDEX_PATH = fileURLToPath(new URL("content/admission/universities/index.json", ROOT));
export const OUT_PATH = fileURLToPath(new URL("src/data/admission/band-unlocks.json", ROOT));

export const LEVELS = ["bachelor", "master"];
export const STEPS = Array.from({ length: 11 }, (_, i) => 4 + i * 0.5); // 4.0 … 9.0

/** @param {Array<{level: string, band: number|null, country: string, scholarship?: {coveragePercent?: number}|null}>} rows */
export function computeBandUnlocks(rows) {
  const levels = {};
  for (const level of LEVELS) {
    const banded = rows.filter((r) => r.level === level && typeof r.band === "number");
    levels[level] = STEPS.map((band) => {
      const open = banded.filter((r) => r.band <= band);
      return {
        band,
        universities: open.length,
        countries: new Set(open.map((r) => r.country)).size,
        fullScholarships: open.filter((r) => r.scholarship?.coveragePercent === 100).length,
      };
    });
  }
  return { levels };
}

export function render(table) {
  return JSON.stringify(table, null, 2) + "\n";
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const rows = JSON.parse(readFileSync(INDEX_PATH, "utf8"));
  const table = computeBandUnlocks(rows);
  const next = render(table);
  // Write only on change, so a build does not dirty the working tree.
  const before = existsSync(OUT_PATH) ? readFileSync(OUT_PATH, "utf8") : "";
  if (next !== before) writeFileSync(OUT_PATH, next);
  const b = table.levels.bachelor;
  console.log(
    `band-unlocks: ${rows.length} rows → ${OUT_PATH.split("/").slice(-3).join("/")} ` +
      `(bachelor at 6.0: ${b.find((s) => s.band === 6).universities})`,
  );
}
