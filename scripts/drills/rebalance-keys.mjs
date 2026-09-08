#!/usr/bin/env node
/**
 * Flatten the answer key: reorder options so the correct one lands in each
 * position about equally often across the corpus.
 *
 *   npm run drills:rebalance-keys -- --dry-run     # show the moves
 *   npm run drills:rebalance-keys                  # write them
 *   npm run drills:rebalance-keys -- --min-n=20    # include smaller buckets
 *
 * **Reading is rebalanced in Neon**, which is what the drill pages serve and
 * the only copy of a reading drill there is — a fix here cannot be undone by
 * a stale file, because there is no file.
 *
 * What it may touch, and why only this:
 *  - `multiple_choice` — options live on the item, nothing else refers to them.
 *  - `multiple_choice_multi` and `matching_sentence_endings` — one shared
 *    `group.choices` pool; permuting it relabels every answer in the group at
 *    once, so the permutation is applied to the group and every answer rewritten
 *    together. The endings are an unordered list on the paper too.
 *
 * What it refuses to touch:
 *  - `map_labeling` / `diagram_labeling` — those letters are drawn *into* the
 *    SVG by `build-maps`, which derives the key from the drawing. Reordering
 *    here would point the key at a different part of the picture.
 *  - `matching_headings` — roman numerals, and the pool is a numbered list the
 *    paper prints in a fixed order.
 *  - option sets that carry their own order — "4.00 pm / 5.00 pm / 5.30 pm"
 *    scrambled reads as a typo. Those stay pinned, and their positions are
 *    booked against the quota before anything moves.
 *
 * The safety invariant, checked before a byte is written: every question keeps
 * exactly the same set of option texts, and its key still points at the same
 * *text* it did before. A run that cannot prove that writes nothing.
 */
import { writeFileSync } from "node:fs";

import {
  balanceVerdict,
  bucketKey,
  formatCounts,
  isOrderedOptionSet,
  keyPositions,
  tally,
} from "../lib/key-balance.mjs";
import {
  listeningDrills,
  neonReadingDrills,
  writeNeonDrill,
} from "../lib/drill-corpus.mjs";
import { replaceAllEpisodes } from "../lib/tts-episodes.mjs";
import { bustContentCache } from "../lib/bust-content-cache.mjs";

const args = process.argv.slice(2);
const dryRun = args.includes("--dry-run");
const includeAll = args.includes("--all");
const minSample = Number((args.find((a) => a.startsWith("--min-n=")) ?? "").split("=")[1]) || undefined;

/** Item-level options; shared `group.choices` pools. */
const ITEM_POOL_TYPES = new Set(["multiple_choice"]);
const SHARED_POOL_TYPES = new Set(["multiple_choice_multi", "matching_sentence_endings"]);

const label = (i) => String.fromCharCode(65 + i);

/** `perm[newIndex] = oldIndex`. A label is the slot it sits in. */
function applyPermutation(options, perm) {
  const before = options.map((o) => ({ ...o }));
  for (let i = 0; i < perm.length; i++) options[i] = { ...before[perm[i]], label: label(i) };
}

function permutationMoving(size, fromIndexes, toIndexes) {
  const perm = new Array(size).fill(-1);
  const used = new Set();
  fromIndexes.forEach((from, i) => {
    perm[toIndexes[i]] = from;
    used.add(from);
  });
  const rest = Array.from({ length: size }, (_, i) => i).filter((i) => !used.has(i));
  let r = 0;
  for (let i = 0; i < size; i++) if (perm[i] === -1) perm[i] = rest[r++];
  return perm;
}

/** Even split of n over k slots, remainder to the earliest slots. */
function quotas(n, k) {
  const base = Math.floor(n / k);
  const rem = n % k;
  return Array.from({ length: k }, (_, i) => base + (i < rem ? 1 : 0));
}

/**
 * One reorderable decision: an MC item, or a whole shared-pool group whose
 * answers move together.
 *
 * `weights` is how many answers sit on each of `indexes` — a matching group can
 * key two of its sentences to the same ending, and the quota has to be spent
 * twice for it.
 */
