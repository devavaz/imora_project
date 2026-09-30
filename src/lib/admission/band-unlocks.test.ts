import { describe, expect, it } from "vitest";

import { marksToBand, nextUnlock, universitiesHref, unlocksAt } from "./band-unlocks";

describe("band unlocks", () => {
  it("rounds a band down to the half band it has cleared", () => {
    expect(unlocksAt(6.25, "bachelor").band).toBe(6);
    expect(unlocksAt(6, "bachelor").universities).toBe(unlocksAt(6.4, "bachelor").universities);
  });

  it("never counts fewer universities at a higher band", () => {
    for (const level of ["bachelor", "master"] as const) {
      let last = -1;
      for (let b = 4; b <= 9; b += 0.5) {
        const n = unlocksAt(b, level).universities;
        expect(n).toBeGreaterThanOrEqual(last);
        last = n;
      }
    }
  });

  it("names the next band that adds something, with what it adds", () => {
    const next = nextUnlock(6, "bachelor");
    expect(next).not.toBeNull();
    expect(next!.band).toBeGreaterThan(6);
    expect(next!.addedUniversities).toBe(
      unlocksAt(next!.band, "bachelor").universities - unlocksAt(6, "bachelor").universities,
    );
    expect(nextUnlock(9, "bachelor")).toBeNull();
  });

  it("counts the marks to the next band on a whole paper only", () => {
    expect(marksToBand("reading", 25, 40, 6.5)).toBe(2); // 6.5 starts at 27
    expect(marksToBand("listening", 25, 40, 6.5)).toBe(1); // 6.5 starts at 26
    expect(marksToBand("reading", 30, 40, 6.5)).toBeNull();
    expect(marksToBand("reading", 10, 13, 6.5)).toBeNull();
  });

  it("links to the list at the band and level", () => {
    expect(universitiesHref(6.25, "master")).toBe("/admission/universities?band=6&level=master");
  });
});

describe("hasUnlockData", () => {
  it("is true once the corpus has researched universities", async () => {
    const { hasUnlockData } = await import("./band-unlocks");
    expect(hasUnlockData("bachelor")).toBe(true);
  });
});
