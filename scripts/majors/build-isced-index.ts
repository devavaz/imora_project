/**
 * Freeze the majors map's ISCED-F codes into the shape the research scripts
 * need.
 *
 * `uni-research.mjs` has to tell the model which field-of-education codes the
 * product can actually resolve, and `uni-schema.mjs` has to reject one it
 * cannot. Both are `.mjs` and the corpus is TypeScript, so the list is frozen
 * here rather than imported — the same reason `kasb:admission-map` freezes the
 * admission catalogue, and `src/data/majors/isced.test.ts` fails the build if
 * the two drift.
 *
 * **The English major names, not ISCED-F's own labels.** The consumer is a
 * prompt asking a model to classify a programme called "Integrated System
 * Eng.", and "Software engineering / Applied programming / Data science" tells
 * it more about what 0613 means *here* than "Software and applications
 * development and analysis" does. Where our taxonomy is finer than ISCED's,
 * the names are also the only place that shows it.
 *
 * Usage: npm run majors:isced-index
 */
import fs from "node:fs";
import path from "node:path";

import { MAJORS } from "../../src/data/majors/majors";
import { CLUSTERS, say } from "../../src/data/majors/layout";

interface IscedEntry {
  /** ISCED-F 2013 detailed code, four digits. */
  code: string;
  /** ISCED-F broad field this sits in — the map's section. */
  cluster: string;
  /** English names of the majors filed under it, in corpus order. */
  majors: string[];
  /** Their ids, which is what a join actually returns. */
  ids: string[];
}

const byCode = new Map<string, IscedEntry>();
for (const m of MAJORS) {
  const entry = byCode.get(m.isced);
  if (entry) {
    entry.majors.push(say(m.name, "en"));
    entry.ids.push(m.id);
    continue;
  }
  const cluster = CLUSTERS.find((c) => c.slug === m.cluster);
  byCode.set(m.isced, {
    code: m.isced,
    cluster: cluster ? say(cluster.name, "en") : m.cluster,
    majors: [say(m.name, "en")],
    ids: [m.id],
  });
}

const rows = [...byCode.values()].sort((a, b) => a.code.localeCompare(b.code));

const out = path.join(process.cwd(), "scripts/lib/isced-codes.json");
fs.writeFileSync(out, `${JSON.stringify(rows, null, 2)}\n`);
console.log(
  `wrote ${path.relative(process.cwd(), out)} — ${rows.length} codes over ${MAJORS.length} majors`,
);
