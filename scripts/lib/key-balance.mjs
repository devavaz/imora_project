/**
 * Answer-key balance — the one drill property no single drill can prove.
 *
 * `validate-visual.mjs` already refuses a map whose key runs A B C D E, because
 * a key in alphabetical order is scoreable without the audio. This is the same
 * defect one level up: spread across the corpus, a key that lands on B far more
 * often than chance is scoreable without the *passage*. A student who answers B
 * to every listening multiple choice and never presses play scored 45% here —
 * 12 points above the 33% the format is supposed to give away.
 *
 * The measurement has to be position-normalised, not letter-counted. Matching
 * pools are different sizes (three features in one drill, ten in another), so
 * raw letter tallies say "H is rare" when the honest statement is "few pools
 * even reach H". Everything below counts a *position within its own pool* and
 * only ever compares buckets of the same width.
 *
 * Pure, no I/O — `scripts/drills/validate-keys.mjs` feeds it and
 * `rebalance-keys.mjs` acts on its verdicts.
 */

const LETTER = /^[A-Z]$/;

/**
 * The option pool a question is answered from.
 *
 * Two shapes exist and both are load-bearing: `multiple_choice` carries its
 * options on the item (each question has its own three), while the matching
 * family and `multiple_choice_multi` share one `group.choices` pool across the
 * whole group. Returning null means "not a letter-pool question" — completion
 * answers are passage text, and headings are roman numerals.
 */
export function poolFor(group, item) {
  const raw =
    (Array.isArray(item?.options) && item.options.length ? item.options : null) ??
    (Array.isArray(group?.choices) && group.choices.length ? group.choices : null);
  if (!raw) return null;
  const labels = raw.map((o) => String(o?.label ?? o).trim().toUpperCase());
  if (!labels.length || labels.some((l) => !LETTER.test(l))) return null;
  return labels;
}

/**
 * Where each answer sits in its own pool.
 *
 * `multiple_choice_multi` repeats one answer set across every slot in the
 * range (`{"1":["B","D"],"2":["B","D"]}`), so the same pair would otherwise be
 * counted once per slot and drown out every single-answer drill. Deduped on the
 * answer set, which makes the unit "one group, one decision" for both families.
 */
export function keyPositions(group, answers) {
  if (!group || !answers) return [];
  // Headings are numbered i, ii, iii — a roman pool, not a letter one. A
  // single-character "i" would otherwise sneak past the pool shape check.
  if (group.type === "matching_headings") return [];
  const out = [];
  const seenSets = new Set();
  for (const item of group.items ?? []) {
    const key = answers[String(item.number)] ?? answers[item.number];
    if (key == null) continue;
    const pool = poolFor(group, item);
    if (!pool) continue;
    const picked = (Array.isArray(key) ? key : [key])
      .map((v) => String(v).trim().toUpperCase())
      .filter((v) => LETTER.test(v));
    if (!picked.length) continue;
    if (picked.length > 1) {
      const sig = `${pool.join("")}|${[...picked].sort().join("")}`;
      if (seenSets.has(sig)) continue;
      seenSets.add(sig);
    }
    const indexes = picked.map((p) => pool.indexOf(p)).filter((i) => i >= 0);
    if (indexes.length !== picked.length) continue;
    out.push({
      number: item.number,
      poolSize: pool.length,
      pool,
      picked,
      indexes,
      multi: picked.length > 1,
    });
  }
  return out;
}

/**
 * Bucket key: one skill's question type at one pool width.
 *
 * Skill is part of the key because a student meets the two corpora separately.
 * Reading MC and listening MC were both 45% B; pooled, a fix that flattens the
 * total can leave either half as skewed as it started.
 */
export function bucketKey(skill, type, poolSize) {
  return `${skill}/${type}/${poolSize}`;
}

/**
 * Fold a corpus of `{ type, group, answers }` into per-bucket position counts.
 */
export function tally(drills) {
  const buckets = new Map();
  for (const d of drills) {
    const type = d.group?.type;
    if (!type) continue;
    const skill = d.skill ?? "all";
    for (const p of keyPositions(d.group, d.answers)) {
      const k = bucketKey(skill, type, p.poolSize);
      let b = buckets.get(k);
      if (!b) {
        b = { skill, type, poolSize: p.poolSize, counts: new Array(p.poolSize).fill(0), n: 0, drills: new Set() };
        buckets.set(k, b);
      }
      for (const i of p.indexes) b.counts[i]++;
      b.n += p.indexes.length;
      b.drills.add(d.id);
    }
  }
  return buckets;
}

/**
 * Chi-square against a flat key, with the published critical values rather
 * than a hand-picked "looks lopsided" threshold — so a finding survives being
 * argued with. df = positions − 1; α=0.01 fails the build, α=0.05 warns.
 */
const CHI2_01 = [6.63, 9.21, 11.34, 13.28, 15.09, 16.81, 18.48, 20.09, 21.67, 23.21];
const CHI2_05 = [3.84, 5.99, 7.81, 9.49, 11.07, 12.59, 14.07, 15.51, 16.92, 18.31];

/** Below this a lopsided-looking bucket is just a small sample. */
export const MIN_SAMPLE = 30;

export function chiSquare(counts) {
  const n = counts.reduce((a, b) => a + b, 0);
  const k = counts.length;
  if (!n || k < 2) return 0;
  const expected = n / k;
  return counts.reduce((acc, c) => acc + (c - expected) ** 2 / expected, 0);
}

export function balanceVerdict(bucket, { minSample = MIN_SAMPLE } = {}) {
  const { counts, n } = bucket;
  const df = counts.length - 1;
  if (n < minSample) return { level: "skip", reason: `n=${n} < ${minSample}` };
  const x2 = chiSquare(counts);
  const crit01 = CHI2_01[df - 1] ?? CHI2_01[CHI2_01.length - 1];
  const crit05 = CHI2_05[df - 1] ?? CHI2_05[CHI2_05.length - 1];
  const level = x2 > crit01 ? "error" : x2 > crit05 ? "warn" : "ok";
  return { level, x2, df, crit01, crit05 };
}

/** "A:85(32%) B:120(45%) C:62(23%)" */
export function formatCounts(counts) {
  const n = counts.reduce((a, b) => a + b, 0) || 1;
  return counts
    .map((c, i) => `${String.fromCharCode(65 + i)}:${c}(${Math.round((100 * c) / n)}%)`)
    .join(" ");
}

/**
 * Option sets that carry their own order, which a reshuffle would wreck.
 *
 * "£10 / £15 / £20" listed low to high, or "9.30am / 10.00am / 11.15am" in
 * clock order, is how a real paper prints them; scrambling those reads as a
 * typo even though the key would still be correct. Such an item keeps its
 * order and the rebalancer routes around it.
 */
export function isOrderedOptionSet(options) {
  const texts = (options ?? []).map((o) => String(o?.text ?? o).trim());
  if (texts.length < 2) return false;
  const nums = texts.map((t) => {
    const m = t.match(/^[^\d]{0,3}(\d+(?:[.,]\d+)?)\s*(?:am|pm|%|kg|km|m|cm|hours?|mins?|minutes?|years?)?[^\d]{0,12}$/i);
    return m ? Number(m[1].replace(",", ".")) : null;
  });
  if (nums.some((n) => n === null)) return false;
  const asc = nums.every((v, i) => i === 0 || v > nums[i - 1]);
  const desc = nums.every((v, i) => i === 0 || v < nums[i - 1]);
  return asc || desc;
}
