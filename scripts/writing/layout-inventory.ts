#!/usr/bin/env npx tsx
/**
 * What shape is every process diagram in, and which shape is next?
 *
 *   npm run writing:layouts
 *
 * The listening and reading drills have the same tool for the same reason
 * (`scripts/lib/layout-inventory.mjs`): an author with no inventory in front
 * of them reaches for the shape they saw last, and the corpus converges on one
 * picture. Every process drill here was once the same eight-box snake.
 *
 * Read it before authoring a process set and pick from the bottom of the list.
 * `process-layouts.test.ts` enforces the cap this prints; it does not choose
 * for you.
 */

import {
  LAYOUT_CAP_FLOOR,
  LAYOUT_SHARE_CAP,
  layoutInventory,
  processLayout,
  validateProcess,
} from "../../src/lib/writing/process-rules";
import type { ProcessSpec } from "../../src/lib/writing/visuals";
import { TASK1_SETS } from "../../src/data/drills/productive/task-content";

const sets = TASK1_SETS.filter((s) => s.visual.kind === "process").map((s) => ({
  id: s.id,
  title: s.title,
  spec: s.visual as ProcessSpec,
}));

const rows = layoutInventory(sets.map((s) => s.spec));
const cap = Math.floor(sets.length * LAYOUT_SHARE_CAP);

console.log(`\n${sets.length} process sets. Cap is ${Math.round(LAYOUT_SHARE_CAP * 100)}% — ${cap} sets per shape${sets.length < LAYOUT_CAP_FLOOR ? ` (not enforced below ${LAYOUT_CAP_FLOOR})` : ""}.\n`);

for (const row of rows) {
  const bar = "█".repeat(row.count).padEnd(Math.max(...rows.map((r) => r.count)), " ");
  const over = sets.length >= LAYOUT_CAP_FLOOR && row.share > LAYOUT_SHARE_CAP;
  console.log(
    `  ${row.layout.padEnd(9)} ${String(row.count).padStart(2)}  ${bar}  ${String(Math.round(row.share * 100)).padStart(3)}%${over ? "  ← over the cap" : row.count === 0 ? "  ← unused" : ""}`,
  );
}

const next = rows.filter((r) => r.count === Math.min(...rows.map((x) => x.count))).map((r) => r.layout);
console.log(`\nReach for: ${next.join(", ")}\n`);

for (const { id, title, spec } of sets) {
  const problem = validateProcess(spec);
  console.log(`  ${processLayout(spec).padEnd(9)} ${id.padEnd(28)} ${title}${problem ? `   ✗ ${problem}` : ""}`);
}

const broken = sets.filter((s) => validateProcess(s.spec));
console.log("");
process.exit(broken.length > 0 ? 1 : 0);
