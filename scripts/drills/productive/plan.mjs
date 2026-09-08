// Shared plumbing for the Writing and Speaking drill generators: where packs
// live, what each drill kind's JSON has to look like, and who mints the ids.
//
// The productive skills have no answer key, so the drills cut them into
// sub-skills that CAN be graded — the overview of a chart, the position in a
// thesis, the four bullets of a cue card (see src/data/drills/productive/
// kinds.ts). This file is the machine-readable half of that catalogue: one
// registry entry per kind, carrying the shape a generated set must have, the
// authoring rules that go into the prompt, and the check that runs before a
// pack is allowed on disk.
//
// Adding a drill kind is adding one entry here. Nothing else in the pipeline
// knows the names of any particular drill.
import fs from "node:fs";
import path from "node:path";

export const ROOT = process.cwd();
export const DATA_DIR = path.join(ROOT, "src/data/drills/productive");
export const PACK_DIR = path.join(DATA_DIR, "packs");
export const GENERATED = path.join(DATA_DIR, "generated.ts");

/* ────────────────────────────── ids ──────────────────────────────
 *
 * The pipeline mints every id — set ids and exercise ids both — and the model
 * is never asked for one. Two reasons, and neither is tidiness:
 *
 *   1. `content.test.ts` asserts exercise ids are unique across the whole
 *      corpus. A model that picks its own ids collides with the hand-written
 *      seed sets roughly as often as it doesn't, and the failure surfaces in
 *      the test suite rather than in the generator that caused it.
 *   2. A generated id carries a `g`: `co-g1`, never `co-3`. Hand-written seed
 *      content and generated content are then distinguishable at a glance in
 *      any stack trace, diff or bug report, forever.
 */
export function setId(prefix, n) {
  return `${prefix}-g${n}`;
}
export function exerciseId(setIdValue, i) {
  return `${setIdValue}-e${i + 1}`;
}

/** Next free generated number for a kind, so re-runs append instead of clobber. */
export function nextIndex(kindSlug) {
  const dir = packDir(kindSlug);
  if (!fs.existsSync(dir)) return 1;
  const used = fs
    .readdirSync(dir)
    .filter((f) => f.endsWith(".json"))
    .map((f) => Number(/-g(\d+)\.json$/.exec(f)?.[1] ?? 0));
  return used.length ? Math.max(...used) + 1 : 1;
}

export function packDir(kindSlug) {
  return path.join(PACK_DIR, kindSlug);
}
export function packPath(kindSlug, id) {
  return path.join(packDir(kindSlug), `${id}.json`);
}

/** Every pack on disk for a kind, oldest generated number first. */
export function readPacks(kindSlug) {
  const dir = packDir(kindSlug);
  if (!fs.existsSync(dir)) return [];
  return fs
    .readdirSync(dir)
    .filter((f) => f.endsWith(".json"))
    .sort((a, b) => Number(/-g(\d+)\./.exec(a)?.[1] ?? 0) - Number(/-g(\d+)\./.exec(b)?.[1] ?? 0))
    .map((f) => JSON.parse(fs.readFileSync(path.join(dir, f), "utf8")));
}

/* ─────────────────────── JSON out of a chat CLI ───────────────────────
 *
 * Lifted whole from scripts/courses/gen-quizzes.mjs, for the same reason it
 * exists there: the CLI wraps its answer in prose and sometimes in a banner
 * that is itself a bracketed token, so "find the first [" is not enough. Scan
 * every opening bracket, take the first one whose matching close parses AND
 * whose contents are objects.
 */
export function extractJson(stdout) {
  const s = String(stdout);
  const matchingEnd = (from) => {
    let depth = 0;
    let inStr = false;
    for (let i = from; i < s.length; i++) {
      const ch = s[i];
      if (inStr) {
        if (ch === "\\") i++;
        else if (ch === '"') inStr = false;
      } else if (ch === '"') inStr = true;
      else if (ch === "[") depth++;
      else if (ch === "]" && --depth === 0) return i;
    }
    return -1;
  };
  let lastErr = null;
  for (let i = s.indexOf("["); i !== -1; i = s.indexOf("[", i + 1)) {
    const end = matchingEnd(i);
    if (end === -1) continue;
    try {
      const parsed = JSON.parse(s.slice(i, end + 1));
      if (Array.isArray(parsed) && parsed.length && typeof parsed[0] === "object" && parsed[0] !== null)
        return parsed;
    } catch (e) {
      lastErr = e;
    }
  }
  throw new Error(
    `no parseable JSON array in CLI response${lastErr ? ` (${String(lastErr.message).slice(0, 80)})` : ""}`,
  );
}

