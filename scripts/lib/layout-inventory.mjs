#!/usr/bin/env node
/**
 * Print completion-layout inventory for listening + reading drills.
 *
 *   node scripts/lib/layout-inventory.mjs
 *   node scripts/lib/layout-inventory.mjs flow_chart
 *   node scripts/lib/layout-inventory.mjs table reading
 */
import fs from "node:fs";
import path from "node:path";
import {
  FLOW_CHART_LAYOUTS,
  TABLE_LAYOUTS,
  NOTE_LAYOUTS,
  SUMMARY_LAYOUTS,
  countPeerLayouts,
  loadPeerLayoutCounts,
} from "./context-layout.mjs";
import { neonReadingDrills } from "./drill-corpus.mjs";

const ROOT = path.resolve(import.meta.dirname, "../..");
const kindFilter = (process.argv[2] || "").replace(/-/g, "_");
const scope = process.argv[3] || "all"; // all | listening | reading

const kinds = {
  flow_chart: FLOW_CHART_LAYOUTS,
  table: TABLE_LAYOUTS,
  note: NOTE_LAYOUTS,
  summary: SUMMARY_LAYOUTS,
};

function print(label, kind, counts, allowed) {
  const total = Object.values(counts).reduce((a, b) => a + b, 0);
  if (!total && kindFilter && kind !== kindFilter) return;
  console.log(`\n${label} · ${kind} (n=${total})`);
  for (const id of allowed) {
    const n = counts[id] || 0;
    const bar = "█".repeat(Math.min(40, n)) + (n > 40 ? "…" : "");
    const flag = n === 0 ? "  ← unused" : "";
    console.log(`  ${String(n).padStart(3)}  ${id.padEnd(20)} ${bar}${flag}`);
  }
  for (const [id, n] of Object.entries(counts)) {
    if (!allowed.includes(id)) console.log(`  ${String(n).padStart(3)}  ${id.padEnd(20)} (other)`);
  }
}

function scan(dir, extract, label) {
  if (scope !== "all" && scope !== label) return;
  for (const [kind, allowed] of Object.entries(kinds)) {
    if (kindFilter && kindFilter !== kind && kindFilter !== `${kind}_completion`) continue;
    const counts = loadPeerLayoutCounts({
      dir,
      kind,
      extractGroups: extract,
      readFileSync: fs.readFileSync,
      readdirSync: fs.readdirSync,
      join: path.join,
      resolve: path.resolve,
    });
    print(label, kind, counts, [...allowed]);
  }
}

scan(
  path.join(ROOT, "src/data/tts/scripts"),
  (j) => j.drill?.group || j.group || null,
  "listening",
);
// The reading corpus is rows in Neon, not files: count the live groups.
if (scope === "all" || scope === "reading") {
  const groups = await neonReadingDrills()
    .then((rows) => rows.map((r) => r.group))
    .catch((e) => {
      console.warn(`⚠ reading skipped — could not read the live corpus (${e.message})`);
      return null;
    });
  if (groups) {
    for (const [kind, allowed] of Object.entries(kinds)) {
      if (kindFilter && kindFilter !== kind && kindFilter !== `${kind}_completion`) continue;
      print("reading", kind, countPeerLayouts(groups, kind), [...allowed]);
    }
  }
}

console.log(`
Tip: before authoring, pick a layout marked ← unused (or the lowest count).
New drills that pile onto the dominant shape fail validation.
Docs: .grok/skills/gen-drill/SKILL.md · scripts/lib/context-layout.mjs
`);
