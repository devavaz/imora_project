import { describe, expect, it } from "vitest";
import { CUE_CARDS, cuePrompt, pickCueFrom } from "./cues";

describe("speaking cues", () => {
  it("has a usable fallback Part 2 bank", () => {
    expect(CUE_CARDS.length).toBeGreaterThanOrEqual(15);
    for (const c of CUE_CARDS) {
      expect(c.id).toBeTruthy();
      expect(c.topic.length).toBeGreaterThan(10);
      expect(c.bullets.length).toBe(4);
    }
  });

  it("pickCueFrom excludes current id", () => {
    const a = CUE_CARDS[0]!;
    const b = pickCueFrom(CUE_CARDS, a.id, 42);
    expect(b.id).not.toBe(a.id);
  });

  it("cuePrompt joins topic and bullets", () => {
    const p = cuePrompt(CUE_CARDS[0]!);
    expect(p).toContain(CUE_CARDS[0]!.topic);
    expect(p).toContain("You should say:");
  });
});
