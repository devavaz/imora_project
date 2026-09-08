/**
 * Repair multi-select reading drills whose items carry DIFFERENT option pools.
 *
 *   node scripts/drills/repair-multi-select.mjs            # dry run (default)
 *   node scripts/drills/repair-multi-select.mjs --write
 *
 * "Choose TWO letters, A–E" is ONE question worth two marks. It occupies two
 * consecutive question numbers, both carrying the SAME answer array, over ONE
 * option pool — 242 of the 245 multi-select groups in the real Cambridge corpus
 * are shaped that way.
 *
 * Nine drills were authored as several independent multi-select questions inside
 * one group, each with its own pool. `McqView` takes `items[0].options` as *the*
 * pool and mirrors a single answer across the whole range, so every question
 * after the first drew no options at all and its key could never be entered:
 * 21 questions unanswerable on screen.
 *
 * The repair SPLITS rather than discards. The first question stays in the
 * original row (so its id, and any progress keyed to it, survive); every other
 * question becomes its own drill against the same passage, `<id>-2`, `<id>-3`…
 * That mirrors a real paper, where one passage carries several question groups.
 */

import { neonReadingDrillDocs, upsertNeonDrill, writeNeonDrill } from "../lib/drill-corpus.mjs";

const write = process.argv.includes("--write");

const optionsOf = (o) =>
  Array.isArray(o) ? o
  : o && typeof o === "object" ? Object.entries(o).map(([label, text]) => ({ label, text }))
  : [];

/** The exam-correct group: two numbers, one pool, the same array under both. */
function shape(group, item, key, start) {
  const pool = optionsOf(item.options);
  return {
    group: {
      ...group,
      range: [start, start + 1],
      choices: pool,
      items: [
        { ...item, number: start, options: pool },
        { ...item, number: start + 1, options: pool },
      ],
    },
    answers: { [String(start)]: key, [String(start + 1)]: key },
    poolSize: pool.length,
  };
}

const docs = await neonReadingDrillDocs();
const broken = docs.filter((d) => {
  if (d.group?.type !== "multiple_choice_multi") return false;
  const pools = new Set(
    (d.group.items ?? []).map((i) => optionsOf(i.options).map((o) => String(o.text)).join("|")).filter(Boolean),
  );
  return pools.size > 1;
});

if (!broken.length) {
  console.log("No multi-select drills with per-item option pools. Nothing to repair.");
  process.exit(0);
}

let rewritten = 0, created = 0, skipped = 0;

for (const d of broken) {
  const items = (d.group.items ?? []).slice().sort((a, b) => (a.number ?? 0) - (b.number ?? 0));
  const keyOf = (it) => d.answers?.[String(it.number)];
  console.log(`\n${d.id} — ${items.length} questions in one group, ${items.length - 1} of them unanswerable on screen`);

  // Question 1 keeps the original row: its id is what any existing progress,
  // link or admin edit refers to.
  const head = shape(d.group, items[0], keyOf(items[0]), 1);
  console.log(`  ${d.id.padEnd(34)} range [1,2]  pool ${head.poolSize}  key ${JSON.stringify(head.answers["1"])}`);
  if (write) { await writeNeonDrill(d.rowId ?? d.id, head.group, head.answers); }
  rewritten++;

  // Every other question becomes its own drill on the same passage.
  for (let i = 1; i < items.length; i++) {
    const id = `${d.id}-${i + 1}`;
    const s = shape(d.group, items[i], keyOf(items[i]), 1);
    console.log(`  ${id.padEnd(34)} range [1,2]  pool ${s.poolSize}  key ${JSON.stringify(s.answers["1"])}  (new)`);
    if (write) {
      const doc = {
        ...d.doc,
        id,
        data: { ...d.doc.data, group: s.group, answers: s.answers },
      };
      const res = await upsertNeonDrill(doc, { overwrite: false });
      if (res.written) created++; else { skipped++; console.log(`    ↳ already exists, left alone`); }
    } else created++;
  }
}

console.log(
  write
    ? `\nRewrote ${rewritten} drill(s), created ${created} new drill(s)${skipped ? `, skipped ${skipped} that already existed` : ""}.\n` +
      `All ${rewritten + created} are now answerable. Re-validate any of them with:\n` +
      `  node scripts/cambridge/validate-reading-drill.mjs <id> --live`
    : `\nDRY RUN — nothing written. ${rewritten} drill(s) would be rewritten and ${created} created, ` +
      `recovering all ${created} previously unanswerable questions.\nRe-run with --write to apply.`,
);
