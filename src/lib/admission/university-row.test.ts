import { describe, expect, it } from "vitest";

import { clearsBand, entryLabel, toListRow, type UniRow } from "./university-row";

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

describe("toListRow", () => {
  const row: UniRow = {
    id: "x-ba",
    name: "X University",
    city: "X",
    country: "de",
    type: "public",
    level: "bachelor",
    band: 6.5,
    altProof: [],
    tuition: { usd: 1000, local: "€900 / year" },
    scholarship: null,
    livingUsd: 900,
    deadline: "2027-01-15",
    intake: "October",
    language: "English",
    acceptance: null,
    programs: [{ name: "Informatics", isced: "0613" }, { name: "Physics" }],
    website: "https://x.example",
    sources: [
      { fields: ["band"], title: "Entry", url: "https://x.example/entry", checked: "2026-01-01" },
      { fields: ["tuition", "deadline"], title: "Fees", url: "https://x.example/fees", checked: "2026-01-01" },
    ],
    updated: "2026-01-01",
  };

  it("drops the citations and keeps their count for the Sources button", () => {
    const out = toListRow(row);
    expect(out).not.toHaveProperty("sources");
    expect(out).not.toHaveProperty("updated");
    expect(out.sourceCount).toBe(2);
    expect(JSON.stringify(out)).not.toContain("https://x.example/fees");
  });

  it("keeps programme names for search and drops the majors-join code", () => {
    expect(toListRow(row).programs).toEqual([{ name: "Informatics" }, { name: "Physics" }]);
  });

  it("keeps every figure the table and dialog print", () => {
    const out = toListRow(row);
    for (const key of ["band", "tuition", "scholarship", "livingUsd", "deadline", "intake", "language", "website"] as const) {
      expect(out[key]).toEqual(row[key]);
    }
  });

  it("counts zero sources on a sample row, which is what says 'not yet verified'", () => {
    expect(toListRow({ ...row, sources: undefined }).sourceCount).toBe(0);
  });
});
