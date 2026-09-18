/**
 * Repair multiple-choice drills whose item options are an object, not a list.
 *
 *   node scripts/drills/repair-mc-options.mjs            # dry run (default)
 *   node scripts/drills/repair-mc-options.mjs --write
 *
 * The contract is `options?: Choice[]` — `[{ label: "A", text: "…" }]`. 209
 * items across 52 live drills stored the map the generator finds natural
 * instead, `{ "A": "…", "B": "…" }`, and the two are indistinguishable until
 * something asks for `.length`.
 *
 * `CdQuestions` asks: `(item.options?.length ? item.options : group.choices) ?? []`.
 * On an object that length is `undefined`, so the renderer falls through to
 * `group.choices` — which a multiple_choice group does not carry, every option
 * being per-item — and draws an empty list. The candidate got the stem, no
 * radio rows, and no way to answer; 80% of the reading MC pool shipped that
 * way. It is the same defect `repair-multi-select` fixed one type over, and
 * the same `optionsOf` normalisation repairs it.
 *
 * Key order is preserved: `Object.entries` walks string keys in insertion
 * order, which is the order the book prints them, so A/B/C/D stay A/B/C/D.
 * Answers are untouched — the key was always a letter and the letters do not
 * move — so `validate-keys` sees the same distribution afterwards.
 */

import { neonReadingDrillDocs, writeNeonDrill } from "../lib/drill-corpus.mjs";

const write = process.argv.includes("--write");

/** Same normalisation `repair-multi-select` uses. Idempotent on a real list. */
const optionsOf = (o) =>
  Array.isArray(o) ? o
  : o && typeof o === "object" ? Object.entries(o).map(([label, text]) => ({ label, text }))
  : [];

const isObjectOptions = (o) => !!o && typeof o === "object" && !Array.isArray(o);

const MC_TYPES = new Set(["multiple_choice", "multiple_choice_multi"]);

const docs = await neonReadingDrillDocs();
const broken = docs.filter(
  (d) => MC_TYPES.has(d.group?.type) && (d.group.items ?? []).some((i) => isObjectOptions(i.options)),
);

if (!broken.length) {
  console.log("No drill stores its options as an object. Nothing to repair.");
  process.exit(0);
}

let drills = 0;
let items = 0;

for (const d of broken) {
  const group = d.group;
  const fixed = (group.items ?? []).map((item) => {
    if (!isObjectOptions(item.options)) return item;
    items += 1;
    return { ...item, options: optionsOf(item.options) };
  });
  const n = fixed.filter((i, idx) => i !== (group.items ?? [])[idx]).length;
  const labels = optionsOf((group.items ?? []).find((i) => isObjectOptions(i.options))?.options)
    .map((o) => o.label)
    .join("");
  console.log(`  ${d.id.padEnd(48)} ${String(n).padStart(2)}/${(group.items ?? []).length} item(s)  ${labels}`);

  if (write) await writeNeonDrill(d.rowId ?? d.id, { ...group, items: fixed }, d.answers ?? {});
  drills += 1;
}

console.log(
  write
    ? `\nRepaired ${items} item(s) across ${drills} drill(s) — every option now renders.\n` +
      `Re-check any of them with:\n  node scripts/cambridge/validate-reading-drill.mjs <id> --live`
    : `\nDRY RUN — nothing written. ${items} item(s) across ${drills} drill(s) would be converted,\n` +
      `recovering ${items} questions that currently draw no options at all.\nRe-run with --write to apply.`,
);
