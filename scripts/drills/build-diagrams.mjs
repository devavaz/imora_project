/**
 * Diagram specs → SVG line drawings → patched reading drills.
 *
 *   node scripts/drills/build-diagrams.mjs            # build every spec
 *   node scripts/drills/build-diagrams.mjs --dry-run
 *   node scripts/drills/build-diagrams.mjs rd-dl-eye-structure
 *
 * Reads src/data/drill-diagrams/<id>.json, writes public/drills/diagrams/<id>.svg,
 * and patches the matching published drill's row in Neon:
 *
 *   group.imageUrl → the drawing
 *   group.context  → deleted (see below)
 *   item.prompt    → emptied for definition-style prompts (see below)
 *
 * Two content fixes ride along, both traceable to the published task
 * description (UCLES 2009, Academic Reading Task Type 10 — diagram label
 * completion; ielts.org Academic Reading test format):
 *
 * 1. `context` held ASCII art. MapDiagramView renders the image, the option
 *    pool and the items — it never prints `context` for this type, so that art
 *    has never appeared on screen. The drawing belongs in `imageUrl`.
 *
 * 2. The prompts were definitions: "transparent, curved outer part at the front
 *    of the eye" → cornea. That is a vocabulary question; it needs neither the
 *    diagram nor the passage, and it hands over the answer. In the real task the
 *    gap sits *on* the drawing with only its number, and the candidate finds the
 *    part by "expressions relating to location and position". Our player puts
 *    the answer box beside the image, so the numbered leader line on the drawing
 *    carries the reference and the prompt is left empty — the question-number
 *    badge is the label. Prompts that already read as a sentence with a gap
 *    ("Grain is crushed into flour by the revolving _____") are kept: those are
 *    labels, not definitions.
 */

import { readFileSync, writeFileSync, readdirSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import { render } from "../lib/plan-svg.mjs";
import { neonReadingDrill, patchNeonDrill } from "../lib/drill-corpus.mjs";
import { bustContentCache } from "../lib/bust-content-cache.mjs";

const ROOT = process.cwd();
const SPEC_DIR = join(ROOT, "src/data/drill-diagrams");
const OUT_DIR = join(ROOT, "public/drills/diagrams");

const argv = process.argv.slice(2);
const dryRun = argv.includes("--dry-run");
const only = argv.find((a) => !a.startsWith("--"));

let built = 0;
let patched = 0;

for (const file of readdirSync(SPEC_DIR).sort()) {
  if (!file.endsWith(".json")) continue;
  const id = file.replace(/\.json$/, "");
  if (only && id !== only) continue;

  const spec = JSON.parse(readFileSync(join(SPEC_DIR, file), "utf8"));

  // Every question must have a leader line, and every leader line a question.
  const row = await neonReadingDrill(id);
  if (!row) {
    console.error(`✗ ${id}: no published reading drill with that id`);
    continue;
  }
  const group = row.group;
  const items = group.items ?? [];
  const numbers = new Set((spec.callouts ?? []).map((c) => Number(c.n)));
  const missing = items.filter((it) => !numbers.has(Number(it.number)));
  const extra = [...numbers].filter((n) => !items.some((it) => Number(it.number) === n));
  if (missing.length) console.log(`  ! ${id}: no leader line for question ${missing.map((m) => m.number).join(", ")}`);
  if (extra.length) console.log(`  ! ${id}: leader line ${extra.join(", ")} has no question`);

  if (!dryRun) {
    mkdirSync(OUT_DIR, { recursive: true });
    writeFileSync(join(OUT_DIR, `${id}.svg`), render(spec));
  }
  built++;

  group.imageUrl = `/drills/diagrams/${id}.svg`;
  delete group.context;

  let cleared = 0;
  for (const item of items) {
    const p = String(item.prompt ?? "").trim();
    if (!p || /_{3,}/.test(p)) continue; // already a gapped label — leave it
    item.prompt = "";
    cleared++;
  }

  if (!dryRun) await patchNeonDrill(row.rowId, [["{data,group}", group]]);
  patched++;
  console.log(`  ${id}: ${items.length} label(s), ${cleared} definition prompt(s) cleared`);
}

if (patched && !dryRun) await bustContentCache();
console.log(`\n${built} diagram(s) rendered, ${patched} drill(s) patched${dryRun ? " (dry run)" : ""}`);