/* ─────────────────────────── shared rules ─────────────────────────── */

/**
 * The exercise ladder, restated for a prompt.
 *
 * `validateSet` enforces two things the model cannot see: a set uses at least
 * two kinds, and it finishes on a higher rung than it opened on. Telling the
 * model the rule up front is much cheaper than discovering it in the retry.
 */
export const LADDER_RULE = `
Every set is a LADDER of exercises, not a list. The seven kinds, easiest evidence first:
  flashcard (recall) < choice (know) < verdict (notice) < gap (choose) < matching (connect) < error-hunt (repair) < builder (produce)
Rules the validator enforces:
  - 3 to 5 exercises per set.
  - At least TWO different kinds.
  - The last exercise must sit HIGHER on the ladder than the first.
  - Never finish on "flashcard" — it is graded by the reader, so it proves nothing.
`.trim();

export const EXERCISE_SHAPES = `
Exercise JSON, by "kind". Every exercise carries "prompt" (one imperative line)
and "why" (what the answer teaches — never a restatement of the prompt).
DO NOT write an "id" field. The pipeline assigns ids.

  {"kind":"flashcard","prompt":"…","why":"…","front":"the cue, a question","back":"what was being recalled","example":"one sentence using it"}
  {"kind":"choice","prompt":"…","why":"…","question":"ends with ?","options":["3 to 5 competing accounts"],"answer":0}
  {"kind":"verdict","prompt":"…","why":"…","sentence":"…","correct":false,"fix":"the corrected sentence"}
      ("fix" is REQUIRED when correct is false, and must be ABSENT when correct is true.)
  {"kind":"gap","prompt":"…","why":"…","sentence":"a sentence with ___ marking the blank","options":["forms of ONE thing"],"answer":0}
  {"kind":"matching","prompt":"…","why":"…","pairs":[{"left":"cue","right":"partner"}]}
      (3 to 5 pairs. Every left unique, every right unique.)
  {"kind":"error-hunt","prompt":"…","why":"…","tokens":["one","word","per","tile,"],"wrong":2,"fix":"replacement"}
      (Split on spaces with punctuation attached to its word. "wrong" indexes "tokens".)
  {"kind":"builder","prompt":"…","why":"…","bank":["tiles","in","any","order"],"accept":["The whole sentence, written out."],"hint":"optional"}
      (EVERY word of EVERY accepted sentence must appear in the bank, spelled and
       punctuated identically — "waste," with the comma is a different tile from
       "waste". Write the sentence first, split it into tiles, then add one or two
       distractors. The validator rebuilds each accepted sentence from the bank and
       rejects the exercise if it cannot.
       The LAST tile carries NO full stop, question mark or exclamation mark:
       "accept" ends "… to rise." and the tile is "rise". The reader taps tiles and
       the interface prints the terminator, so a tile ending in "." can never be
       matched and the whole exercise is rejected.)
`.trim();

const QUALITY = `
Quality bar — a set that misses these is worse than no set:
  - Every wrong option is a mistake a real IELTS candidate makes. Filler options test reading speed, not English.
  - "why" explains the mechanism. If it could be pasted under any other exercise, rewrite it.
  - British spelling. IELTS register: no exclamation marks, no "Let's", no emoji.
  - Nothing may reference a lesson, a page, or "the text above". The drill stands alone.
`.trim();

export const COMMON_RULES = `${LADDER_RULE}\n\n${EXERCISE_SHAPES}\n\n${QUALITY}`;

/* ────────────────────────── the registry ────────────────────────── */

const ex = (n = "3 to 5") => `"exercises": [ ${n} exercise objects, per the shapes above ]`;

