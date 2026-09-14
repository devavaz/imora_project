/**
 * Freeze the names of the jobs the majors map feeds.
 *
 * `Major.feeds` is a list of `/kasb` job ids. A panel has to print a name and
 * link to the plate, so something has to turn an id back into
 * `{uz, en, field}` — and the obvious way, importing the career map, is the
 * one thing this must not do: `/majors` renders client-side and the kasb
 * barrel drags every field module (~115KB) with every researched answer merged
 * in behind it. That is the same trap `lib/kasb/shortlist.ts` is server-only
 * for, and the same reason `kasb:admission-map` freezes its half of the join.
 *
 * So the join is frozen here, and only for the ids actually referenced —
 * roughly a hundred rows rather than 887. `majors.test.ts` re-derives it and
 * fails on drift, which is what makes a renamed job a failing test rather than
 * a silently wrong label.
 *
 * Usage: npm run majors:feeds-map
 */
import fs from "node:fs";
import path from "node:path";

import { fieldJobsBare, type FieldSlug } from "../../src/data/kasb/it";
import { LIVE_FIELDS } from "../kasb/plan.mjs";
import { MAJORS } from "../../src/data/majors/majors";

export interface FeedJob {
  uz: string;
  en: string;
  field: string;
}

/** Every live job, id → name and field. */
export function jobIndex(): Record<string, FeedJob> {
  const all: Record<string, FeedJob> = {};
  for (const slug of LIVE_FIELDS as FieldSlug[]) {
    for (const job of fieldJobsBare(slug)) {
      const name = job.name;
      all[job.id] = {
        uz: typeof name === "string" ? name : name.uz,
        en: typeof name === "string" ? name : (name.en ?? name.uz),
        field: slug,
      };
    }
  }
  return all;
}

/** The frozen map, and the ids that no longer resolve. */
export function buildFeedsMap(): { map: Record<string, FeedJob>; missing: string[] } {
  const all = jobIndex();
  const map: Record<string, FeedJob> = {};
  const missing: string[] = [];
  // Sorted so a regenerated file diffs only where the corpus actually moved.
  const wanted = [...new Set(MAJORS.flatMap((m) => m.feeds))].sort();
  for (const id of wanted) {
    const job = all[id];
    if (job) map[id] = job;
    else missing.push(id);
  }
  return { map, missing };
}

if (process.argv[1]?.endsWith("build-feeds-map.ts")) {
  const { map, missing } = buildFeedsMap();
  const out = path.join(process.cwd(), "src/data/majors/feeds.json");
  fs.writeFileSync(out, `${JSON.stringify(map, null, 2)}\n`);
  const linked = MAJORS.filter((m) => m.feeds.length).length;
  console.log(
    `wrote ${path.relative(process.cwd(), out)} — ${Object.keys(map).length} jobs, ` +
      `${linked}/${MAJORS.length} majors linked`,
  );
  if (missing.length) {
    console.error(`ids that resolve to no job: ${missing.join(", ")}`);
    process.exit(1);
  }
}
