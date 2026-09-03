import { describe, expect, it } from "vitest";
import {
  intervalLabelForRating,
  applyPracticeRating,
  applyRating,
  buildPracticeQueue,
  buildStudyQueue,
  countAvailable,
  countPracticeable,
  dueLabel,
  intervalMsForBox,
  isDueForReview,
  isNew,
  mergeWordProgress,
  migrateProgressKeys,
  needsStudy,
  stateFromBox,
  summarizeDeckProgress,
  wordKey,
  type VocabProgressEntry,
  type VocabProgressMap,
} from "./srs";

const NOW = Date.UTC(2026, 6, 16, 12, 0, 0);

function entry(over: Partial<VocabProgressEntry> = {}): VocabProgressEntry {
  return {
    box: 2,
    dueAt: NOW,
    lapses: 0,
    state: "learning",
    updatedAt: NOW,
    ...over,
  };
}

describe("wordKey", () => {
  it("is deck-independent and normalizes case", () => {
    expect(wordKey("Mitigate")).toBe("w:mitigate");
    expect(wordKey(" mitigate ")).toBe(wordKey("MITIGATE"));
  });
});

describe("migrateProgressKeys", () => {
  it("collapses legacy deck-scoped keys onto the word", () => {
    const legacy: VocabProgressMap = {
      "health:exacerbate": entry({ box: 1, updatedAt: NOW }),
      "saved:exacerbate": entry({ box: 4, updatedAt: NOW - 1000 }),
    };
    const out = migrateProgressKeys(legacy);
    expect(Object.keys(out)).toEqual(["w:exacerbate"]);
    // Furthest-along copy wins, not the most recently touched.
    expect(out["w:exacerbate"].box).toBe(4);
  });

  it("lets a canonical entry beat a legacy copy even at a lower box", () => {
    // Lapsed after the migration: the live `w:` record is box 1, the old
    // deck-scoped key still says box 4 — the lapse must survive the read.
    const map: VocabProgressMap = {
      "health:exacerbate": entry({ box: 4, updatedAt: NOW - 5000 }),
      [wordKey("exacerbate")]: entry({ box: 1, updatedAt: NOW }),
    };
    expect(migrateProgressKeys(map)["w:exacerbate"].box).toBe(1);
    const reversed: VocabProgressMap = {
      [wordKey("exacerbate")]: entry({ box: 1, updatedAt: NOW }),
      "health:exacerbate": entry({ box: 4, updatedAt: NOW - 5000 }),
    };
    expect(migrateProgressKeys(reversed)["w:exacerbate"].box).toBe(1);
  });

  it("is idempotent on already-migrated maps", () => {
    const map: VocabProgressMap = { [wordKey("mitigate")]: entry() };
    expect(migrateProgressKeys(migrateProgressKeys(map))).toEqual(map);
  });
});

describe("stateFromBox", () => {
  it("only calls box 5 mastered", () => {
    expect(stateFromBox(0)).toBe("new");
    expect(stateFromBox(1)).toBe("learning");
    expect(stateFromBox(4)).toBe("learning");
    expect(stateFromBox(5)).toBe("mastered");
  });
});

describe("applyRating", () => {
  it("promotes on good from new", () => {
    const next = applyRating(null, "good", NOW);
    expect(next.box).toBe(1);
    expect(next.state).toBe("learning");
    expect(next.dueAt).toBe(NOW + intervalMsForBox(1));
  });

  it("resets on again", () => {
    const prev = applyRating(null, "easy", NOW);
    const next = applyRating(prev, "again", NOW + 1000);
    expect(next.box).toBe(1);
    expect(next.lapses).toBe(1);
    expect(next.dueAt).toBe(NOW + 1000);
  });

  it("easy jumps two boxes", () => {
    const next = applyRating(entry({ box: 1 }), "easy", NOW);
    expect(next.box).toBe(3);
  });

  it("cannot reach mastered in one sitting", () => {
    const a = applyRating(null, "easy", NOW);
    const b = applyRating(a, "easy", NOW);
    expect(b.box).toBe(4);
    expect(b.state).toBe("learning");
  });
});

