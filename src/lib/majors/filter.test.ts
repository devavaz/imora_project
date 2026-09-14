import { describe, expect, it } from "vitest";

import { MAJORS } from "@/data/majors/majors";
import { CLUSTERS, clusterOf, say, type Major } from "@/data/majors/layout";
import {
  EMPTY_FILTER,
  activeCount,
  clearFacets,
  facetCount,
  facetsActive,
  fold,
  isActive,
  matches,
  toggleSubject,
  type MajorFilter,
} from "./filter";

const SUBJECT_ORDER = ["math", "physics", "chemistry", "biology", "english"] as const;

function row(major: Major) {
  const c = clusterOf(major.cluster);
  return { major, clusterName: fold(`${say(c.name, "uz")} ${say(c.name, "en")}`) };
}

function find(id: string): Major {
  const m = MAJORS.find((x) => x.id === id);
  if (!m) throw new Error(`no such major: ${id}`);
  return m;
}

function run(f: Partial<MajorFilter>): string[] {
  const filter = { ...EMPTY_FILTER, ...f };
  return MAJORS.filter((m) => matches(row(m), filter)).map((m) => m.id);
}

describe("fold", () => {
  /* Uzbek Latin is the whole reason this exists: the corpus is authored with
   * the correct modifier letter and nobody types it. */
  it("folds every apostrophe a reader might type onto the authored one", () => {
    const authored = fold("Oʻrmonchilik");
    for (const typed of ["O'rmonchilik", "O‘rmonchilik", "O`rmonchilik", "Ormonchilik"]) {
      expect(fold(typed), typed).toBe(authored);
    }
  });

  it("is case-insensitive and trims", () => {
    expect(fold("  PSIXOLOGIYA ")).toBe("psixologiya");
  });
});

describe("matches", () => {
  it("passes everything when nothing is set", () => {
    expect(run({})).toHaveLength(MAJORS.length);
  });

  it("finds a major by its Uzbek name typed with a plain apostrophe", () => {
    expect(run({ q: "o'rmonchilik" })).toEqual(["forestry"]);
  });

  it("finds a major by its English name while the page is Uzbek", () => {
    // A reader may know the English word for the thing they want; answering
    // "nothing found" to a word that is on screen is the search being wrong.
    expect(run({ q: "nursing" })).toContain("nursing");
  });

  it("matches words in any order rather than as a phrase", () => {
    expect(run({ q: "diagnostika tibbiy" })).toContain("medical-diagnostics");
  });

  it("reaches a whole section by its name", () => {
    // A superset, not an equality: "axborot" is also in *Kutubxona va axborot
    // ishi*'s own name, and a search that reached the section but not that
    // major would be the one behaving oddly.
    const ict = MAJORS.filter((m) => m.cluster === "ict").map((m) => m.id);
    expect(run({ q: "axborot" })).toEqual(expect.arrayContaining(ict));
  });

  it("treats several subjects as *either*, not both", () => {
    // A reader ticking two is describing themselves, not writing a query;
    // intersecting would hand them a shorter list for knowing more.
    const maths = new Set(run({ subjects: ["math"] }));
    const both = run({ subjects: ["math", "art"] });
    expect(both.length).toBeGreaterThan(maths.size);
    for (const id of maths) expect(both).toContain(id);
  });

  it("bounds years inclusively", () => {
    const ids = run({ maxYears: 3 });
    expect(ids).toContain("nursing"); // exactly 3
    expect(ids).not.toContain("medicine"); // 7
  });

  it("intersects across the three, so conditions narrow", () => {
    const ids = run({ subjects: ["biology"], maxYears: 3 });
    for (const id of ids) {
      const m = find(id);
      expect(m.years).toBeLessThanOrEqual(3);
      expect(m.subjects).toContain("biology");
    }
  });

  it("returns nothing rather than something wrong when the query is absurd", () => {
    expect(run({ q: "qwertyuiop" })).toEqual([]);
  });

  it("leaves every cluster reachable by search — an unreachable section is a dead card", () => {
    for (const c of CLUSTERS) {
      const ids = run({ q: say(c.name, "uz").split(" ")[0] });
      expect(ids.length, c.slug).toBeGreaterThan(0);
    }
  });
});

describe("filter state", () => {
  it("is inactive only when all three are off", () => {
    expect(isActive(EMPTY_FILTER)).toBe(false);
    expect(isActive({ ...EMPTY_FILTER, q: "   " })).toBe(false);
    expect(isActive({ ...EMPTY_FILTER, q: "a" })).toBe(true);
    expect(isActive({ ...EMPTY_FILTER, maxYears: 4 })).toBe(true);
    expect(isActive({ ...EMPTY_FILTER, subjects: ["math"] })).toBe(true);
  });

  it("counts each of the three once", () => {
    expect(activeCount({ q: "x", subjects: ["math", "art"], maxYears: 2 })).toBe(3);
    expect(activeCount(EMPTY_FILTER)).toBe(0);
  });

  it("leaves search out of the button badge and out of the panel's clear", () => {
    // The badge stands for the two conditions the reader cannot see; search is
    // on screen with its own text, so counting or clearing it here would make
    // the button lie about what it hides.
    const f = { q: "tibbiy", subjects: ["math"] as const, maxYears: 3 as const };
    expect(facetCount(f)).toBe(2);
    expect(facetCount({ ...EMPTY_FILTER, q: "tibbiy" })).toBe(0);
    expect(facetsActive({ ...EMPTY_FILTER, q: "tibbiy" })).toBe(false);
    expect(clearFacets(f)).toEqual({ q: "tibbiy", subjects: [], maxYears: null });
  });

  it("keeps chips in their declared order however they are toggled", () => {
    // Otherwise the row reshuffles under the finger that just tapped it.
    let picked = toggleSubject([], "english", SUBJECT_ORDER);
    picked = toggleSubject(picked, "math", SUBJECT_ORDER);
    expect(picked).toEqual(["math", "english"]);
    expect(toggleSubject(picked, "math", SUBJECT_ORDER)).toEqual(["english"]);
  });
});
