import { describe, expect, it } from "vitest";

import { MAJORS } from "@/data/majors/majors";
import type { Major } from "@/data/majors/layout";
import type { UniRow } from "@/lib/admission/university-row";
import { majorCoverage, universitiesByMajor, universitiesForMajor } from "./universities";

const major = (isced: string, id = `m-${isced}`) => ({ id, isced }) as Major;

const row = (over: Partial<UniRow> & Pick<UniRow, "id" | "programs">): UniRow =>
  ({
    name: over.id,
    city: "Somewhere",
    country: "hu",
    type: "public",
    level: "bachelor",
    band: 6,
    altProof: [],
    tuition: { usd: 5000, local: "€4,600" },
    livingUsd: 800,
    deadline: "2027-04-30",
    intake: "September",
    language: "English",
    acceptance: null,
    website: "https://example.hu",
    ...over,
  }) as UniRow;

describe("universitiesForMajor", () => {
  it("matches on the ISCED code and carries the programme's own name back", () => {
    const rows = [
      row({ id: "a", programs: [{ name: "Computer Science", isced: "0613" }] }),
      row({ id: "b", programs: [{ name: "Psychology", isced: "0313" }] }),
    ];
    const found = universitiesForMajor(major("0613"), rows, "corpus");
    expect(found.map((u) => u.id)).toEqual(["a"]);
    expect(found[0].programs).toEqual(["Computer Science"]);
  });

  it("joins two programmes under one code into a single row", () => {
    // A university teaching both "Informatics" and "Software" is one answer to
    // "where can I study this", not two.
    const rows = [
      row({
        id: "a",
        programs: [
          { name: "Informatics", isced: "0613" },
          { name: "Software", isced: "0613" },
          { name: "Economics", isced: "0311" },
        ],
      }),
    ];
    const found = universitiesForMajor(major("0613"), rows, "corpus");
    expect(found).toHaveLength(1);
    expect(found[0].programs).toEqual(["Informatics", "Software"]);
  });

  it("ignores a programme with no code", () => {
    // The nineteen records researched before the join existed are all like
    // this, and so is anything genuinely off our map.
    const rows = [row({ id: "a", programs: [{ name: "Nanotechnology" }] })];
    expect(universitiesForMajor(major("0613"), rows, "corpus")).toEqual([]);
  });

  it("refuses the sample corpus outright", () => {
    // `/majors` has no sample-data notice, no per-row warning and no noindex,
    // so an invented row arriving here would read as researched fact.
    const rows = [row({ id: "a", programs: [{ name: "Computer Science", isced: "0613" }] })];
    expect(universitiesForMajor(major("0613"), rows, "sample")).toEqual([]);
  });

  it("orders by entry band, then tuition, then name", () => {
    const p = [{ name: "CS", isced: "0613" }];
    const rows = [
      row({ id: "pricey", name: "Pricey", band: 6, tuition: { usd: 9000, local: "" }, programs: p }),
      row({ id: "cheap", name: "Cheap", band: 6, tuition: { usd: 3000, local: "" }, programs: p }),
      row({ id: "easy", name: "Easy", band: 5, tuition: { usd: 9000, local: "" }, programs: p }),
    ];
    expect(universitiesForMajor(major("0613"), rows, "corpus").map((u) => u.name)).toEqual([
      "Easy",
      "Cheap",
      "Pricey",
    ]);
  });
});

describe("universitiesByMajor", () => {
  it("leaves a major with no universities out of the map entirely", () => {
    const rows = [row({ id: "a", programs: [{ name: "CS", isced: "0613" }] })];
    const joined = universitiesByMajor([major("0613", "swe"), major("0313", "psy")], rows, "corpus");
    expect(Object.keys(joined)).toEqual(["swe"]);
  });

  it("serialises to an empty object when nothing is researched yet", () => {
    expect(universitiesByMajor(MAJORS, [], "corpus")).toEqual({});
  });

  it("reaches every major sharing a code", () => {
    // 0613 carries three plates; one Computer Science degree answers all three.
    const rows = [row({ id: "a", programs: [{ name: "CS", isced: "0613" }] })];
    const joined = universitiesByMajor(MAJORS, rows, "corpus");
    const under0613 = MAJORS.filter((m) => m.isced === "0613").map((m) => m.id);
    expect(under0613.length).toBeGreaterThan(1);
    for (const id of under0613) expect(joined[id]).toHaveLength(1);
  });
});

describe("majorCoverage", () => {
  it("counts the plates the corpus can answer for", () => {
    const rows = [row({ id: "a", programs: [{ name: "CS", isced: "0613" }] })];
    const { covered, total, uncovered } = majorCoverage(MAJORS, rows, "corpus");
    expect(total).toBe(MAJORS.length);
    expect(covered).toBe(MAJORS.filter((m) => m.isced === "0613").length);
    expect(uncovered).not.toContain(MAJORS.find((m) => m.isced === "0613")!.id);
  });
});
