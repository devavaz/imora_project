/**
 * Rewrite the reading-drill keys that no widening of the instruction can save.
 *
 *   node scripts/drills/repair-long-keys.mjs            # dry run (default)
 *   node scripts/drills/repair-long-keys.mjs --write
 *
 * `repair-word-limits` handles the groups whose key is right and whose
 * instruction is merely too tight. What is left is the other kind: a key of
 * five or six words under a three-word limit, which no limit a real paper
 * prints can accommodate, or a key assembled out of passage words in an order
 * the passage never uses ("3.3 million years ago Lomekwi").
 *
 * Each entry below was decided against the passage, and there are only three
 * moves:
 *
 *  - **Shorten the key to the span the candidate would actually write**, and
 *    keep the long form as an accepted alternate so nobody who writes it out
 *    in full is marked wrong. `isAnswerCorrect` takes an array as "any of
 *    these"; review prints them joined with " / ", so the list stays short and
 *    the in-limit form comes first.
 *  - **Repair a key that never occurred in the passage at all** — a spelling
 *    that crossed the Atlantic ("millimetres" for the passage's "millimeters"),
 *    or "hundreds to thousands" for a passage that says "hundreds or
 *    thousands".
 *  - **Reword a question that asks for two facts at once.** "When were the
 *    first stone tools developed, and where?" has no three-word answer, and
 *    the limit is not what is wrong — the question is. Those become the single
 *    question a short answer can carry.
 *
 * The one thing never done here is widen a limit to fit a long key; that is
 * `repair-word-limits`' job and it has already taken every case it could.
 */

import { neonReadingDrillDocs, writeNeonDrill } from "../lib/drill-corpus.mjs";

const write = process.argv.includes("--write");

/**
 * id → { keys, prompts, context, wordLimit }
 *
 * `keys` is keyed by question number. A bare string is one accepted answer;
 * an array is "any of these", in-limit form first because review shows it.
 */
const FIXES = {
  // ── Keys shortened to the span a candidate would write ──────────────────
  "drill-20260614-synaptic-transmission": {
    // "…coordinate the docking and subsequent fusion of … vesicles"
    keys: { 2: ["docking and fusion", "docking and subsequent fusion"] },
  },
  "drill-20260615-120006-deep-sea-mining-ethics": {
    keys: {
      2: ["social and environmental", "social and environmental costs"],
      4: ["centuries", "centuries, if not millennia"],
    },
  },
  "drill-20260615-gravitational-waves": {
    keys: { 3: ["atomic nucleus", "smaller than an atomic nucleus"] },
  },
  "drill-20260615-120005-neuroplasticity-learning": {
    keys: {
      2: ["long-term potentiation", "long-term potentiation and depression"],
      3: ["grey matter density", "increase in grey matter density"],
      4: ["maladaptive behaviours", "reinforcement of maladaptive behaviours"],
    },
  },
  "rd-sa-paper-history-8": {
    // "fibres from tree bark, hemp and rags" — name two of the three.
    keys: { 3: ["bark and hemp", "tree bark and hemp"] },
  },
  "rd-sa-bamboo-uses-10": {
    // The numeral form is what the limit's "AND/OR A NUMBER" is for.
    keys: { 2: ["1 metre per day", "over one metre per day"] },
  },
  "rd-sa-bees-communication-6": {
    // "The angle of the dance relative to the sun indicates the direction to
    // the food source." The article is optional, as Cambridge writes it.
    keys: { 3: ["(the) direction", "the direction to the food source"] },
  },
  "rd-sa-green-roofs-4": {
    // A list of five benefits; any one of them answers "name one".
    keys: {
      1: ["tackling air pollution", "growing food", "saving on energy costs"],
      5: ["enough water", "keeping enough water at roof height"],
    },
  },
  "rd-sa-lightning-science-9": {
    keys: {
      3: ["one-third", "one-third the speed of light"],
      4: ["hotter", "hotter than the surface of the sun"],
      5: ["rapid expansion", "rapid expansion of air"],
    },
  },
  "rd-sa-museum-conservation-11": {
    keys: { 1: ["custodians", "custodians of human history"] },
  },
  "rd-sa-sleep-science-5": {
    // The passage gives both the abbreviation and the phrase it stands for:
    // "rapid eye movement sleep (REM) and non-REM sleep".
    keys: { 1: ["REM and non-REM", "rapid eye movement and non-REM"] },
  },
  "rd-tc-100-4": {
    keys: { 2: ["stable electrical current", "continuous, stable electrical current"] },
  },
  "rd-tc-major-egyptian-pyramids": {
    keys: { 4: ["(the) smallest", "smallest of the three"] },
  },

  // ── Keys that never occurred in the passage ─────────────────────────────
  "rd-sa-microplastics-9": {
    keys: {
      // The passage spells it "millimeters"; the key had crossed the Atlantic,
      // so the answer it was asking for appeared nowhere in the text.
      1: ["1 micrometer to 5 millimeters", "1 micrometer to 5 millimetres"],
      // "often over hundreds or thousands of years" — not "to".
      4: ["thousands of years", "hundreds or thousands of years"],
    },
  },
  "rd-sa-internet-history-3": {
    // Left as the passage prints it, en dash and all. This key is why
    // `comparable()` now folds an en dash to a hyphen: a candidate typing the
    // ordinary hyphen their keyboard gives them was marked wrong on a right
    // answer. Fixing the comparator is what fixes it — a second spelling in
    // the key would only paper over it here, and read as a typo in review.
    keys: { 2: "Tim Berners-Lee 1989–90" },
  },

  // ── Questions that asked for two facts under a three-word limit ─────────
  "rd-sa-archaeology-7": {
    prompts: { 1: "Where were the first stone tools developed?" },
    keys: {
      1: ["Lomekwi", "Lomekwi in East Africa"],
      // "looting destroys irreplaceable artifacts, pseudoarchaeology and
      // misinformation complicate the field" — any one answers "name one".
      5: ["looting", "pseudoarchaeology", "misinformation"],
    },
  },
  "rd-sa-coral-reefs-4": {
    prompts: { 4: "Name one threat to coral reef survival mentioned in the passage." },
    keys: { 4: ["ocean acidification", "rising ocean temperatures", "excess nutrients"] },
  },
  "rd-sa-renewable-energy-2": {
    prompts: {
      2: "In certain regions, which renewable source is already among the cheapest for new electricity generation?",
    },
    keys: { 2: ["photovoltaic solar", "onshore wind"] },
  },

  // ── Gaps reshaped so the answer fits the limit ──────────────────────────
  "rd-sc-1": {
    // The sentence already supplied "the"; moving "City of" into it leaves the
    // two words the passage actually tests.
    prompts: {
      3: "Because of its specific physical landscape, Rome is frequently called the City of {{blank}}.",
    },
    keys: { 3: "Seven Hills" },
  },
  "rd-sumc-rainforests": {
    // "…contain more than half of the world's plant and animal species."
    // Moving "species" into the summary leaves a three-word gap instead of a
    // four-word one, and three is a limit a real paper prints.
    context: (c) => c.replace("world's 2_____.", "world's 2_____ species."),
    wordLimit: "NO MORE THAN THREE WORDS",
    keys: { 2: "plant and animal" },
  },
};

