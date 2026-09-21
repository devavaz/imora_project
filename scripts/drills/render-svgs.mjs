/**
 * Specs → SVG, and nothing else.
 *
 *   node scripts/drills/render-svgs.mjs              # every map and diagram
 *   node scripts/drills/render-svgs.mjs greenhouse   # just the ones that match
 *
 * `build-maps` and `build-diagrams` also patch the published drill rows in Neon
 * and bust the content cache, which is right when the *answer key* moves — the
 * key is derived from the drawing, so the row has to follow it. It is the wrong
 * tool for changing how a drawing looks: re-rendering 73 SVGs to restyle a
 * leader line should not touch the database at all. This is that path.
 *
 * Nothing here reaches R2 either, so `npm run r2:upload:drills` is still what
 * publishes the result.
 */

import { readFileSync, readdirSync, writeFileSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import { render } from "../lib/plan-svg.mjs";

const ROOT = process.cwd();
const JOBS = [
  { specs: "src/data/drill-maps", out: "public/drills/maps", label: "map" },
  { specs: "src/data/drill-diagrams", out: "public/drills/diagrams", label: "diagram" },
];

const only = process.argv.slice(2).find((a) => !a.startsWith("--"));
let written = 0;

for (const job of JOBS) {
  mkdirSync(join(ROOT, job.out), { recursive: true });
  for (const file of readdirSync(join(ROOT, job.specs)).sort()) {
    if (!file.endsWith(".json") || file.includes(".pending.")) continue;
    const id = file.replace(/\.json$/, "");
    if (only && !id.includes(only)) continue;
    const spec = JSON.parse(readFileSync(join(ROOT, job.specs, file), "utf8"));
    const svg = render(spec);
    writeFileSync(join(ROOT, job.out, `${id}.svg`), svg);
    const [, w, h] = /viewBox="0 0 ([\d.]+) ([\d.]+)"/.exec(svg) ?? [];
    console.log(`  ${job.label.padEnd(7)} ${id.padEnd(40)} ${w}×${h}`);
    written++;
  }
}

console.log(`\n${written} SVG(s) written. Database untouched — run \`npm run r2:upload:drills\` to publish.`);
