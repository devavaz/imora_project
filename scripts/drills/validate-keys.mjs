#!/usr/bin/env node
/**
 * Answer-key balance across the whole drill corpus.
 *
 *   npm run drills:validate-keys                     # live reading + listening
 *   npm run drills:validate-keys -- --source=drafts  # unpublished drafts only
 *   npm run drills:validate-keys -- --json
 *
 * Per-file validation cannot see this: one drill keyed B B A C is unremarkable,
 * and two hundred of them are a free 12 points. Buckets are (skill × question
 * type × pool width) and the test is chi-square against a flat key — see
 * `scripts/lib/key-balance.mjs` for why the counts are position-normalised.
 *
 * **Reading is read from Neon** — the only copy of the reading corpus. It was
 * once judged from a directory of authoring files covering a quarter of the
 * rows, which said `matching_sentence_endings` was flat when its last five
 * options were the answer 9% of the time across the live set.
 *
 * Exit 1 on any bucket significant at α=0.01, so CI fails the way
 * `drills:validate-visual` does. `npm run drills:rebalance-keys` fixes it.
 */
import { pathToFileURL } from "node:url";

import { tally, balanceVerdict, formatCounts, MIN_SAMPLE } from "../lib/key-balance.mjs";
import {
  draftReadingDrills,
  listeningDrills,
  neonReadingDrills,
} from "../lib/drill-corpus.mjs";

const args = process.argv.slice(2);
const asJson = args.includes("--json");
const source = (args.find((a) => a.startsWith("--source=")) ?? "").split("=")[1] || "live";
const skillArg = (args.find((a) => a.startsWith("--skill=")) ?? "").split("=")[1] || "all";

const isCli = process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;

async function readingDrills() {
  return source === "drafts" ? draftReadingDrills() : await neonReadingDrills();
}

export { draftReadingDrills, listeningDrills, neonReadingDrills };

function report(label, drills) {
  const rows = [...tally(drills).values()]
    .sort((a, b) => a.type.localeCompare(b.type) || a.poolSize - b.poolSize)
    .map((b) => ({ ...b, verdict: balanceVerdict(b), drills: b.drills.size }));
  return { label, rows };
}

if (isCli) {
  const sections = [];
  if (skillArg === "all" || skillArg === "reading") {
    sections.push(report(`reading (${source === "drafts" ? "drafts" : "live"})`, await readingDrills()));
  }
  if (skillArg === "all" || skillArg === "listening") {
    sections.push(report("listening", listeningDrills()));
  }

  if (asJson) {
    console.log(JSON.stringify(sections, null, 2));
  } else {
    for (const s of sections) {
      console.log(`\n## ${s.label}`);
      for (const r of s.rows) {
        const v = r.verdict;
        const mark =
          v.level === "error" ? "\u2717" : v.level === "warn" ? "!" : v.level === "skip" ? "\u00b7" : "\u2713";
        const stat =
          v.level === "skip"
            ? `(${v.reason})`
            : `\u03c7\u00b2=${v.x2.toFixed(1)} df=${v.df} crit=${v.crit05}/${v.crit01}`;
        console.log(
          `  ${mark} ${`${r.type}/${r.poolSize}`.padEnd(32)} ${formatCounts(r.counts).padEnd(52)} n=${String(r.n).padEnd(5)} ${stat}`,
        );
      }
    }
    console.log(
      `\nlegend: \u2713 flat \u00b7 ! skewed (\u03b1=0.05) \u00b7 \u2717 skewed (\u03b1=0.01, fails) \u00b7 \u00b7 under n=${MIN_SAMPLE}`,
    );
  }

  const failed = sections.flatMap((s) => s.rows.filter((r) => r.verdict.level === "error"));
  if (failed.length) {
    if (!asJson) {
      console.log(
        `\n${failed.length} bucket(s) a student can beat without reading or listening:\n` +
          failed.map((r) => `  ${r.skill}/${r.type}/${r.poolSize}`).join("\n") +
          `\nRun: npm run drills:rebalance-keys`,
      );
    }
    process.exit(1);
  }
}
