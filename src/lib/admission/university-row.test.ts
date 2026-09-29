import { describe, expect, it } from "vitest";

import { clearsBand, entryLabel } from "./university-row";

describe("clearsBand", () => {
  it("compares against a published IELTS minimum", () => {
    expect(clearsBand({ band: 6 }, 6)).toBe(true);
    expect(clearsBand({ band: 6.5 }, 6)).toBe(false);
  });

  /** "CEFR B2" / "adequate English" names no IELTS bar, so none is held against the reader. */
  it("treats a row with no IELTS number as open to any band", () => {
    expect(clearsBand({ band: null }, 4.5)).toBe(true);
  });
});

describe("entryLabel", () => {
  it("prints the IELTS figure to one decimal", () => {
    expect(entryLabel({ band: 6 })).toBe("IELTS 6.0");
  });

  it("prints what the university asks when it names no IELTS number", () => {
    expect(entryLabel({ band: null, englishNote: "CEFR B2 required" })).toBe("CEFR B2 required");
    expect(entryLabel({ band: null })).toBe("No IELTS minimum");
  });
});
