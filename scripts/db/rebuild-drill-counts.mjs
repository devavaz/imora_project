/**
 * CLI: rebuild `drills_meta/daily` aggregate for drill hub / home badges.
 *
 *   npm run drills:rebuild-counts
 *   node scripts/db/rebuild-drill-counts.mjs --dry-run
 */

import { rebuildDrillCounts } from "../lib/rebuild-drill-counts.mjs";

const dryRun = process.argv.includes("--dry-run");

const doc = await rebuildDrillCounts({ dryRun });
const total = Object.values(doc.typeCounts).reduce((a, b) => a + b, 0);

console.log(
  `${dryRun ? "[dry-run] would write" : "✓ wrote"} drills_meta/daily (${total} drills, ${doc.updatedAt})`,
);

const nonZero = Object.entries(doc.typeCounts)
  .filter(([, n]) => n > 0)
  .sort((a, b) => b[1] - a[1]);
for (const [type, n] of nonZero) {
  const m = doc.matrix[type];
  console.log(`  ${type}: ${n} (easy ${m.easy} / medium ${m.medium} / hard ${m.hard})`);
}