/**
 * One entry per generated drill kind.
 *
 *   slug     URL segment / pack directory. Matches kinds.ts where one exists.
 *   skill    "writing" | "speaking".
 *   array    The array in content.ts this extends — the barrel re-exports it.
 *   type     TS type the generated barrel annotates the array with.
 *   prefix   Id stem. Matches the hand-written seed ids so the corpus reads consistently.
 *   unit     What one generated pack IS, in the prompt's words.
 *   shape    The JSON one pack must be.
 *   rules    Authoring rules specific to this drill.
 *   check    Shape validation beyond the exercise engine. Returns a string on failure.
 *   flat     The pack IS the item — it carries no nested `exercises` array.
 *   nestedId Name of a sub-object that carries the pack's id too (cohesion's
 *            `reorder` is a `ReorderSet`, and the type requires its own id).
 *   isExercise  The pack is itself an Exercise, so the grading engine validates it directly.
 *
 * `flat` and `isExercise` are not the same thing and conflating them costs
 * content. A cue card is flat but is not an exercise — it is a topic and four
 * bullets the player renders. An error hunt is flat AND an exercise: the pack
 * is one `error-hunt` object, so `validateExercise` has to see it or a pack with
 * a `wrong` index pointing past the end of `tokens` ships unnoticed.
 */
