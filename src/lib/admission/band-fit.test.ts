import { describe, expect, it } from "vitest";

import { ADMISSION_PACKAGES, type AdmissionPackage } from "@/data/admission/packages";
import { bandFit, formatGap, languageStat, lowestBand, readyCount } from "./band-fit";

const pkg = (label: string, value: string) =>
  ({ slug: "x", stats: [{ label: "Yillik to’lov", value: "€1k" }, { label, value }] }) as AdmissionPackage;

describe("lowestBand", () => {
  it("reads a range from its lower end", () => {
    // The spread across a country's programmes, not one requirement — the
    // lowest door is what decides whether the destination is on the table.
    expect(lowestBand("6.0–7.0")).toBe(6);
    expect(lowestBand("5.5–6.0")).toBe(5.5);
    expect(lowestBand("6.5")).toBe(6.5);
  });

  it("accepts a hyphen as well as the corpus's en dash", () => {
    expect(lowestBand("5.5-6.0")).toBe(5.5);
  });

  it("refuses values that are not bands", () => {
    // All four are real values in this corpus and none is an IELTS score. The
    // first cut accepted any 1–9, which swallowed the 2 in "N2", the 2 in
    // "B2–C1" and both ends of HSK "4–5" — a parser that answers 2 for "N2" is
    // one refactor away from being called without `bandFit`'s label guard.
    expect(lowestBand("N2")).toBeNull();
    expect(lowestBand("B2–C1")).toBeNull();
    expect(lowestBand("80–100")).toBeNull();
    expect(lowestBand("4–5")).toBeNull();
  });
});

describe("bandFit", () => {
  it("clears the lowest door, not the top of the range", () => {
    expect(bandFit(pkg("IELTS", "6.0–7.0"), 6)).toEqual({ kind: "ready", required: 6 });
  });

  it("reports how far short, in half points", () => {
    expect(bandFit(pkg("IELTS", "6.5"), 6)).toEqual({ kind: "short", required: 6.5, gap: 0.5 });
    expect(bandFit(pkg("IELTS", "7.0"), 5.5)).toEqual({ kind: "short", required: 7, gap: 1.5 });
  });

  it("never compares an IELTS band against another exam", () => {
    // Telling a 6.0 candidate they are "ready" for a JLPT N2 programme is the
    // most damaging thing this row could print.
    expect(bandFit(pkg("JLPT", "N2"), 9)).toEqual({ kind: "other-exam", exam: "JLPT", value: "N2" });
    expect(bandFit(pkg("HSK", "4–5"), 9)).toEqual({ kind: "other-exam", exam: "HSK", value: "4–5" });
    expect(bandFit(pkg("Nemis tili", "B2–C1"), 9).kind).toBe("other-exam");
  });

  it("asks rather than guesses when no band is on file", () => {
    expect(bandFit(pkg("IELTS", "6.0"), null)).toEqual({ kind: "no-band" });
  });

  it("says nothing when the package states no requirement", () => {
    const bare = { slug: "x", stats: [{ label: "Format", value: "Erkin sur’at" }] } as AdmissionPackage;
    expect(bandFit(bare, 7).kind).toBe("unknown");
  });

  it("does not accumulate float error on half-point arithmetic", () => {
    expect(bandFit(pkg("IELTS", "7.0"), 6.4)).toEqual({ kind: "short", required: 7, gap: 0.5 });
  });
});

describe("formatGap", () => {
  it("writes a gap the way the exam does", () => {
    expect(formatGap(0.5)).toBe("0.5");
    expect(formatGap(1)).toBe("1");
    expect(formatGap(1.5)).toBe("1.5");
  });
});

describe("against the real catalogue", () => {
  const destinations = ADMISSION_PACKAGES.filter((p) => p.country);

  it("parses every IELTS value the catalogue actually carries", () => {
    // The parser requires the half point, so this is what stops the corpus
    // drifting to "7" and the whole column going silently blank.
    for (const p of destinations) {
      const stat = languageStat(p);
      if (!stat || !/IELTS/i.test(stat.label)) continue;
      expect(lowestBand(stat.value), `${p.slug}: "${stat.value}"`).not.toBeNull();
    }
  });

  it("finds a language requirement on every destination", () => {
    // The primer has none by design; a country package without one is a hole
    // in the data, and this row is where it would show as a blank cell.
    for (const p of destinations) {
      expect(languageStat(p), `${p.slug} states no language requirement`).not.toBeNull();
    }
  });

  it("classifies the seven non-IELTS destinations as such", () => {
    const other = destinations.filter((p) => bandFit(p, 7).kind === "other-exam").map((p) => p.slug);
    // The same set `kasb:admission-map` records: these routes are not gated on
    // IELTS and a test asserts they are never labelled as if they were.
    expect(other).toEqual(
      expect.arrayContaining(["austria", "japan", "china", "united-states", "france", "spain"]),
    );
  });

  it("counts more destinations open as the band rises", () => {
    const at55 = readyCount(destinations, 5.5);
    const at65 = readyCount(destinations, 6.5);
    expect(at65).toBeGreaterThan(at55);
    expect(readyCount(destinations, null)).toBe(0);
  });
});