function decisionsFor(unit) {
  const g = unit.group;
  if (g.imageUrl) return [];

  if (ITEM_POOL_TYPES.has(g.type)) {
    return (g.items ?? [])
      .map((item) => {
        const pos = keyPositions({ ...g, items: [item] }, unit.answers)[0];
        if (!pos) return null;
        return {
          unit,
          sortKey: `${unit.id}#${item.number}`,
          type: g.type,
          poolSize: pos.poolSize,
          bucket: bucketKey(unit.skill, g.type, pos.poolSize),
          indexes: pos.indexes,
          weights: pos.indexes.map(() => 1),
          frozen: isOrderedOptionSet(item.options),
          options: item.options,
          apply(perm) {
            applyPermutation(item.options, perm);
            unit.answers[String(item.number)] = label(perm.indexOf(pos.indexes[0]));
          },
        };
      })
      .filter(Boolean);
  }

  if (!SHARED_POOL_TYPES.has(g.type)) return [];

  const items = g.items ?? [];
  // Normally `group.choices`; one drill keeps an identical copy on each item
  // instead, and the renderer reads whichever is present — so every copy has to
  // move or the items would offer the same options in two different orders.
  const pools =
    Array.isArray(g.choices) && g.choices.length
      ? [g.choices]
      : items.map((it) => it.options).filter((o) => Array.isArray(o) && o.length);
  if (!pools.length) return [];
  const pool = pools[0];
  const shape = (p) => p.map((c) => String(c.text)).join("|");
  if (pools.some((p) => shape(p) !== shape(pool))) return [];

  const byLabel = new Map(pool.map((c, i) => [String(c.label).toUpperCase(), i]));
  // question number → the pool positions it is keyed to.
  const perItem = new Map();
  for (const item of items) {
    const key = unit.answers[String(item.number)];
    if (key == null) continue;
    const picked = (Array.isArray(key) ? key : [key]).map((v) => String(v).trim().toUpperCase());
    const idx = picked.map((p) => byLabel.get(p));
    if (idx.some((i) => i === undefined)) return [];
    perItem.set(item.number, idx);
  }
  if (!perItem.size) return [];

  const weightByIndex = new Map();
  for (const idx of perItem.values()) {
    for (const i of idx) weightByIndex.set(i, (weightByIndex.get(i) ?? 0) + 1);
  }
  const indexes = [...weightByIndex.keys()].sort((a, b) => a - b);

  return [
    {
      unit,
      sortKey: unit.id,
      type: g.type,
      poolSize: pool.length,
      bucket: bucketKey(unit.skill, g.type, pool.length),
      indexes,
      weights: indexes.map((i) => weightByIndex.get(i)),
      frozen: isOrderedOptionSet(pool),
      options: pool,
      apply(perm) {
        for (const p of pools) applyPermutation(p, perm);
        for (const [number, idx] of perItem) {
          const moved = idx.map((i) => label(perm.indexOf(i)));
          unit.answers[String(number)] = moved.length > 1 ? moved.sort() : moved[0];
        }
      },
    },
  ];
}

// ── load ───────────────────────────────────────────────────────────────────
const live = await neonReadingDrills();
const listening = listeningDrills();

const units = [...live, ...listening];
const decisions = units.flatMap(decisionsFor).sort((a, b) => (a.sortKey < b.sortKey ? -1 : 1));

const buckets = tally(units.map((u) => ({ id: u.id, skill: u.skill, group: u.group, answers: u.answers })));
const targets = new Set();
for (const [k, b] of buckets) {
  if (!ITEM_POOL_TYPES.has(b.type) && !SHARED_POOL_TYPES.has(b.type)) continue;
  const v = balanceVerdict(b, minSample ? { minSample } : undefined);
  if (v.level === "error" || v.level === "warn" || (includeAll && v.level === "skip")) targets.add(k);
}

if (!targets.size) {
  console.log("Every rebalanceable bucket is already flat — nothing to do.");
  process.exit(0);
}

// ── assign ─────────────────────────────────────────────────────────────────
const moves = [];
for (const bucketName of [...targets].sort()) {
  const inBucket = decisions.filter((d) => d.bucket === bucketName);
  if (!inBucket.length) continue;
  const size = inBucket[0].poolSize;
  const slots = inBucket.reduce((a, d) => a + d.weights.reduce((x, y) => x + y, 0), 0);
  const remaining = quotas(slots, size);
  for (const d of inBucket.filter((x) => x.frozen)) {
    d.indexes.forEach((i, n) => { remaining[i] -= d.weights[n]; });
  }

  for (const d of inBucket.filter((x) => !x.frozen)) {
    // Always take the positions with the most quota left, breaking ties in
    // favour of where the answer already sits. While nothing is scarce that
    // keeps every key where it is; once a position runs short the ranking
    // pushes answers into the starved one on its own. A plain "keep it if there
    // is room" rule cannot do this — by the time A–D are spent, every remaining
    // group still needs its other positions, so E never catches up.
    const current = new Set(d.indexes);
    const ranked = remaining
      .map((left, i) => ({ i, left }))
      .sort(
        (a, b) =>
          b.left - a.left ||
          (current.has(b.i) ? 1 : 0) - (current.has(a.i) ? 1 : 0) ||
          a.i - b.i,
      )
      .map((x) => x.i);
    const to = ranked.slice(0, d.indexes.length).sort((a, b) => a - b);
    // Heaviest answer to the emptiest slot, so a doubled-up key does not land
    // on the position with the least room.
    const order = d.indexes
      .map((_, n) => n)
      .sort((a, b) => d.weights[b] - d.weights[a]);
    const targetsFor = new Array(d.indexes.length);
    const byRoom = to.slice().sort((a, b) => remaining[b] - remaining[a]);
    order.forEach((n, k) => { targetsFor[n] = byRoom[k]; });
    targetsFor.forEach((t, n) => { remaining[t] -= d.weights[n]; });

    const from = d.indexes;
    if (from.join() === targetsFor.join()) continue;
    moves.push({ d, perm: permutationMoving(d.poolSize, from, targetsFor), from, to: targetsFor });
  }
}

