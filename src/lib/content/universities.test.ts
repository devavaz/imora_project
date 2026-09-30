import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

import { COUNTRIES } from "@/components/admission/country-flags";
import { toListRow } from "@/lib/admission/university-row";
import { getUniversities, getUniversityStats } from "./universities";

const INDEX = join(process.cwd(), "content/admission/universities/index.json");

/**
 * The corpus is written by `npm run uni:research` and folded by
 * `npm run uni:index`, so these tests guard the seam the pipeline cannot: that
 * whatever landed on disk is something the page can actually render, and that
 * a partially researched corpus never gets presented as complete.
 *
 * They pass on an empty corpus on purpose. Until the research batch lands the
 * list runs on the sample fixture, and the invariant worth locking down then
 * is the *fallback* — that it is labelled, and that it carries no citations
 * anyone could mistake for research.
 */
describe("the researched university corpus", () => {
  const { rows, source } = getUniversities();

  it("parses index.json — a bad record fails here, not on the page", () => {
    const raw = JSON.parse(readFileSync(INDEX, "utf8"));
    expect(Array.isArray(raw)).toBe(true);
    /* getUniversities() already validated it on import; this asserts the two
       agree about how many records there are. */
    if (raw.length > 0) expect(rows.length).toBe(raw.length);
  });

  it("gives every row a country the flag set knows", () => {
    for (const row of rows) expect(COUNTRIES[row.country]).toBeDefined();
  });

  it("has one record per id", () => {
    const ids = rows.map((r) => r.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("keeps deadlines as ISO dates — the row formats them by splitting the string", () => {
    for (const row of rows) expect(row.deadline).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });

  it("labels every row with a degree level, and matches it to the id", () => {
    for (const row of rows) {
      expect(["bachelor", "master"]).toContain(row.level);
      if (source === "corpus") {
        /* `tum-ba` and `tum-ma` are two rows for one university; an id that
           disagreed with its level is how one silently replaces the other. */
        expect(row.id.endsWith(row.level === "master" ? "-ma" : "-ba")).toBe(true);
      }
    }
  });

  it("counts universities, not rows — one university can appear at two levels", () => {
    const stats = getUniversityStats();
    expect(stats.universities).toBe(new Set(rows.map((r) => r.name)).size);
    expect(stats.universities).toBeLessThanOrEqual(stats.total);
  });

  it("reports where the rows came from, and the stats agree with them", () => {
    const stats = getUniversityStats();
    expect(stats.source).toBe(source);
    expect(stats.total).toBe(rows.length);
    expect(stats.countries).toBe(new Set(rows.map((r) => r.country)).size);
  });
});

describe("the sample fallback", () => {
  const { rows, source } = getUniversities();

  it("cites the university's own site for band, tuition and deadline — or admits it is sample data", () => {
    for (const row of rows) {
      if (source === "sample") {
        /* An invented figure must never arrive with a citation attached: the
           "Sources" button in the panel is keyed off exactly this. */
        expect(row.sources ?? []).toEqual([]);
        continue;
      }
      const backed = (field: string) =>
        (row.sources ?? []).some((s) => s.fields.includes(field as never));
      expect(backed("band"), `${row.id} band`).toBe(true);
      expect(backed("tuition"), `${row.id} tuition`).toBe(true);
      expect(backed("deadline"), `${row.id} deadline`).toBe(true);
    }
  });

  it("serves https citations only", () => {
    for (const row of rows) {
      for (const s of row.sources ?? []) expect(s.url.startsWith("https://")).toBe(true);
    }
  });
});

/**
 * What `/admission/universities` ships to the browser, measured on the real
 * corpus. The citations are fetched one row at a time when a dialog opens, so
 * the list must not carry them — and the point of that was bytes, so the
 * saving is pinned too, not just the shape.
 */
describe("the list payload", () => {
  const { rows } = getUniversities();
  const list = rows.map(toListRow);

  it("carries no citations, only how many there are", () => {
    rows.forEach((row, i) => {
      expect(list[i]).not.toHaveProperty("sources");
      expect(list[i]).not.toHaveProperty("updated");
      expect(list[i].sourceCount).toBe(row.sources?.length ?? 0);
    });
  });

  it("is well under half the full rows' size", () => {
    if (rows.length === 0) return;
    const full = JSON.stringify(rows).length;
    const trimmed = JSON.stringify(list).length;
    expect(trimmed / full).toBeLessThan(0.5);
  });
});
