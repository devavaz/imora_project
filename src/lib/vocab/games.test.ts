import { describe, expect, it } from "vitest";
import {
  buildCollocationItems,
  buildMatchBoards,
  buildMemoryDeck,
  buildQuizItems,
  buildVerdictItems,
  leaksInto,
  makeGap,
  maskLeak,
  pickGameWords,
  shuffle,
  type GameWord,
} from "./games";
import { wordKey, type VocabProgressMap } from "./srs";

const NOW = Date.UTC(2026, 6, 16, 12, 0, 0);

/** Deterministic rng: always picks the first candidate in Fisher–Yates. */
const zero = () => 0;

function w(over: Partial<GameWord> & { word: string }): GameWord {
  return {
    pos: "verb",
    definition: `definition of ${over.word}`,
    example: `A sentence using ${over.word} in context.`,
    collocations: [],
    ...over,
  };
}

describe("shuffle", () => {
  it("keeps every item and leaves the input alone", () => {
    const src = [1, 2, 3, 4, 5];
    const out = shuffle(src, () => 0.42);
    expect(out.slice().sort()).toEqual(src);
    expect(src).toEqual([1, 2, 3, 4, 5]);
  });
});

describe("makeGap", () => {
  it("cuts the word out of its own sentence", () => {
    const g = makeGap(
      "mitigate",
      "Governments can mitigate the effects of climate change.",
    );
    expect(g).toEqual({
      before: "Governments can ",
      answer: "mitigate",
      after: " the effects of climate change.",
    });
  });

  it("finds the inflected form the sentence actually used", () => {
    expect(makeGap("mitigate", "Planting trees is mitigating the damage.")?.answer).toBe(
      "mitigating",
    );
    expect(makeGap("advocate", "She advocated reform for years.")?.answer).toBe(
      "advocated",
    );
  });

  it("does not blank a longer unrelated word", () => {
    expect(makeGap("art", "Artificial light disturbs nesting birds.")).toBeNull();
  });

  it("returns null when the sentence never uses the word", () => {
    expect(makeGap("ubiquitous", "Nothing here matches at all.")).toBeNull();
  });
});

describe("buildCollocationItems", () => {
  const pool = [
    w({ word: "mitigate", collocations: ["mitigate the impact", "help to mitigate"] }),
    w({ word: "substantial", collocations: ["substantial evidence", "substantial risk"] }),
    w({ word: "ubiquitous", collocations: ["ubiquitous presence"] }),
    w({ word: "feasible", collocations: ["technically feasible"] }),
    w({ word: "prevalent", collocations: ["prevalent among"] }),
  ];

  it("blanks the headword out of its own collocation", () => {
    const [item] = buildCollocationItems([pool[2]], pool, 1, 4, zero);
    expect(item.before + "___" + item.after).toBe("___ presence");
    expect(item.answer).toBe("ubiquitous");
    expect(item.options).toContain("ubiquitous");
    expect(item.options).toHaveLength(4);
  });

  it("never offers a distractor that also fits the pattern", () => {
    // "mitigate risk" and "substantial risk" would both answer "___ risk".
    const shared = [
      w({ word: "mitigate", collocations: ["mitigate risk"] }),
      w({ word: "substantial", collocations: ["substantial risk"] }),
      w({ word: "ubiquitous", collocations: ["ubiquitous presence"] }),
      w({ word: "feasible", collocations: ["technically feasible"] }),
    ];
    const [item] = buildCollocationItems([shared[0]], shared, 1, 3, zero);
    expect(item.options).not.toContain("substantial");
    expect(item.options).toContain("mitigate");
  });

  it("skips a word with no usable collocation rather than inventing one", () => {
    const bare = [
      w({ word: "opaque", collocations: [] }),
      // The whole collocation is the headword — blanking it leaves no question.
      w({ word: "candid", collocations: ["candid"] }),
    ];
    expect(buildCollocationItems(bare, pool, 5, 4, zero)).toEqual([]);
  });

  it("refuses a pattern with no lexical clue left in it", () => {
    // "and ___" and "___ that" are answered by half the corpus; a degree
    // adverb on its own is no better.
    const clueless = [
      w({ word: "consequently", collocations: ["and consequently"] }),
      w({ word: "assert", collocations: ["assert that"] }),
      w({ word: "ubiquitous", collocations: ["increasingly ubiquitous"] }),
    ];
    expect(buildCollocationItems(clueless, pool, 5, 3, zero)).toEqual([]);
  });

  it("keeps a pattern that still names something", () => {
    const clued = [w({ word: "mitigate", collocations: ["mitigate the impact"] })];
    const [item] = buildCollocationItems(clued, pool, 1, 3, zero);
    expect(item.before + "___" + item.after).toBe("___ the impact");
  });

  it("skips a word when the pool cannot supply enough distractors", () => {
    const tiny = [w({ word: "ubiquitous", collocations: ["ubiquitous presence"] })];
    expect(buildCollocationItems(tiny, tiny, 1, 4, zero)).toEqual([]);
  });
});

