import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

import { INDEX_PATH, computeBandUnlocks } from "./uni-band-unlocks.mjs";

describe("uni-band-unlocks", () => {
  it("counts only rows with an IELTS number, at or below the band", () => {
    const rows = [
      { level: "bachelor", band: 6, country: "de", scholarship: { coveragePercent: 100 } },
      { level: "bachelor", band: 6.5, country: "kr", scholarship: null },
      { level: "bachelor", band: null, country: "at" },
      { level: "master", band: 5.5, country: "de" },
    ];
    const { levels } = computeBandUnlocks(rows);
    const at = (lvl, band) => levels[lvl].find((s) => s.band === band);
    expect(at("bachelor", 5.5)).toEqual({ band: 5.5, universities: 0, countries: 0, fullScholarships: 0 });
    expect(at("bachelor", 6)).toEqual({ band: 6, universities: 1, countries: 1, fullScholarships: 1 });
    expect(at("bachelor", 9)).toEqual({ band: 9, universities: 2, countries: 2, fullScholarships: 1 });
    expect(at("master", 6).universities).toBe(1);
  });

  it("follows the corpus: a university added to the index is counted", () => {
    const rows = JSON.parse(readFileSync(INDEX_PATH, "utf8"));
    const before = computeBandUnlocks(rows).levels.bachelor.find((s) => s.band === 6);
    const added = { level: "bachelor", band: 6, country: "zz", scholarship: { coveragePercent: 100 } };
    const after = computeBandUnlocks([...rows, added]).levels.bachelor.find((s) => s.band === 6);
    expect(after.universities).toBe(before.universities + 1);
    expect(after.countries).toBe(before.countries + 1);
    expect(after.fullScholarships).toBe(before.fullScholarships + 1);
  });
});
