/**
 * Question builders for the vocabulary games (pure, no I/O, no React).
 *
 * The corpus is the only source of truth here: every question is assembled
 * from an authored field of a word body — the definition (Match, Speed Round,
 * True or False, Memory), the collocation list (Collocations). Nothing is
 * generated, so a question can never assert something the deck does not.
 *
 * Two rules hold across all of them, and both are here rather than in each
 * game: a clue never shows the word it is asking for (`maskLeak`), and a
 * distractor is never a second right answer — checked against the pattern in
 * Collocations, against the definition everywhere else.
 *
 * Randomness enters through an injected `rng` so every builder is testable.
 */

import { isNew, wordKey, type VocabProgressMap } from "./srs";

/** The fields a game needs off a word body. */
export type GameWord = {
  word: string;
  pos: string;
  definition: string;
  example: string;
  collocations: string[];
};

export type Rng = () => number;

/** Fisher–Yates over a copy. */
export function shuffle<T>(items: readonly T[], rng: Rng = Math.random): T[] {
  const out = items.slice();
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

export type PickOptions = {
  /**
   * Word keys this game asked recently, most recent first — see ./seen.
   * Omit and the round is a plain random sample, which repeats.
   */
  seen?: ReadonlyArray<string>;
  rng?: Rng;
};

/**
 * Choose the words a round will ask about.
 *
 * Two rules, and the order between them is the whole design:
 *
 * 1. **Words this game has not asked lately come first.** Sampling at random
 *    from a small pool repeats — ten of 38 words drawn fresh each time hand
 *    back half the previous round. Dealing the unasked ones first turns that
 *    into a rotation: the pool comes round before anything comes round twice.
 * 2. **Within those, words the learner has met come first.** A game is
 *    revision, so it should reach for the words they are building. Unmet words
 *    top the round up, which is what lets the games work on day one instead of
 *    turning most of the practice board into "learn something first" signs.
 *
 * Freshness has to outrank metness, not the other way round. A learner with
 * five met words and a met-first rule sees those same five every round — which
 * is exactly the repetition this is here to fix. Ranking freshness first costs
 * nothing: the seen log is bounded (`SEEN_CAP`), so met words drop out of it
 * and come back round on their own.
 *
 * When everything has been asked, the fallback is oldest-asked-first — still a
 * rotation, just a strict one, and deliberately not shuffled.
 *
 * Returns candidates **in rotation order**, best first. Callers over-pick
 * (a collocations round asks for twenty to fill ten, because not every word
 * has a pattern that still names something once the headword is cut out) and
 * must consume that order rather than re-shuffling it, or the words this round
 * was meant to skip come straight back.
 */
export function pickGameWords<T extends { word: string }>(
  pool: ReadonlyArray<T>,
  entries: Readonly<VocabProgressMap>,
  count: number,
  { seen = [], rng = Math.random }: PickOptions = {},
): T[] {
  const askedAt = new Map(seen.map((k, i) => [k, i]));
  const deduped = new Set<string>();
  const freshMet: T[] = [];
  const freshUnmet: T[] = [];
  const stale: Array<{ w: T; at: number }> = [];

  for (const w of pool) {
    const key = wordKey(w.word);
    if (deduped.has(key)) continue;
    deduped.add(key);

    const at = askedAt.get(key);
    if (at === undefined) {
      (isNew(entries[key]) ? freshUnmet : freshMet).push(w);
    } else {
      stale.push({ w, at });
    }
  }

  // Higher index = asked longer ago.
  stale.sort((a, b) => b.at - a.at);

  const ordered = [
    ...shuffle(freshMet, rng),
    ...shuffle(freshUnmet, rng),
    ...stale.map((s) => s.w),
  ];
  return ordered.slice(0, Math.max(0, Math.floor(count)));
}

/* ──────────────── cutting a word out of text it appears in ─────────────── */
/*
 * Shared by Collocations, which blanks a headword out of one of its own
 * collocations, and by `maskLeak`, which blanks it out of a definition that
 * would otherwise give the answer away. It was written for a Gap-fill game
 * that cut the word out of its example sentence; that game is gone and this
 * is the half of it worth keeping.
 */

function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/**
 * The stem an inflected form has to start with.
 *
 * Only the silent final "e" comes off ("mitigate" → "mitigat", so that
 * "mitigating" and "mitigated" still match). Nothing else is stripped: a
 * shorter stem starts matching unrelated words, and blanking "artificial"
 * because the headword was "art" is worse than not building the question.
 */
function stemOf(word: string): string {
  const w = word.trim();
  return w.length > 3 && w.endsWith("e") ? w.slice(0, -1) : w;
}

/** How many letters an inflection may add to the stem. */
const MAX_SUFFIX = 4;

export type Gap = { before: string; answer: string; after: string };

/**
 * Cut the headword out of the sentence it was authored with.
 *
 * Returns the exact form that appeared — the sentence needs "mitigating", not
 * "mitigate" — or null when the sentence does not visibly contain the word,
 * in which case there is no honest question to ask and the word is skipped.
 */
export function makeGap(word: string, sentence: string): Gap | null {
  const stem = stemOf(word);
  if (!stem) return null;
  const re = new RegExp(
    `\\b${escapeRegExp(stem)}[a-z]{0,${MAX_SUFFIX}}\\b`,
    "i",
  );
  const m = re.exec(sentence);
  if (!m) return null;
  return {
    before: sentence.slice(0, m.index),
    answer: m[0],
    after: sentence.slice(m.index + m[0].length),
  };
}

/* ─────────────────────────────── collocations ──────────────────────────── */

export type CollocationItem<T extends GameWord = GameWord> = {
  w: T;
  /** The collocation with the headword cut out: "___ the impact". */
  before: string;
  after: string;
  /** The form that was cut out — usually the headword itself. */
  answer: string;
  /** Headwords to choose between, already shuffled. Includes the answer. */
  options: string[];
};

/**
 * Words that carry no lexical clue once the headword is gone.
 *
 * "and ___" is not a question — any adverb finishes it — and neither is
 * "___ that", which four verbs in this corpus answer. A pattern has to leave a
 * content word behind or it is asking the learner to read minds. Degree
 * adverbs are in here for the same reason: "increasingly ___" and "fully ___"
 * take half the adjectives in the language.
 *
 * The cost is nearly nothing. Of the 3,558 authored collocations 3,476 still
 * qualify, and 1,184 of the 1,186 headwords keep at least one usable pattern.
 */
const NO_CLUE = new Set([
  // function words
  "a", "an", "the", "and", "or", "but", "of", "to", "in", "on", "at", "for",
  "with", "by", "from", "as", "that", "this", "these", "those", "it", "its",
  "be", "is", "are", "was", "were", "been", "being", "have", "has", "had",
  "do", "does", "did", "not", "no", "so", "than", "then", "there", "their",
  "they", "them", "he", "she", "his", "her", "we", "us", "our", "you", "your",
  "if", "up", "out", "off", "into", "over", "under", "about", "onto", "upon",
  "which", "who", "what", "when", "while",
  // degree adverbs
  "very", "more", "most", "much", "quite", "fully", "highly", "increasingly",
  "particularly", "especially", "deeply", "widely", "strongly", "greatly",
  "entirely", "largely", "hardly", "barely", "nearly", "near", "far", "well",
  "less", "least", "too", "also", "still", "even", "rather", "somewhat",
  "relatively", "significantly", "considerably", "utterly", "totally",
]);

/** True when what is left of the collocation still names something. */
function hasClue(before: string, after: string): boolean {
  return `${before} ${after}`
    .toLowerCase()
    .split(/[^a-z']+/)
    .some((t) => t.length > 1 && !NO_CLUE.has(t));
}

/** Key a blanked collocation by its shape, for the collision check below. */
function patternKey(before: string, after: string): string {
  return `${before.trim().toLowerCase()}␟${after.trim().toLowerCase()}`;
}

function blankCollocation(word: string, phrase: string): Gap | null {
  return makeGap(word, phrase);
}

/**
 * Build "which word goes here?" questions from the authored collocation lists.
 *
 * The headword is cut out of one of its own collocations — "increasingly ___",
 * "___ the impact" — and the learner picks it from four headwords. The pattern
 * is the question, which is why the distractors are checked against it: if
 * "substantial" also lists "substantial risk", it cannot be offered against
 * "___ risk", because it would be a second right answer. English collocation
 * is many-to-many and the corpus knows its own overlaps, so this is the one
 * check that keeps the questions answerable. A pattern that keeps no content
 * word of its own is dropped for the same reason — see `NO_CLUE`.
 */
export function buildCollocationItems<T extends GameWord>(
  words: ReadonlyArray<T>,
  pool: ReadonlyArray<GameWord>,
  count: number,
  optionCount = 4,
  rng: Rng = Math.random,
): Array<CollocationItem<T>> {
  // Every pattern each word in the pool can satisfy, so a distractor that
  // would also be correct can be ruled out.
  const patterns = new Map<string, Set<string>>();
  for (const p of pool) {
    for (const c of p.collocations) {
      const g = blankCollocation(p.word, c);
      if (!g) continue;
      const key = patternKey(g.before, g.after);
      const set = patterns.get(key) ?? new Set<string>();
      set.add(p.word.toLowerCase());
      patterns.set(key, set);
    }
  }

  // **In the order given.** Callers over-pick from `pickGameWords`, which
  // returns its candidates in rotation order, so shuffling here before
  // selecting would hand a round back the words it asked last time. The round
  // is shuffled after the picking instead, which randomises the sequence
  // without touching the choice.
  const out: Array<CollocationItem<T>> = [];
  for (const w of words) {
    if (out.length >= count) break;

    const usable = w.collocations
      .map((c) => blankCollocation(w.word, c))
      .filter((g): g is Gap => g !== null && hasClue(g.before, g.after));
    if (usable.length === 0) continue;

    const gap = shuffle(usable, rng)[0];
    const key = patternKey(gap.before, gap.after);
    const alsoFits = patterns.get(key) ?? new Set<string>();

    const distractors: string[] = [];
    for (const cand of shuffle(pool, rng)) {
      if (distractors.length >= optionCount - 1) break;
      const name = cand.word.toLowerCase();
      if (name === w.word.toLowerCase()) continue;
      if (alsoFits.has(name)) continue;
      if (distractors.some((d) => d.toLowerCase() === name)) continue;
      distractors.push(cand.word);
    }
    if (distractors.length < optionCount - 1) continue;

    out.push({
      w,
      before: gap.before,
      after: gap.after,
      answer: gap.answer,
      options: shuffle([w.word, ...distractors], rng),
    });
  }
  return shuffle(out, rng);
}

/* ────────────────────────────────── match ──────────────────────────────── */

/** Split the round into boards of `perBoard` pairs, dropping a short tail. */
export function buildMatchBoards<T extends { word: string }>(
  words: ReadonlyArray<T>,
  perBoard: number,
  rng: Rng = Math.random,
): T[][] {
  const size = Math.max(2, Math.floor(perBoard));
  const deck = shuffle(words, rng);
  const boards: T[][] = [];
  for (let i = 0; i + size <= deck.length; i += size) {
    boards.push(deck.slice(i, i + size));
  }
  return boards;
}

/* ─────────────────────── shared: leaks and distractors ─────────────────── */

const MASK = "___";

/**
 * Blank out any form of `words` that shows up in `text`.
 *
 * Roughly a quarter of the corpus defines a phrase with one of its own parts —
 * "carbon sequestration" is "the long-term storage of carbon …" — which is
 * honest lexicography and a free answer in a game that shows the definition
 * and asks for the word. The word comes out through `makeGap`, the same cut
 * Collocations blanks its patterns with: same stem, same suffix budget, so
 * "sequestration" goes when the headword is "sequester".
 *
 * Adjacent masks collapse, so a two-word headword that appears whole reads
 * "___" rather than "___ ___" — which would have leaked its own length.
 *
 * Tokens of three letters or fewer are left alone: a three-letter stem plus
 * the four-letter suffix budget starts matching unrelated words, and mangling
 * a definition is worse than leaving "gas" in the clue for "greenhouse gas".
 */
export function maskLeak(text: string, ...words: string[]): string {
  let out = text;
  for (const word of words) {
    for (const raw of word.trim().split(/\s+/)) {
      const stem = stemOf(raw.replace(/[^a-zA-Z]/g, ""));
      if (stem.length < 4) continue;
      out = out.replace(
        new RegExp(`\\b${escapeRegExp(stem)}[a-z]{0,${MAX_SUFFIX}}\\b`, "gi"),
        MASK,
      );
    }
  }
  return out.replace(new RegExp(`(?:${MASK}[\\s-]+)+${MASK}`, "g"), MASK);
}

/** True when some form of `word` is visible in `text`. */
export function leaksInto(text: string, word: string): boolean {
  return maskLeak(text, word) !== text;
}

/**
 * Words too common in a definition to say anything about which word it defines.
 *
 * Deliberately short. This list only has to stop the *shape* of a dictionary
 * gloss — "the process of …", "a person who …" — from reading as shared
 * meaning; every real content word should count, because a genuine synonym
 * pair is exactly the case this is here to catch.
 */
const DEFINITION_SHAPE = new Set([
  "the", "and", "for", "with", "from", "that", "this", "its", "not", "but",
  "are", "was", "were", "been", "being", "have", "has", "had", "can", "may",
  "who", "whom", "whose", "which", "what", "when", "where", "while", "than",
  "then", "there", "their", "they", "them", "such", "into", "onto", "upon",
  "over", "under", "about", "between", "through", "without", "within",
  "something", "someone", "somebody", "anything", "one", "two", "used",
  "using", "make", "makes", "making", "made", "way", "ways", "very", "more",
  "most", "much", "often", "usually", "especially", "etc",
]);

/** Content words of a definition. Cached — the corpus is a fixed set of them. */
const CONTENT_WORDS = new Map<string, Set<string>>();

function contentWords(definition: string): Set<string> {
  const hit = CONTENT_WORDS.get(definition);
  if (hit) return hit;
  const set = new Set(
    definition
      .toLowerCase()
      .split(/[^a-z]+/)
      .filter((t) => t.length > 2 && !DEFINITION_SHAPE.has(t)),
  );
  CONTENT_WORDS.set(definition, set);
  return set;
}

/**
 * How much of the shorter definition the longer one also says.
 *
 * Containment rather than Jaccard: "in spite of that; notwithstanding" is four
 * words and a synonym's gloss may be fifteen, and a plain intersection-over-
 * union would score that pair as unrelated purely because one author wrote
 * more.
 */
function definitionOverlap(a: Set<string>, b: Set<string>): number {
  const [small, big] = a.size <= b.size ? [a, b] : [b, a];
  if (small.size === 0) return 0;
  let shared = 0;
  for (const t of small) if (big.has(t)) shared++;
  return shared / small.size;
}

/**
 * Share of the shorter definition above which two words are treated as the
 * same answer.
 *
 * Measured against the corpus rather than guessed: at 0.55 it flags 44 of the
 * 706,266 headword pairs — *interconnectivity* against *interconnectedness*,
 * *academic rigour* against *rigorous*, *misinformation* against
 * *disinformation* — and leaves every one of the 1,186 headwords with more
 * than enough remaining candidates to fill a four-option question. Loosening
 * it to 0.5 flags 192 pairs and starts catching words that merely share a
 * subject.
 */
const SYNONYM_OVERLAP = 0.55;

/** True when some form of `word` appears among an already-tokenised gloss. */
function namesWord(tokens: Set<string>, word: string): boolean {
  for (const raw of word.toLowerCase().split(/\s+/)) {
    const stem = stemOf(raw.replace(/[^a-z]/g, ""));
    if (stem.length < 4) continue;
    for (const t of tokens) {
      if (t.startsWith(stem) && t.length - stem.length <= MAX_SUFFIX) return true;
    }
  }
  return false;
}

/**
 * Other words in the pool, best candidate first, for use against `target`.
 *
 * Same part of speech comes first. A round that offers three nouns against a
 * verb is answerable from grammar alone — the learner reads "the process by
 * which …", sees one noun, and never thinks about the meaning. There are only
 * five adverbs in the corpus, so this is a preference and not a filter: the
 * rest of the pool follows, shuffled, and tops up whatever the part of speech
 * could not fill.
 *
 * **Anything that would also be right is dropped**, which is the same rule
 * `buildCollocationItems` applies to patterns and matters just as much here.
 * A definition is not a unique key: this corpus glosses *nevertheless* as "in
 * spite of that; notwithstanding" and *nonetheless* as "in spite of what has
 * just been said; nevertheless", so offering the pair against each other is a
 * question with two right answers and no way for the learner to know which was
 * wanted. Three filters catch it:
 *
 * 1. The same definition text, word for word.
 * 2. Either word named in the other's definition — which is how a lexicographer
 *    writes "this is a synonym of that", and what catches the pair above.
 * 3. Definitions that overlap past `SYNONYM_OVERLAP` in content words.
 *
 * None of the three is clever, and together they are still a heuristic; they
 * are worth having because the failure they prevent is the one a learner
 * cannot recover from — being marked wrong for an answer that was right.
 */
function orderedDistractors(
  target: GameWord,
  pool: ReadonlyArray<GameWord>,
  rng: Rng,
): GameWord[] {
  const name = target.word.toLowerCase();
  const targetTokens = contentWords(target.definition);
  const same: GameWord[] = [];
  const other: GameWord[] = [];
  for (const c of pool) {
    if (c.word.toLowerCase() === name) continue;
    if (c.definition === target.definition) continue;
    if (namesWord(targetTokens, c.word)) continue;
    const candidateTokens = contentWords(c.definition);
    if (namesWord(candidateTokens, target.word)) continue;
    if (definitionOverlap(targetTokens, candidateTokens) >= SYNONYM_OVERLAP) continue;
    (c.pos === target.pos ? same : other).push(c);
  }
  return [...shuffle(same, rng), ...shuffle(other, rng)];
}

/** `need` distinct headwords to offer against `target`, or null if short. */
function pickDistractors(
  target: GameWord,
  pool: ReadonlyArray<GameWord>,
  need: number,
  rng: Rng,
): string[] | null {
  const taken = new Set([target.word.toLowerCase()]);
  const out: string[] = [];
  for (const c of orderedDistractors(target, pool, rng)) {
    if (out.length >= need) break;
    const name = c.word.toLowerCase();
    if (taken.has(name)) continue;
    taken.add(name);
    out.push(c.word);
  }
  return out.length === need ? out : null;
}

/* ─────────────────────────────── speed round ───────────────────────────── */

export type QuizItem<T extends GameWord = GameWord> = {
  w: T;
  /** The definition, with any giveaway of the headword blanked out. */
  clue: string;
  /** Headwords to choose between, already shuffled. Includes the answer. */
  options: string[];
};

/**
 * "Which word means this?" — the definition, and four headwords.
 *
 * The plainest question the corpus can ask, which is the point: Speed Round
 * spends its difficulty on the clock rather than on the question, so the
 * question has to be readable at a glance. Distractors prefer the answer's own
 * part of speech (see `orderedDistractors`).
 *
 * In the order given — see `buildCollocationItems` on why this must not
 * shuffle before selecting.
 */
export function buildQuizItems<T extends GameWord>(
  words: ReadonlyArray<T>,
  pool: ReadonlyArray<GameWord>,
  count: number,
  optionCount = 4,
  rng: Rng = Math.random,
): Array<QuizItem<T>> {
  const out: Array<QuizItem<T>> = [];
  for (const w of words) {
    if (out.length >= count) break;
    const distractors = pickDistractors(w, pool, optionCount - 1, rng);
    if (!distractors) continue;
    out.push({
      w,
      clue: maskLeak(w.definition, w.word),
      options: shuffle([w.word, ...distractors], rng),
    });
  }
  return shuffle(out, rng);
}

/* ─────────────────────────────── true or false ─────────────────────────── */

export type VerdictItem<T extends GameWord = GameWord> = {
  w: T;
  /** The definition on screen — the word's own, or one borrowed from another. */
  shown: string;
  /** True when `shown` really is this word's definition. */
  isTrue: boolean;
  /** The word `shown` was borrowed from, when it was borrowed. */
  owner: string | null;
};

/**
 * A word and a definition: is that what it means?
 *
 * **Nothing is masked here, and that is the whole design.** The other games
 * blank a headword out of its own definition (`maskLeak`) so the clue does not
 * give the answer away. Doing that here would give a different answer away: a
 * borrowed definition usually has no reason to mention the word on screen, so
 * a "___" would appear on the true cards and almost never on the false ones,
 * and a learner would score full marks reading the blanks instead of the
 * English. Items whose definition names their own word are skipped instead —
 * about a quarter of the corpus, which leaves nine hundred-odd to ask about.
 *
 * **Truth alternates by position rather than being drawn.** A coin flip per
 * item gives real rounds that are eight-tenths true, and a game that rewards
 * tapping "yes" teaches tapping "yes". The round is shuffled afterwards, so
 * the sequence is unpredictable while the balance is not.
 */
export function buildVerdictItems<T extends GameWord>(
  words: ReadonlyArray<T>,
  pool: ReadonlyArray<GameWord>,
  count: number,
  rng: Rng = Math.random,
): Array<VerdictItem<T>> {
  const out: Array<VerdictItem<T>> = [];
  for (const w of words) {
    if (out.length >= count) break;
    if (leaksInto(w.definition, w.word)) continue;

    if (out.length % 2 === 0) {
      out.push({ w, shown: w.definition, isTrue: true, owner: null });
      continue;
    }

    const borrowed = orderedDistractors(w, pool, rng).find(
      (c) => !leaksInto(c.definition, c.word) && !leaksInto(c.definition, w.word),
    );
    if (!borrowed) continue;
    out.push({
      w,
      shown: borrowed.definition,
      isTrue: false,
      owner: borrowed.word,
    });
  }
  return shuffle(out, rng);
}

/* ───────────────────────────────── memory ──────────────────────────────── */

export type MemoryFace = "word" | "meaning";

export type MemoryTile<T extends GameWord = GameWord> = {
  /** Unique per tile — React key and click target. */
  id: string;
  /** The two tiles of a pair share this. */
  pairId: string;
  face: MemoryFace;
  text: string;
  w: T;
};

/**
 * Two face-down tiles per word — the headword and its meaning — shuffled into
 * one board.
 *
 * Pairs are keyed by `wordKey` rather than by position, so a board can never
 * be solved by remembering that tile 3 goes with tile 9 across a redeal.
 */
export function buildMemoryDeck<T extends GameWord>(
  words: ReadonlyArray<T>,
  rng: Rng = Math.random,
): Array<MemoryTile<T>> {
  const tiles: Array<MemoryTile<T>> = [];
  for (const w of words) {
    const pairId = wordKey(w.word);
    tiles.push({ id: `${pairId}:word`, pairId, face: "word", text: w.word, w });
    tiles.push({
      id: `${pairId}:meaning`,
      pairId,
      face: "meaning",
      text: maskLeak(w.definition, w.word),
      w,
    });
  }
  return shuffle(tiles, rng);
}