export const REGISTRY = [
  {
    slug: "chart-overview",
    skill: "writing",
    array: "CHART_OVERVIEW",
    type: "ChartOverviewSet",
    prefix: "co",
    unit: "one chart and the exercises that find its overview",
    shape: `{
  "chart": {"kind":"bar"|"line"|"pie","title":"the caption a paper prints","unit":"e.g. thousands","categories":["…"],"series":[{"name":"…","values":[numbers]}]},
  ${ex()}
}`,
    rules: `
- The chart must HAVE an overview: one or two sentences that are true of the whole picture (the biggest mover, the crossover, the group that behaves unlike the rest). A chart whose bars are all similar teaches nothing.
- Every series must have exactly as many values as there are categories.
- A pie chart has ONE series and its values must total 100.
- Numbers must be plausible for the caption. Do not invent a country's GDP.
- At least one exercise must be about the OVERVIEW rather than about a single value.`,
    check(s) {
      const c = s.chart;
      if (!c || !["bar", "line", "pie"].includes(c.kind)) return "chart.kind must be bar|line|pie";
      if (!Array.isArray(c.categories) || c.categories.length < 3) return "chart needs 3+ categories";
      if (!Array.isArray(c.series) || !c.series.length) return "chart needs a series";
      for (const ser of c.series) {
        if (!Array.isArray(ser.values) || ser.values.length !== c.categories.length)
          return `series "${ser.name}" has ${ser.values?.length} values for ${c.categories.length} categories`;
        if (ser.values.some((v) => typeof v !== "number" || !Number.isFinite(v)))
          return `series "${ser.name}" has a non-numeric value`;
      }
      if (c.kind === "pie") {
        if (c.series.length !== 1) return "a pie chart has exactly one series";
        const total = c.series[0].values.reduce((a, b) => a + b, 0);
        if (Math.abs(total - 100) > 1) return `pie values total ${total}, not 100`;
      }
      return null;
    },
  },
  {
    slug: "thesis",
    skill: "writing",
    array: "THESIS",
    type: "{ id: string; task: string; exercises: Exercise[] }",
    prefix: "th",
    unit: "one Task 2 question and the exercises that test whether a thesis answers it",
    shape: `{ "task": "the full Task 2 question, verbatim as a paper would print it", ${ex()} }`,
    rules: `
- The question must be a real IELTS Task 2 shape: opinion, discuss both views, advantages and disadvantages, problem and solution, or two-part.
- The drill is about whether a thesis ANSWERS the question asked — not whether it is well written. A fluent thesis that answers a different question is the most valuable wrong option you can write.
- At least one exercise must contrast a thesis that takes a position with one that only announces the topic.`,
    check(s) {
      if (typeof s.task !== "string" || s.task.length < 40) return "task must be a full Task 2 question";
      return null;
    },
  },
  {
    slug: "paraphrase",
    skill: "writing",
    array: "PARAPHRASE",
    type: "{ id: string; source: string; exercises: Exercise[] }",
    prefix: "pp",
    unit: "one prompt sentence and the exercises that test paraphrasing it",
    shape: `{ "source": "the sentence from the question that must be paraphrased", ${ex()} }`,
    rules: `
- A paraphrase changes the WORDS and keeps the MEANING. Options that quietly narrow or widen the claim are the ones worth writing — "many people" becoming "most people" is the classic band-6 slip.
- Never accept a paraphrase that merely swaps one word for a thesaurus synonym and leaves the grammar identical.
- The source sentence must be the kind of sentence an IELTS question actually opens with.`,
    check(s) {
      if (typeof s.source !== "string" || s.source.length < 30) return "source must be a full sentence";
      return null;
    },
  },
  {
    slug: "cohesion",
    skill: "writing",
    array: "COHESION",
    type: "{ reorder: ReorderSet; exercises: Exercise[] }",
    prefix: "ch",
    nestedId: "reorder",
    unit: "one scrambled paragraph and the exercises about how it holds together",
    shape: `{
  "reorder": {"task":"the Task 2 question the paragraph answers","sentences":["in CORRECT order"],"roles":["one label per sentence, e.g. Claim, Support, Example, Link back"],"why":"why this order and no other"},
  ${ex()}
}`,
    rules: `
- Write the sentences in the CORRECT order. The player shuffles them.
- Exactly one role per sentence, in the same order. Four or five sentences.
- The order must be forced by the language, not by taste: a pronoun, a connective or a demonstrative in each sentence should point back at the one before it. If two sentences could swap without damage, rewrite one.
- "why" must name the mechanism, not restate the roles.`,
    check(s) {
      const r = s.reorder;
      if (!r) return "missing reorder";
      if (!Array.isArray(r.sentences) || r.sentences.length < 4) return "reorder needs 4+ sentences";
      if (!Array.isArray(r.roles) || r.roles.length !== r.sentences.length)
        return `roles (${r.roles?.length}) must match sentences (${r.sentences.length})`;
      if (typeof r.why !== "string" || r.why.length < 40) return "reorder.why must explain the order";
      return null;
    },
  },
  {
    slug: "examiner-eye",
    skill: "writing",
    array: "EXAMINER_EYE",
    type: "ExaminerPair",
    flat: true,
    prefix: "ee",
    unit: "two answers to the same task, at least one band apart",
    shape: `{
  "task": "the task both answers respond to",
  "a": {"text":"the answer, one paragraph","band":6,"notes":["what the examiner marks it down or up for"]},
  "b": {"text":"…","band":8,"notes":["…"]}
}`,
    rules: `
- The two bands must differ by at least 1.0, and the gap must be VISIBLE in the text. Two paragraphs that read the same cannot be marked a band apart.
- Notes are what an examiner writes in the margin, tied to a criterion: Task Response, Coherence and Cohesion, Lexical Resource, Grammatical Range and Accuracy.
- The weaker answer must be a REAL weak answer — fluent-sounding, on topic, and still band 6. A deliberately broken one teaches nothing.
- 2 to 4 notes a side.`,
    check(s) {
      for (const side of ["a", "b"]) {
        const v = s[side];
        if (!v || typeof v.text !== "string" || v.text.length < 120) return `${side}.text too short to judge`;
        if (typeof v.band !== "number" || v.band < 4 || v.band > 9) return `${side}.band out of range`;
        if (!Array.isArray(v.notes) || v.notes.length < 2) return `${side}.notes needs 2+ notes`;
      }
      if (Math.abs(s.a.band - s.b.band) < 1) return "the two bands must differ by at least 1.0";
      return null;
    },
  },
  {
    slug: "sprint",
    skill: "writing",
    array: "SPRINT",
    type: "SprintPrompt",
    flat: true,
    prefix: "sp",
    unit: "one Task 2 question and the words a paraphrased introduction must not reuse",
    shape: `{ "task": "the full Task 2 question", "taskWords": ["content words from the question that the candidate must paraphrase away"] }`,
    rules: `
- taskWords are the CONTENT words of the question — nouns, verbs, adjectives that carry the topic. Never articles, prepositions or auxiliaries.
- 4 to 8 of them, lowercase, singular where natural. These are what the drill blocks, so a word the candidate genuinely cannot avoid ("people" in a question about people) should not be listed.`,
    check(s) {
      if (typeof s.task !== "string" || s.task.length < 40) return "task must be a full Task 2 question";
      if (!Array.isArray(s.taskWords) || s.taskWords.length < 4 || s.taskWords.length > 8)
        return "taskWords must hold 4 to 8 content words";
      const stop = new Set(["the", "a", "an", "of", "to", "in", "and", "or", "is", "are", "be", "that", "this"]);
      const bad = s.taskWords.find((w) => stop.has(String(w).toLowerCase()));
      if (bad) return `"${bad}" is a function word, not a content word`;
      return null;
    },
  },
  {
    slug: "error-hunt",
    skill: "writing",
    array: "ERROR_HUNT",
    type: "Exercise",
    prefix: "eh",
    unit: "loose error-hunt exercises — this pack is a flat list, not a set",
    isExercise: true,
    flat: true,
    shape: `an "error-hunt" exercise object (see the shapes above)`,
    rules: `
- Every sentence must be one a band-6 IELTS candidate would actually write: on topic, fluent, and wrong in exactly one place.
- The wrong token must be findable from the sentence alone. No missing context, no ambiguity about which word is at fault.
- Spread the errors across different faults: subject-verb agreement, article, preposition, tense, countability, word form. Do not write five agreement errors.`,
    check() {
      return null;
    },
  },
  {
    slug: "rapid-fire",
    skill: "speaking",
    array: "RAPID_FIRE",
    type: "{ id: string; topic: string; question: string }",
    prefix: "rf",
    unit: "one Part 1 question",
    flat: true,
    shape: `{ "topic": "the Part 1 topic, e.g. Hometown", "question": "the examiner's question, one sentence" }`,
    rules: `
- Part 1 topics are ordinary and personal: hometown, work or study, weather, food, music, transport, hobbies, technology, shopping, sleep.
- The question must be answerable in 20 to 30 seconds by anyone, with no specialist knowledge.
- Two questions per topic: one factual opener, one that invites an opinion or a comparison.
- Never a Part 3 question. "What are the advantages of public transport for society?" belongs nowhere near this drill.`,
    check(s) {
      if (typeof s.question !== "string" || !s.question.trim().endsWith("?")) return "question must end in ?";
      if (typeof s.topic !== "string" || !s.topic) return "missing topic";
      if (s.question.split(/\s+/).length > 22) return "Part 1 questions are short — this reads like Part 3";
      return null;
    },
  },
  {
    slug: "cue-card",
    skill: "speaking",
    array: "CUE_CARDS",
    type: "CueCardSet",
    flat: true,
    prefix: "cc",
    unit: "one Part 2 cue card and its four bullets",
    shape: `{ "topic": "Describe …", "bullets": [{"text":"the bullet as printed on the card","cues":["words a real spoken answer to this bullet contains"]}] }`,
    rules: `
- A cue card is "Describe X" plus exactly four bullets. The fourth is almost always the "and explain why/how…" one that carries the band.
- "cues" is NOT a hint and NOT a paraphrase of the bullet. The app checks a candidate's transcript for these words to decide whether the bullet was covered, so they must be the words an ANSWER uses, never the words the bullet uses. "where you went" is cued by "city", "village", "abroad", "travelled" — not by "where" or "went".
- 8 to 14 cues per bullet, lowercase, single words or short phrases. Include the ordinary answers before the interesting ones: a drill that only matches a vivid answer marks an honest plain one as a miss.
- The topic must be describable by a candidate anywhere in the world. Nothing that assumes money, travel or a particular country.`,
    check(s) {
      if (typeof s.topic !== "string" || s.topic.length < 10) return "topic must be a cue-card line";
      if (!Array.isArray(s.bullets) || s.bullets.length !== 4) return "a cue card has exactly 4 bullets";
      for (const b of s.bullets) {
        if (!b || typeof b.text !== "string" || !b.text) return "every bullet needs its printed text";
        if (!Array.isArray(b.cues) || b.cues.length < 6)
          return `bullet "${b.text}" needs 6+ cues — they are what the transcript is matched against`;
        const own = new Set(String(b.text).toLowerCase().split(/\W+/).filter(Boolean));
        if (b.cues.every((c) => own.has(String(c).toLowerCase())))
          return `bullet "${b.text}" cues only repeat the bullet's own words`;
      }
      return null;
    },
  },
  {
    slug: "shadowing",
    skill: "speaking",
    array: "SHADOWING",
    type: "ShadowSet",
    flat: true,
    prefix: "sh",
    unit: "one question and the model answer the learner shadows",
    shape: `{ "question": "the examiner's question", "script": "the model answer, spoken English, 60 to 110 words" }`,
    rules: `
- The script is SPOKEN English: contractions, a false start is fine, sentences that run on the way real speech does. A written paragraph read aloud is the wrong thing to shadow.
- It must be shadowable — no tongue-twisters, no clause nested four deep.
- Band 7 to 8: natural connectives, one or two precise words, no memorised-essay phrasing ("In today's modern society").`,
    check(s) {
      if (typeof s.question !== "string" || !s.question.trim().endsWith("?")) return "question must end in ?";
      const w = String(s.script || "").split(/\s+/).filter(Boolean).length;
      if (w < 55 || w > 120) return `script is ${w} words — shadowing wants 60 to 110`;
      return null;
    },
  },
  {
    slug: "extend-it",
    skill: "speaking",
    array: "EXTEND_IT",
    type: "{ id: string; question: string; seed: string }",
    flat: true,
    prefix: "ex",
    unit: "one question and the too-short answer the learner must extend",
    shape: `{ "question": "the examiner's question", "seed": "a bare, true, band-5 answer of one short sentence" }`,
    rules: `
- The seed must be the answer a nervous candidate gives: correct, relevant and over in four seconds. "Yes, I do." is the archetype.
- It must be EXTENDABLE in an obvious direction — a reason, an example, a contrast — without needing facts the candidate would not have.
- Never write the extension. The drill is the learner producing it.`,
    check(s) {
      if (typeof s.question !== "string" || !s.question.trim().endsWith("?")) return "question must end in ?";
      const w = String(s.seed || "").split(/\s+/).filter(Boolean).length;
      if (!w) return "missing seed";
      if (w > 12) return `seed is ${w} words — it must be short enough to feel unfinished`;
      return null;
    },
  },
  {
    slug: "word-stress",
    skill: "speaking",
    array: "WORD_STRESS",
    type: "StressWord",
    prefix: "ws",
    unit: "one word split into syllables with its stress marked",
    flat: true,
    shape: `{ "word":"photography", "syllables":["pho","TO","gra","phy"], "stress":1, "why":"the rule, and what it contrasts with" }`,
    rules: `
- The syllables joined together must spell the word EXACTLY, letter for letter, ignoring case. The validator checks this.
- "stress" is the 0-based index of the stressed syllable, and the stressed syllable is written in CAPITALS.
- Choose words IELTS candidates actually stress wrongly, and prefer ones that carry a rule ("-ic pulls stress to the syllable before it") over one-off exceptions.
- "why" must state the rule and, where one exists, the near-miss it contrasts with.`,
    check(s) {
      if (!Array.isArray(s.syllables) || s.syllables.length < 2) return "needs 2+ syllables";
      if (typeof s.stress !== "number" || s.stress < 0 || s.stress >= s.syllables.length)
        return "stress must index a syllable";
      const joined = s.syllables.join("").toLowerCase();
      if (joined !== String(s.word || "").toLowerCase())
        return `syllables spell "${joined}", not "${s.word}"`;
      if (s.syllables[s.stress] !== String(s.syllables[s.stress]).toUpperCase())
        return "the stressed syllable must be written in CAPITALS";
      return null;
    },
  },
  {
    slug: "minimal-pairs",
    skill: "speaking",
    array: "MINIMAL_PAIRS",
    type: "MinimalPair",
    prefix: "mp",
    unit: "one minimal pair",
    flat: true,
    shape: `{ "pair":["ship","sheep"], "play":1, "sound":"/ɪ/ vs /iː/" }`,
    rules: `
- A minimal pair differs in exactly ONE sound. "ship/sheep" yes; "ship/sheet" no.
- "play" is 0 or 1 — which of the two the voice says.
- "sound" names both phonemes in IPA, in the order the pair is written.
- Prefer the contrasts an Uzbek or Russian first language makes hard: /ɪ/ vs /iː/, /æ/ vs /e/, /v/ vs /w/, /θ/ vs /s/, /ɔː/ vs /ɜː/.`,
    check(s) {
      if (!Array.isArray(s.pair) || s.pair.length !== 2) return "pair must hold exactly two words";
      if (s.pair[0] === s.pair[1]) return "the two words must differ";
      if (s.play !== 0 && s.play !== 1) return "play must be 0 or 1";
      if (typeof s.sound !== "string" || !s.sound.includes("/")) return "sound must name the phonemes in IPA";
      return null;
    },
  },
];

/** Task 1 and Task 2 question types get one pack per type — the `variants` axis. */
export const TASK_TYPES = {
  1: ["bar-chart", "line-graph", "pie-chart", "table", "process", "map", "mixed"],
  2: ["opinion", "discussion", "advantages", "problem-solution", "two-part"],
};

export function findKind(slug) {
  return REGISTRY.find((k) => k.slug === slug) ?? null;
}
export function kindsFor(skill) {
  return REGISTRY.filter((k) => k.skill === skill);
}
