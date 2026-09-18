/**
 * Two shape repairs the corpus audit turned up, one drill each.
 *
 *   node scripts/drills/repair-passage-shape.mjs            # dry run
 *   node scripts/drills/repair-passage-shape.mjs --write
 *
 * Both are the kind of defect that only a corpus-wide run finds: a single
 * drill, wrong in a way no sample would happen to include.
 *
 *  - **A two-paragraph passage.** `drill-20260614-castle-fortification` runs
 *    the bailey, the moat and the causeway together in one 836-character
 *    block. Three is the floor because a wall of text is not a reading
 *    passage; the split here is the topic boundary the prose already has.
 *
 *  - **A heading list with no distractor.** `rd-mh-ocean-currents` offers four
 *    headings for four paragraphs, so the fourth is free to anyone who places
 *    the other three — the task stops testing the last paragraph at all. Real
 *    papers always over-supply. The two added headings are written to match
 *    *nothing* in the passage: it says nothing historical and nothing seasonal,
 *    and a distractor that half-fits a paragraph makes the item ambiguous
 *    rather than harder.
 */

import { neonReadingDrillDocs, upsertNeonDrill } from "../lib/drill-corpus.mjs";

const write = process.argv.includes("--write");

/** Split one paragraph in two at a sentence the prose already turns on. */
const SPLIT_AT = "To further discourage incursions,";

const docs = await neonReadingDrillDocs();
const changes = [];

/* ── 1. the two-paragraph passage ─────────────────────────────────────── */
{
  const d = docs.find((x) => x.id === "drill-20260614-castle-fortification");
  if (!d) throw new Error("castle-fortification is not live — has it been renamed?");
  const paras = d.doc.data.passage.paragraphs;
  const i = paras.findIndex((p) => String(p.text ?? "").includes(SPLIT_AT));
  if (i < 0) throw new Error(`no paragraph contains ${JSON.stringify(SPLIT_AT)} — the row has moved`);
  if (paras.length >= 3) {
    console.log("  drill-20260614-castle-fortification — already 3+ paragraphs, left alone");
  } else {
    const text = String(paras[i].text);
    const at = text.indexOf(SPLIT_AT);
    const next = [
      ...paras.slice(0, i),
      { ...paras[i], text: text.slice(0, at).trim() },
      { ...paras[i], text: text.slice(at).trim() },
      ...paras.slice(i + 1),
    ];
    console.log(`  drill-20260614-castle-fortification  ${paras.length} → ${next.length} paragraphs`);
    console.log(`     new break before: "${SPLIT_AT} …"`);
    changes.push({ d, doc: { ...d.doc, data: { ...d.doc.data, passage: { ...d.doc.data.passage, paragraphs: next } } } });
  }
}

/* ── 2. the heading list with no distractor ───────────────────────────── */
{
  const d = docs.find((x) => x.id === "rd-mh-ocean-currents");
  if (!d) throw new Error("rd-mh-ocean-currents is not live — has it been renamed?");
  const choices = d.group.choices ?? [];
  const paras = d.doc.data.passage.paragraphs.length;
  if (choices.length > paras) {
    console.log("  rd-mh-ocean-currents — already over-supplied, left alone");
  } else {
    const added = [
      { label: "v", text: "Early voyages that charted the world's currents" },
      { label: "vi", text: "Seasonal reversals in the direction of flow" },
    ];
    const keys = new Set(Object.values(d.answers ?? {}).map((v) => String(v).trim()));
    for (const a of added) {
      if (keys.has(a.label)) throw new Error(`${a.label} is already an answer — the row has moved`);
    }
    console.log(`  rd-mh-ocean-currents  ${choices.length} headings for ${paras} paragraphs → ${choices.length + added.length}`);
    for (const a of added) console.log(`     + ${a.label}. ${a.text}`);
    changes.push({
      d,
      doc: { ...d.doc, data: { ...d.doc.data, group: { ...d.group, choices: [...choices, ...added] } } },
    });
  }
}

/* ── 3. paragraph letters living in the prose instead of the field ────── */
{
  const d = docs.find((x) => x.id === "rd-mh-ocean-currents");
  const paras = d.doc.data.passage.paragraphs;
  const marks = paras.map((p) => /^([A-Z])[\s.)]\s*/.exec(String(p.text ?? "").trim())?.[1] ?? null);
  const runs = marks.every((mk, i) => mk === String.fromCharCode(65 + i));
  if (!runs || paras.every((p) => String(p.label ?? "").trim())) {
    console.log("  rd-mh-ocean-currents — paragraph letters already in place, left alone");
  } else {
    // The letters are printed into the paragraph text ("A Ocean currents are
    // …"), so `p.label` is empty and the renderer prints the letter as if it
    // were the first word of the sentence. This is the one drill in the corpus
    // shaped that way, and the only unlabelled passage whose type answers with
    // a paragraph letter.
    const next = paras.map((p, i) => ({
      ...p,
      label: String.fromCharCode(65 + i),
      text: String(p.text).trim().replace(/^[A-Z][\s.)]\s*/, ""),
    }));
    console.log(`  rd-mh-ocean-currents  lifted ${next.length} paragraph letter(s) out of the prose into label`);
    console.log(`     "${String(paras[0].text).slice(0, 44)}…" → label A + "${next[0].text.slice(0, 38)}…"`);
    const already = changes.find((c) => c.d.id === d.id);
    const base = already ? already.doc : d.doc;
    const doc = { ...base, data: { ...base.data, passage: { ...base.data.passage, paragraphs: next } } };
    if (already) already.doc = doc;
    else changes.push({ d, doc });
  }
}

if (write) {
  for (const c of changes) await upsertNeonDrill(c.doc, { overwrite: true });
}

console.log(
  write
    ? `\nRewrote ${changes.length} drill(s).`
    : `\nDRY RUN — nothing written. ${changes.length} drill(s) would be rewritten.\nRe-run with --write to apply.`,
);