if (!moves.length) {
  console.log("Targets found but no move improves them — nothing written.");
  process.exit(0);
}

// ── prove it is a reordering, not an edit ──────────────────────────────────
const before = moves.map(({ d }) => ({
  texts: d.options.map((o) => String(o.text)).slice().sort(),
  keyTexts: d.indexes.flatMap((i) => Array(d.weights[d.indexes.indexOf(i)]).fill(String(d.options[i].text))).sort(),
}));

for (const { d, perm } of moves) d.apply(perm);

let broken = 0;
moves.forEach(({ d }, n) => {
  const texts = d.options.map((o) => String(o.text)).slice().sort();
  if (JSON.stringify(texts) !== JSON.stringify(before[n].texts)) {
    console.error(`✗ ${d.sortKey}: option texts changed`);
    broken++;
    return;
  }
  const labels = d.options.map((o) => o.label);
  if (JSON.stringify(labels) !== JSON.stringify(labels.map((_, i) => label(i)))) {
    console.error(`✗ ${d.sortKey}: labels are not A,B,C… in order`);
    broken++;
    return;
  }
  const byLabel = new Map(d.options.map((o) => [String(o.label).toUpperCase(), String(o.text)]));
  const nowTexts = [];
  for (const item of d.unit.group.items ?? []) {
    if (d.type === "multiple_choice" && `${d.unit.id}#${item.number}` !== d.sortKey) continue;
    const key = d.unit.answers[String(item.number)];
    if (key == null) continue;
    for (const v of Array.isArray(key) ? key : [key]) {
      const t = byLabel.get(String(v).trim().toUpperCase());
      if (t !== undefined) nowTexts.push(t);
    }
  }
  nowTexts.sort();
  if (JSON.stringify(nowTexts) !== JSON.stringify(before[n].keyTexts)) {
    console.error(`✗ ${d.sortKey}: key now points at different text`);
    console.error(`   was ${JSON.stringify(before[n].keyTexts)}`);
    console.error(`   now ${JSON.stringify(nowTexts)}`);
    broken++;
  }
});

if (broken) {
  console.error(`\n${broken} move(s) failed the invariant — nothing written.`);
  process.exit(1);
}

console.log(`${moves.length} option set(s) reordered across ${targets.size} bucket(s):`);
for (const m of moves.slice(0, 10)) {
  console.log(`  ${m.d.sortKey.padEnd(52)} ${m.from.map(label).join("")} → ${m.to.map(label).join("")}`);
}
if (moves.length > 10) console.log(`  … and ${moves.length - 10} more`);

const after = tally(units.map((u) => ({ id: u.id, skill: u.skill, group: u.group, answers: u.answers })));
console.log("\nafter:");
for (const k of [...targets].sort()) {
  const b = after.get(k);
  if (b) console.log(`  ${k.padEnd(40)} ${formatCounts(b.counts)}`);
}

if (dryRun) {
  console.log("\n[dry-run] no files or rows written.");
  process.exit(0);
}

// ── persist ────────────────────────────────────────────────────────────────
const touched = new Set(moves.map((m) => m.d.unit));
let neonRows = 0;

// The row is the only copy of a reading drill, so this is the whole write —
// there is no authoring file to keep in step any more.
for (const u of touched) {
  if (u.origin === "neon") {
    await writeNeonDrill(u.rowId, u.group, u.answers);
    neonRows++;
  }
}

const episodesUnit = [...touched].find((u) => u.origin === "episodes");
if (episodesUnit) {
  // `doc` is the whole episode list every listening unit shares; only the
  // files whose drill actually changed are rewritten.
  replaceAllEpisodes(episodesUnit.doc);
}

console.log(
  `\n✓ ${neonRows} live drill row(s) updated` +
    (episodesUnit ? ", listening episode files written" : "") +
    ".",
);
if (neonRows) await bustContentCache();
console.log("  Next: npm run drills:validate-keys");
