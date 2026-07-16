import { describe, expect, it } from "vitest";
import {
  applyRating,
  dueLabel,
  intervalMsForBox,
  isDue,
  mergeWordProgress,
  stateFromBox,
  summarizeDeckProgress,
  wordKey,
} from "./srs";

const NOW = Date.UTC(2026, 6, 16, 12, 0, 0);

describe("wordKey", () => {
  it("normalizes case", () => {
    expect(wordKey("awl-1", "Mitigate")).toBe("awl-1:mitigate");
  });
});

describe("stateFromBox", () => {
  it("maps boxes to states", () => {
    expect(stateFromBox(0)).toBe("new");
    expect(stateFromBox(1)).toBe("learning");
    expect(stateFromBox(3)).toBe("learning");
    expect(stateFromBox(4)).toBe("mastered");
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
    const next = applyRating({ box: 1, dueAt: NOW, lapses: 0, state: "learning", updatedAt: NOW }, "easy", NOW);
    expect(next.box).toBe(3);
  });
});

describe("isDue / dueLabel", () => {
  it("treats missing progress as due/new", () => {
    expect(isDue(null, NOW)).toBe(true);
    expect(dueLabel(null, NOW)).toBe("New");
  });

  it("labels future due", () => {
    const e = applyRating(null, "good", NOW);
    expect(isDue(e, NOW)).toBe(false);
    expect(dueLabel(e, NOW)).toMatch(/^in /);
  });
});

describe("summarizeDeckProgress", () => {
  it("counts due and mastery", () => {
    const words = [{ word: "a" }, { word: "b" }, { word: "c" }];
    const entries = {
      [wordKey("d", "a")]: {
        box: 5,
        dueAt: NOW + 1e9,
        lapses: 0,
        state: "mastered" as const,
        updatedAt: NOW,
      },
      [wordKey("d", "b")]: {
        box: 2,
        dueAt: NOW - 1,
        lapses: 0,
        state: "learning" as const,
        updatedAt: NOW,
      },
    };
    const s = summarizeDeckProgress(words, "d", entries, NOW);
    expect(s.mastered).toBe(1);
    expect(s.learning).toBe(1);
    expect(s.newCount).toBe(1);
    expect(s.dueCount).toBe(2); // b due + c new
  });
});

describe("mergeWordProgress", () => {
  it("overlays progress on static words", () => {
    const words = [
      { word: "x", box: 0, state: "new" as const, due: "New" },
    ];
    const entries = {
      [wordKey("d", "x")]: {
        box: 4,
        dueAt: NOW - 1,
        lapses: 0,
        state: "mastered" as const,
        updatedAt: NOW,
      },
    };
    const m = mergeWordProgress(words, "d", entries, NOW);
    expect(m[0].state).toBe("mastered");
    expect(m[0].due).toBe("Due today");
  });
});