describe("pickGameWords", () => {
  const pool = [
    { word: "alleviate" },
    { word: "Alleviate" }, // same headword, another deck
    { word: "chronic" },
    { word: "nuanced" },
  ];
  const met = (word: string): VocabProgressMap => ({
    [wordKey(word)]: {
      box: 2,
      dueAt: NOW,
      lapses: 0,
      state: "learning",
      updatedAt: NOW,
    },
  });

  it("prefers words the learner has met, then tops up", () => {
    const entries = met("chronic");
    expect(
      pickGameWords(pool, entries, 1, { rng: zero }).map((x) => x.word),
    ).toEqual(["chronic"]);
    expect(pickGameWords(pool, entries, 3, { rng: zero })).toHaveLength(3);
  });

  it("still deals on day one, and asks a duplicated headword once", () => {
    expect(pickGameWords(pool, {}, 10, { rng: zero })).toHaveLength(3);
  });

  it("deals what it has not asked lately before anything it has", () => {
    const seen = [wordKey("chronic"), wordKey("alleviate")];
    expect(
      pickGameWords(pool, {}, 1, { seen, rng: zero }).map((x) => x.word),
    ).toEqual(["nuanced"]);
  });

  it("puts freshness above metness, so a small met set cannot repeat forever", () => {
    // "chronic" is the only word met, but it was just asked. A met-first rule
    // would deal it again; rotation deals the two words it has not asked.
    const seen = [wordKey("chronic")];
    const round = pickGameWords(pool, met("chronic"), 2, { seen, rng: zero });
    expect(round.map((x) => x.word).sort()).toEqual(["alleviate", "nuanced"]);
  });

  it("falls back to oldest-asked-first once everything has been asked", () => {
    // Most recent first, so "nuanced" is the one asked longest ago.
    const seen = [wordKey("alleviate"), wordKey("chronic"), wordKey("nuanced")];
    expect(
      pickGameWords(pool, {}, 2, { seen, rng: zero }).map((x) => x.word).sort(),
    ).toEqual(["chronic", "nuanced"]);
  });

  it("rotates through the whole pool before repeating", () => {
    const big = Array.from({ length: 12 }, (_, i) => ({ word: `w${i}` }));
    let seen: string[] = [];
    const dealt: string[] = [];
    for (let round = 0; round < 3; round++) {
      const picked = pickGameWords(big, {}, 4, { seen });
      dealt.push(...picked.map((p) => p.word));
      seen = [...picked.map((p) => wordKey(p.word)), ...seen];
    }
    expect(new Set(dealt).size).toBe(12);
  });
});

describe("buildMatchBoards", () => {
  it("splits into full boards and drops the short tail", () => {
    const words = Array.from({ length: 11 }, (_, i) => ({ word: `w${i}` }));
    const boards = buildMatchBoards(words, 5, zero);
    expect(boards).toHaveLength(2);
    expect(boards.every((b) => b.length === 5)).toBe(true);
  });

  it("returns nothing when there are not enough words for one board", () => {
    expect(buildMatchBoards([{ word: "a" }, { word: "b" }], 5, zero)).toEqual([]);
  });
});

/* ──────────────── speed round, true or false, memory ───────────────────── */