/** Rewrite the limit in the data field and in the prose the candidate reads. */
function applyLimit(group, phrase) {
  const re = /NO MORE THAN (?:ONE|TWO|THREE|FOUR|\d+) WORDS?(?:\s+(?:AND\/OR|AND|OR)\s+A\s+NUMBER)?/gi;
  return {
    ...group,
    wordLimit: phrase,
    instructions: String(group.instructions ?? "").replace(re, phrase),
  };
}

const docs = await neonReadingDrillDocs();
let drills = 0;
let edits = 0;
const missing = [];

for (const [id, fix] of Object.entries(FIXES)) {
  const d = docs.find((x) => x.id === id);
  if (!d) { missing.push(id); continue; }

  let group = { ...d.group };
  const answers = { ...(d.answers ?? {}) };
  const lines = [];

  if (fix.wordLimit) {
    group = applyLimit(group, fix.wordLimit);
    lines.push(`     wordLimit  ${JSON.stringify(d.group.wordLimit)} → ${JSON.stringify(fix.wordLimit)}`);
    edits += 1;
  }
  if (fix.context) {
    const next = fix.context(String(group.context ?? ""));
    if (next === group.context) throw new Error(`${id}: context edit matched nothing — the row has moved`);
    group = { ...group, context: next };
    lines.push(`     context    …${next.slice(Math.max(0, next.indexOf("2_____") - 40), next.indexOf("2_____") + 14)}…`);
    edits += 1;
  }
  if (fix.prompts) {
    group = {
      ...group,
      items: (group.items ?? []).map((it) =>
        fix.prompts[it.number] ? { ...it, prompt: fix.prompts[it.number] } : it,
      ),
    };
    for (const [n, p] of Object.entries(fix.prompts)) {
      lines.push(`     Q${n} prompt  ${JSON.stringify(p)}`);
      edits += 1;
    }
  }
  for (const [n, key] of Object.entries(fix.keys ?? {})) {
    if (answers[n] === undefined) throw new Error(`${id}: no answer at Q${n} — the row has moved`);
    lines.push(`     Q${n} key     ${JSON.stringify(answers[n])} → ${JSON.stringify(key)}`);
    answers[n] = key;
    edits += 1;
  }

  console.log(`  ${id}  [${group.type}]`);
  for (const l of lines) console.log(l);
  if (write) await writeNeonDrill(d.rowId ?? d.id, group, answers);
  drills += 1;
}

if (missing.length) {
  console.error(`\n✗ not found live: ${missing.join(", ")}`);
  process.exit(1);
}

console.log(
  write
    ? `\nApplied ${edits} edit(s) across ${drills} drill(s).`
    : `\nDRY RUN — nothing written. ${edits} edit(s) across ${drills} drill(s).\nRe-run with --write to apply.`,
);
