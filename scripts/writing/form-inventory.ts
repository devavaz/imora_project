#!/usr/bin/env npx tsx
/**
 * What shape is every Task 1 chart drawn in, and which shape is next?
 *
 *   npm run writing:forms
 *
 * The sibling of `writing:layouts`, and it exists for the same reason: an
 * author with no inventory in front of them reaches for the shape they saw
 * last, and the corpus converges on one picture. The process diagrams were
 * six copies of the same eight-box snake; the charts were 45 topics drawn as a
 * grouped column chart, a line graph and a pie.
 *
 * Read it before authoring a chart and pick from the bottom of the list.
 * `chart-forms.test.ts` enforces the cap this prints; it does not choose for
 * you.
 */

import {
  chartsOf,
  formInventory,
  FORM_CAP_FLOOR,
  FORM_SHARE_CAP,
  validateChart,
} from "../../src/lib/writing/chart-rules";
import { TASK1_SETS } from "../../src/data/drills/productive/task1-sets";

const charts = TASK1_SETS.flatMap((s) =>
  chartsOf(s.visual).map((spec) => ({ id: s.id, type: s.type, spec })),
);

const rows = formInventory(charts.map((c) => c.spec));
const cap = Math.floor(charts.length * FORM_SHARE_CAP);

console.log(
  `\n${charts.length} charts across ${TASK1_SETS.length} Task 1 topics. Cap is ${Math.round(FORM_SHARE_CAP * 100)}% — ${cap} charts per form${charts.length < FORM_CAP_FLOOR ? ` (not enforced below ${FORM_CAP_FLOOR})` : ""}.\n`,
);

const widest = Math.max(...rows.map((r) => r.count));
for (const row of rows) {
  const bar = "█".repeat(row.count).padEnd(widest, " ");
  const over = charts.length >= FORM_CAP_FLOOR && row.share > FORM_SHARE_CAP;
  console.log(
    `  ${row.form.padEnd(11)} ${String(row.count).padStart(3)}  ${bar}  ${String(Math.round(row.share * 100)).padStart(3)}%${over ? "  ← over the cap" : row.count === 0 ? "  ← unused" : ""}`,
  );
}

const fewest = Math.min(...rows.map((r) => r.count));
console.log(`\nReach for: ${rows.filter((r) => r.count === fewest).map((r) => r.form).join(", ")}\n`);

const broken = charts.filter((c) => validateChart(c.spec));
for (const c of broken) console.log(`  ✗ ${c.id.padEnd(30)} ${validateChart(c.spec)}`);
if (broken.length) console.log("");

process.exit(broken.length > 0 ? 1 : 0);