/**
 * A word whose definition neither names it nor resembles any other word's.
 *
 * The default `w()` helper glosses "alpha" as "definition of alpha", which
 * True or False skips outright (it will not ask about a word its own gloss
 * gives away), and glosses everything with the same two words, which
 * `orderedDistractors` now reads as a corpus of synonyms. Both games need a
 * pool that does neither, so each word gets its own invented content words.
 */
function clean(word: string, seed: string): GameWord {
  return w({ word, definition: `${seed}wise, in a ${seed}ish manner` });
}

describe("maskLeak", () => {
  it("blanks the word out of its own definition", () => {
    expect(maskLeak("a mitigate of things", "mitigate")).toBe("a ___ of things");
  });

  it("blanks the inflected forms too, like the gap builder", () => {
    expect(maskLeak("the act of mitigating harm", "mitigate")).toBe(
      "the act of ___ harm",
    );
  });

  it("collapses a multi-word headword into one blank, not two", () => {
    // "___ ___" would leak the length of the phrase being asked for.
    expect(maskLeak("urban sprawl into fields", "urban sprawl")).toBe(
      "___ into fields",
    );
  });

  it("takes each part of a phrase separately when they are apart", () => {
    expect(
      maskLeak("the storage of carbon by sequestration", "carbon sequestration"),
    ).toBe("the storage of ___ by ___");
  });

  it("leaves short tokens alone rather than mangling the definition", () => {
    // "gas" is three letters: a stem that short plus the suffix budget starts
    // matching unrelated words.
    expect(maskLeak("a gas that traps heat", "greenhouse gas")).toBe(
      "a gas that traps heat",
    );
  });

  it("leaves a definition that never names the word untouched", () => {
    const text = "present, appearing, or found everywhere.";
    expect(maskLeak(text, "ubiquitous")).toBe(text);
    expect(leaksInto(text, "ubiquitous")).toBe(false);
  });

  it("reports a leak when there is one", () => {
    expect(leaksInto("the state of being ubiquitous", "ubiquitous")).toBe(true);
  });
});

describe("buildQuizItems", () => {
  const pool = ["alpha", "bravo", "charlie", "delta", "echo", "foxtrot"].map((n) =>
    w({ word: n }),
  );

  it("offers the answer among exactly `optionCount` choices", () => {
    const items = buildQuizItems(pool, pool, 3, 4);
    expect(items).toHaveLength(3);
    for (const item of items) {
      expect(item.options).toHaveLength(4);
      expect(item.options).toContain(item.w.word);
      expect(new Set(item.options).size).toBe(4);
    }
  });

  it("masks the headword out of the clue", () => {
    const items = buildQuizItems([w({ word: "alpha" })], pool, 1, 4);
    expect(items[0].clue).toBe("definition of ___");
  });

  it("prefers distractors of the same part of speech", () => {
    const target = w({ word: "target", pos: "noun" });
    // Names long enough to survive tokenising: a two-character word is not a
    // content word, so every gloss would reduce to "definition" and read as a
    // corpus of synonyms.
    const nouns = ["nickel", "nutmeg", "nozzle"].map((n) =>
      w({ word: n, pos: "noun" }),
    );
    const verbs = ["vellum", "violin", "vulcan"].map((n) =>
      w({ word: n, pos: "verb" }),
    );
    const items = buildQuizItems([target], [target, ...verbs, ...nouns], 1, 4);
    expect(items[0].options.filter((o) => o !== "target").sort()).toEqual([
      "nickel",
      "nozzle",
      "nutmeg",
    ]);
  });

  it("never offers a word that shares the answer's definition", () => {
    const target = w({ word: "target", definition: "an inclination to wander" });
    const twin = w({ word: "twin", definition: "an inclination to wander" });
    const others = ["alpha", "bravo", "charlie"].map((n) => w({ word: n }));
    const items = buildQuizItems([target], [target, twin, ...others], 1, 4);
    expect(items[0].options).not.toContain("twin");
  });

  it("never offers a word the answer's own definition names", () => {
    // How a lexicographer writes "synonym of": the corpus glosses
    // "nonetheless" as "… ; nevertheless".
    const target = w({
      word: "nevertheless",
      definition: "in spite of that; notwithstanding",
    });
    const twin = w({
      word: "nonetheless",
      definition: "in spite of what has just been said; nevertheless",
    });
    const others = ["alpha", "bravo", "charlie"].map((n) => w({ word: n }));
    const items = buildQuizItems([target], [target, twin, ...others], 1, 4);
    expect(items[0].options).not.toContain("nonetheless");
  });

  it("never offers a word whose definition says nearly the same thing", () => {
    const target = w({
      word: "interconnectivity",
      definition: "the state of having parts linked to one another",
    });
    const twin = w({
      word: "meshedness",
      definition: "the state of having parts linked to one another closely",
    });
    const others = ["alpha", "bravo", "charlie"].map((n) => w({ word: n }));
    const items = buildQuizItems([target], [target, twin, ...others], 1, 4);
    expect(items[0].options).not.toContain("meshedness");
  });

  it("skips a word the pool cannot fill four options for", () => {
    const lonely = [w({ word: "lonely" }), w({ word: "friend" })];
    expect(buildQuizItems(lonely, lonely, 2, 4)).toEqual([]);
  });
});

