import { describe, it, expect } from "vitest";
import {
  readingRawToBand,
  listeningRawToBand,
  clampBand,
  READING_BAND_TABLE,
  LISTENING_BAND_TABLE,
} from "./ielts-bands";

describe("readingRawToBand (official Academic table)", () => {
  it("maps the documented boundaries", () => {
    expect(readingRawToBand(40)).toBe(9.0);
    expect(readingRawToBand(39)).toBe(9.0);
    expect(readingRawToBand(38)).toBe(8.5);
    expect(readingRawToBand(30)).toBe(7.0); // Band 7 starts at 30 for Reading
    expect(readingRawToBand(29)).toBe(6.5);
    expect(readingRawToBand(23)).toBe(6.0);
    expect(readingRawToBand(15)).toBe(5.0);
    expect(readingRawToBand(0)).toBe(1.0);
  });

  it("never returns a band outside 0–9", () => {
    for (let raw = 0; raw <= 40; raw++) {
      const band = readingRawToBand(raw);
      expect(band).toBeGreaterThanOrEqual(0);
      expect(band).toBeLessThanOrEqual(9);
    }
  });
});

describe("listeningRawToBand (official table)", () => {
  it("maps the documented boundaries", () => {
    expect(listeningRawToBand(40)).toBe(9.0);
    expect(listeningRawToBand(35)).toBe(8.0);
    expect(listeningRawToBand(32)).toBe(7.5); // diverges from Reading here
    expect(listeningRawToBand(30)).toBe(7.0);
    expect(listeningRawToBand(23)).toBe(6.0);
    expect(listeningRawToBand(16)).toBe(5.0);
    expect(listeningRawToBand(0)).toBe(1.0);
  });

  it("reading and listening tables genuinely differ in the mid bands", () => {
    // 32 correct = 8.0 in Reading but only 7.5 in Listening. If someone copies
    // one table over the other, this test catches it.
    expect(readingRawToBand(32)).toBe(7.0);
    expect(listeningRawToBand(32)).toBe(7.5);
  });
});

describe("band tables are well-formed", () => {
  for (const [name, table] of [
    ["reading", READING_BAND_TABLE],
    ["listening", LISTENING_BAND_TABLE],
  ] as const) {
    it(`${name}: every score 0–40 falls in exactly one row`, () => {
      for (let raw = 0; raw <= 40; raw++) {
        const hits = table.filter((r) => raw >= r.min && raw <= r.max);
        expect(hits, `score ${raw}`).toHaveLength(1);
      }
    });
  }
});

describe("clampBand", () => {
  it("rounds to the nearest 0.5", () => {
    expect(clampBand(6.24)).toBe(6.0);
    expect(clampBand(6.25)).toBe(6.5);
    expect(clampBand(7.74)).toBe(7.5);
  });

  it("clamps to the 0–9 range", () => {
    expect(clampBand(-2)).toBe(0);
    expect(clampBand(99)).toBe(9);
  });

  it("returns 0 for non-finite input", () => {
    expect(clampBand(NaN)).toBe(0);
    expect(clampBand(Infinity)).toBe(0); // non-finite → 0, before clamping
    expect(clampBand(Number("not a number"))).toBe(0);
  });
});
