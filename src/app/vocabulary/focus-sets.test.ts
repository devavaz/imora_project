/**
 * The picker's rows: what each focus counts, who may open it, and how far
 * through it the learner is.
 */
import { beforeAll, describe, expect, it } from "vitest";

import { getVocabCorpus } from "@/lib/content/vocabulary";
import { canAccess } from "@/lib/pro/access";
import { isWeak } from "@/lib/vocab/focus";
import { MY_WORDS_DECK_ID } from "@/lib/vocab/saved";
import { stateFromBox, wordKey, type VocabProgressMap } from "@/lib/vocab/srs";
import { deckHeadwords, type VocabCorpus } from "@/lib/vocab/wire";
import { DECKS, FREE_VOCAB_DECK_ID, type Word } from "./data";
import {
  buildFocusSets as buildSets,
  focusSet,
  focusTitle,
  focusUsable,
} from "./focus-sets";

const NO_SAVED: Word[] = [];

// The real corpora, as the server would build them for each account — the
// picker is tested against what it will actually be handed.
let PRO: VocabCorpus;
let FREE: VocabCorpus;
beforeAll(async () => {
  PRO = await getVocabCorpus(true);
  FREE = await getVocabCorpus(false);
});

/** `buildFocusSets` with the corpus the `isPro` flag implies. */
function buildFocusSets(args: {
  entries: VocabProgressMap;
  saved: ReadonlyArray<Word>;
  isPro: boolean;
}) {
  return buildSets({ ...args, corpus: args.isPro ? PRO : FREE });
}

/** Headwords of a deck, from the Pro corpus (every deck is listed either way). */
const headwords = (deckId: string) => deckHeadwords(PRO, deckId);

/** `summarizeDeckProgress` reads `state`, not the box, so a fixture that
 *  hardcodes one would be testing the wrong thing. */
const at = (box: number, lapses = 0) => ({
  box,
  dueAt: 0,
  lapses,
  state: stateFromBox(box),
  updatedAt: 0,
});

/** Progress on the first `n` headwords of a deck. */
function progressFor(deckId: string, n: number, box = 1): VocabProgressMap {
  const out: VocabProgressMap = {};
  for (const w of headwords(deckId).slice(0, n)) {
    out[wordKey(w)] = at(box);
  }
  return out;
}

describe("counts", () => {
  it("gives every deck its own headword count", () => {
    const sets = buildFocusSets({ entries: {}, saved: NO_SAVED, isPro: true });
    for (const d of DECKS) {
      if (d.id === MY_WORDS_DECK_ID) continue;
      const row = sets.find((s) => s.id === d.id)!;
      expect(row.count).toBe(headwords(d.id).length);
      expect(row.count).toBeGreaterThan(0);
    }
  });

  it("counts the corpus once, not once per deck it appears in", () => {
    const sets = buildFocusSets({ entries: {}, saved: NO_SAVED, isPro: true });
    const all = sets.find((s) => s.id === "all")!;
    const summed = DECKS.filter((d) => d.id !== MY_WORDS_DECK_ID).reduce(
      (n, d) => n + headwords(d.id).length,
      0,
    );
    // Some headwords sit in two decks; a summed total overstates by that many.
    expect(all.count).toBeLessThan(summed);
    expect(all.count).toBeGreaterThan(1000);
  });

  it("counts only what a free account can open", () => {
    const free = buildFocusSets({ entries: {}, saved: NO_SAVED, isPro: false });
    const pro = buildFocusSets({ entries: {}, saved: NO_SAVED, isPro: true });
    const size = (sets: typeof free) => sets.find((s) => s.id === "all")!.count;
    expect(size(free)).toBeLessThan(size(pro));
    expect(size(free)).toBe(headwords(FREE_VOCAB_DECK_ID).length);
  });

  it("counts the computed sets out of the accessible corpus", () => {
    const entries = progressFor("environment", 6, 1);
    const pro = buildFocusSets({ entries, saved: NO_SAVED, isPro: true });
    expect(pro.find((s) => s.id === "weak")!.count).toBe(6);
    expect(pro.find((s) => s.id === "flight")!.count).toBe(6);
    // A free account cannot open Environment, so none of it is in play — and
    // a picker offering "6 weak words" it could not deal would be lying.
    const free = buildFocusSets({ entries, saved: NO_SAVED, isPro: false });
    expect(free.find((s) => s.id === "weak")!.count).toBe(0);
  });

  it("agrees with the predicate it is built from", () => {
    const entries = progressFor("health", 9, 2);
    const sets = buildFocusSets({ entries, saved: NO_SAVED, isPro: true });
    const weak = Object.values(entries).filter(isWeak).length;
    expect(sets.find((s) => s.id === "weak")!.count).toBe(weak);
  });
});