describe("buildVerdictItems", () => {
  const pool = [
    ["alpha", "kroon"],
    ["bravo", "plimf"],
    ["charlie", "vandu"],
    ["delta", "sperg"],
    ["echo", "murth"],
    ["foxtrot", "brend"],
    ["golf", "quilt"],
    ["hotel", "zathe"],
  ].map(([n, seed]) => clean(n, seed));

  it("makes exactly half the round a lie", () => {
    const items = buildVerdictItems(pool, pool, 6);
    expect(items).toHaveLength(6);
    expect(items.filter((i) => i.isTrue)).toHaveLength(3);
    expect(items.filter((i) => !i.isTrue)).toHaveLength(3);
  });

  it("shows the word's own definition when the card is true", () => {
    for (const item of buildVerdictItems(pool, pool, 6).filter((i) => i.isTrue)) {
      expect(item.shown).toBe(item.w.definition);
      expect(item.owner).toBeNull();
    }
  });

  it("borrows a real definition from a different word when the card is false", () => {
    const byWord = new Map(pool.map((p) => [p.word, p]));
    for (const item of buildVerdictItems(pool, pool, 6).filter((i) => !i.isTrue)) {
      expect(item.owner).not.toBeNull();
      expect(item.owner).not.toBe(item.w.word);
      expect(item.shown).toBe(byWord.get(item.owner!)!.definition);
    }
  });

  it("skips a word whose definition names it, rather than masking it", () => {
    // A "___" would only ever appear on true cards, which is a free answer —
    // see the builder's header.
    const leaky = w({ word: "zulu" }); // glossed "definition of zulu"
    const items = buildVerdictItems([leaky, ...pool], [leaky, ...pool], 4);
    expect(items.map((i) => i.w.word)).not.toContain("zulu");
    for (const item of items) expect(item.shown).not.toContain("___");
  });
});

describe("buildMemoryDeck", () => {
  const words = ["alpha", "bravo", "charlie"].map((n) => w({ word: n }));

  it("lays two tiles per word and keeps their ids unique", () => {
    const deck = buildMemoryDeck(words);
    expect(deck).toHaveLength(6);
    expect(new Set(deck.map((t) => t.id)).size).toBe(6);
  });

  it("pairs a word tile with its meaning tile", () => {
    const deck = buildMemoryDeck(words);
    for (const word of words) {
      const pair = deck.filter((t) => t.pairId === wordKey(word.word));
      expect(pair).toHaveLength(2);
      expect(pair.map((t) => t.face).sort()).toEqual(["meaning", "word"]);
      expect(pair.find((t) => t.face === "word")!.text).toBe(word.word);
    }
  });

  it("masks the headword off the meaning tile", () => {
    const deck = buildMemoryDeck([w({ word: "alpha" })]);
    expect(deck.find((t) => t.face === "meaning")!.text).toBe("definition of ___");
  });
});