describe("intervalLabelForRating", () => {
  it("mirrors applyRating instead of a second schedule", () => {
    // New word: Good → box 1 (1 day), Easy → box 2 (3 days), Hard → half of 1 day.
    expect(intervalLabelForRating(null, "good")).toBe("1 day");
    expect(intervalLabelForRating(null, "easy")).toBe("3 days");
    expect(intervalLabelForRating(null, "hard")).toBe("12 hours");
    expect(intervalLabelForRating(null, "again")).toBe("<1 min");
    // Box 3 (1 week): Hard halves it, Good → 2 weeks, Easy → 1 month.
    expect(intervalLabelForRating({ box: 3 }, "hard")).toBe("3.5 days");
    expect(intervalLabelForRating({ box: 3 }, "good")).toBe("2 weeks");
    expect(intervalLabelForRating({ box: 3 }, "easy")).toBe("1 month");
  });
});

describe("new vs due", () => {
  it("does not count an unseen word as due for review", () => {
    expect(isNew(null)).toBe(true);
    expect(isDueForReview(null, NOW)).toBe(false);
    expect(needsStudy(null, NOW)).toBe(true);
    expect(dueLabel(null, NOW)).toBe("New");
  });

  it("counts a scheduled word as due once its time passes", () => {
    const e = applyRating(null, "good", NOW);
    expect(isDueForReview(e, NOW)).toBe(false);
    expect(isDueForReview(e, e.dueAt)).toBe(true);
    expect(dueLabel(e, NOW)).toMatch(/^in /);
  });
});

describe("summarizeDeckProgress", () => {
  it("separates new words from scheduled reviews", () => {
    const words = [{ word: "a" }, { word: "b" }, { word: "c" }];
    const entries: VocabProgressMap = {
      [wordKey("a")]: entry({ box: 5, dueAt: NOW + 1e9, state: "mastered" }),
      [wordKey("b")]: entry({ box: 2, dueAt: NOW - 1 }),
    };
    const s = summarizeDeckProgress(words, entries, NOW);
    expect(s.mastered).toBe(1);
    expect(s.learning).toBe(1);
    expect(s.newCount).toBe(1);
    expect(s.started).toBe(2);
    expect(s.dueCount).toBe(1); // b only — c has never been seen
  });
});

describe("mergeWordProgress", () => {
  it("overlays progress on static words", () => {
    const words = [{ word: "x", box: 0, state: "new" as const, due: "New" }];
    const entries: VocabProgressMap = {
      [wordKey("x")]: entry({ box: 4, dueAt: NOW - 1 }),
    };
    const m = mergeWordProgress(words, entries, NOW);
    expect(m[0].state).toBe("learning");
    expect(m[0].due).toBe("Due today");
  });
});

describe("buildStudyQueue", () => {
  const pool = [
    { deckId: "health", w: { word: "alleviate" } },
    { deckId: "health", w: { word: "chronic" } },
    { deckId: "saved", w: { word: "Alleviate" } }, // same word, other deck
    { deckId: "saved", w: { word: "nuanced" } },
  ];

  it("puts overdue reviews first, then new words, and caps both", () => {
    const entries: VocabProgressMap = {
      [wordKey("chronic")]: entry({ box: 2, dueAt: NOW - 5000 }),
      [wordKey("nuanced")]: entry({ box: 1, dueAt: NOW - 90_000 }),
    };
    const q = buildStudyQueue(pool, entries, { newLimit: 1, reviewLimit: 10 }, NOW);
    expect(q.map((c) => c.w.word)).toEqual(["nuanced", "chronic", "alleviate"]);
    expect(q.map((c) => c.kind)).toEqual(["review", "review", "new"]);
  });

  it("asks a duplicated headword once", () => {
    const q = buildStudyQueue(pool, {}, { newLimit: 10, reviewLimit: 10 }, NOW);
    expect(q).toHaveLength(3);
  });

  it("respects an exhausted daily allowance", () => {
    const q = buildStudyQueue(pool, {}, { newLimit: 0, reviewLimit: 0 }, NOW);
    expect(q).toEqual([]);
  });

  it("leaves words scheduled for the future alone", () => {
    const entries: VocabProgressMap = {
      [wordKey("chronic")]: entry({ box: 3, dueAt: NOW + 1e9 }),
    };
    const q = buildStudyQueue(pool, entries, { newLimit: 10, reviewLimit: 10 }, NOW);
    expect(q.map((c) => c.w.word)).not.toContain("chronic");
  });
});