describe("the Pro gate", () => {
  it("lists locked decks rather than hiding them", () => {
    const sets = buildFocusSets({ entries: {}, saved: NO_SAVED, isPro: false });
    const env = sets.find((s) => s.id === "environment")!;
    expect(env.locked).toBe(true);
    // With its real count: a learner who cannot see what Pro buys has no
    // reason to buy it.
    expect(env.count).toBe(headwords("environment").length);
  });

  it("leaves the free deck, saved words and the computed sets open", () => {
    const sets = buildFocusSets({ entries: {}, saved: NO_SAVED, isPro: false });
    for (const id of [FREE_VOCAB_DECK_ID, MY_WORDS_DECK_ID, "all", "weak", "flight"]) {
      expect(sets.find((s) => s.id === id)!.locked).toBe(false);
    }
  });

  it("matches the app's own access rule", () => {
    const sets = buildFocusSets({ entries: {}, saved: NO_SAVED, isPro: false });
    for (const d of DECKS) {
      const free = d.id === FREE_VOCAB_DECK_ID || d.id === MY_WORDS_DECK_ID;
      expect(sets.find((s) => s.id === d.id)!.locked).toBe(!canAccess(false, free));
    }
  });

  it("calls a lapsed learner's stored deck unusable", () => {
    // They keep the id; every game would otherwise deal an empty round with
    // nothing on screen saying why.
    const sets = buildFocusSets({ entries: {}, saved: NO_SAVED, isPro: false });
    expect(focusUsable(sets, "environment")).toBe(false);
    expect(focusUsable(sets, "all")).toBe(true);
    expect(focusUsable(sets, "weak")).toBe(true);
    expect(focusUsable(sets, FREE_VOCAB_DECK_ID)).toBe(true);
  });
});

describe("progress", () => {
  it("refuses to guess for the computed sets", () => {
    // Both exclude mastered words by definition, so a bar would be pinned at
    // zero however well the learner is doing.
    const sets = buildFocusSets({ entries: {}, saved: NO_SAVED, isPro: true });
    expect(sets.find((s) => s.id === "weak")!.mastery).toBeNull();
    expect(sets.find((s) => s.id === "flight")!.mastery).toBeNull();
  });

  it("starts an untouched deck at zero and moves it with study", () => {
    const empty = buildFocusSets({ entries: {}, saved: NO_SAVED, isPro: true });
    expect(empty.find((s) => s.id === "environment")!.mastery!.percent).toBe(0);

    const some = buildFocusSets({
      entries: progressFor("environment", 14, 1),
      saved: NO_SAVED,
      isPro: true,
    });
    const m = some.find((s) => s.id === "environment")!.mastery!;
    expect(m.learning).toBe(14);
    expect(m.started).toBe(14);
    // Half credit for learning: a bar that only moves at box five reads as
    // broken for the first three weeks.
    expect(m.percent).toBe(Math.round(((14 * 0.5) / m.total) * 100));
  });

  it("rises when words are mastered", () => {
    const half = buildFocusSets({
      entries: progressFor("health", 12, 1),
      saved: NO_SAVED,
      isPro: true,
    }).find((s) => s.id === "health")!.mastery!;
    const full = buildFocusSets({
      entries: progressFor("health", 12, 5),
      saved: NO_SAVED,
      isPro: true,
    }).find((s) => s.id === "health")!.mastery!;
    expect(full.mastered).toBe(12);
    expect(full.percent).toBeGreaterThan(half.percent);
  });
});

describe("naming a focus", () => {
  it("names every set the picker can hold", () => {
    const sets = buildFocusSets({ entries: {}, saved: NO_SAVED, isPro: true });
    for (const s of sets) expect(focusTitle(s.id)).toBe(s.title);
  });

  it("falls back to the corpus for an id that no longer resolves", () => {
    // A stored id can outlive the deck it named; a bar with no title is worse
    // than one naming what it will actually deal.
    const sets = buildFocusSets({ entries: {}, saved: NO_SAVED, isPro: true });
    expect(focusTitle("deck-that-was-removed")).toBe("All words");
    expect(focusSet(sets, "deck-that-was-removed").id).toBe("all");
  });
});