describe("countAvailable", () => {
  it("counts each headword once across decks", () => {
    const pool = [
      { deckId: "health", w: { word: "alleviate" } },
      { deckId: "saved", w: { word: "alleviate" } },
      { deckId: "saved", w: { word: "nuanced" } },
    ];
    const entries: VocabProgressMap = {
      [wordKey("nuanced")]: entry({ box: 2, dueAt: NOW - 1 }),
    };
    expect(countAvailable(pool, entries, NOW)).toEqual({
      newCount: 1,
      dueCount: 1,
    });
  });
});

describe("buildPracticeQueue", () => {
  const pool = [
    { deckId: "health", w: { word: "alleviate" } },
    { deckId: "health", w: { word: "chronic" } },
    { deckId: "saved", w: { word: "Alleviate" } }, // same word, other deck
    { deckId: "saved", w: { word: "nuanced" } },
    { deckId: "saved", w: { word: "candid" } },
  ];
  // alleviate: shaky (a lapse, low box). chronic: solid. nuanced: due — the
  // scheduler's card, not practice's. candid: never met.
  const entries: VocabProgressMap = {
    [wordKey("alleviate")]: entry({ box: 1, lapses: 2, dueAt: NOW + 1e9 }),
    [wordKey("chronic")]: entry({ box: 4, lapses: 0, dueAt: NOW + 1e9 }),
    [wordKey("nuanced")]: entry({ box: 2, dueAt: NOW - 1000 }),
  };

  it("draws met words only, weakest first", () => {
    const q = buildPracticeQueue(pool, entries, {}, NOW);
    expect(q.map((c) => c.w.word)).toEqual(["alleviate", "chronic"]);
  });

  it("never takes a card the scheduled session would deal", () => {
    const words = buildPracticeQueue(pool, entries, {}, NOW).map((c) => c.w.word);
    expect(words).not.toContain("nuanced"); // due
    expect(words).not.toContain("candid"); // new
  });

  it("rotates onto the next slice each round", () => {
    const first = buildPracticeQueue(pool, entries, { size: 1 }, NOW);
    const second = buildPracticeQueue(pool, entries, { size: 1, offset: 1 }, NOW);
    expect(first[0].w.word).toBe("alleviate");
    expect(second[0].w.word).toBe("chronic");
    // and wraps rather than running dry
    expect(
      buildPracticeQueue(pool, entries, { size: 1, offset: 2 }, NOW)[0].w.word,
    ).toBe("alleviate");
  });

  it("asks a duplicated headword once and deals nothing to a beginner", () => {
    expect(buildPracticeQueue(pool, entries, { size: 10 }, NOW)).toHaveLength(2);
    expect(buildPracticeQueue(pool, {}, {}, NOW)).toEqual([]);
  });

  it("counts what it would deal", () => {
    expect(countPracticeable(pool, entries, NOW)).toBe(2);
    expect(countPracticeable(pool, {}, NOW)).toBe(0);
  });
});

describe("applyPracticeRating", () => {
  const prev = entry({ box: 4, lapses: 1, dueAt: NOW + 1e9 });

  it("leaves the schedule alone on a success", () => {
    for (const r of ["hard", "good", "easy"] as const) {
      expect(applyPracticeRating(prev, r, NOW)).toBe(prev);
    }
  });

  it("still counts a failure", () => {
    const next = applyPracticeRating(prev, "again", NOW);
    expect(next.box).toBe(1);
    expect(next.dueAt).toBe(NOW);
    expect(next.lapses).toBe(2);
    expect(next.state).toBe("learning");
  });
});
