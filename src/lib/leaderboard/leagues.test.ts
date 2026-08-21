import { describe, it, expect } from "vitest";
import {
  DIVISION_SIZE,
  TIERS,
  divisionId,
  parseDivisionId,
  promotedTier,
  relegatedTier,
  tierByKey,
  tierIndex,
  zoneOf,
  zonesFor,
} from "./leagues";

describe("tiers", () => {
  it("falls back to the lowest tier for anything unknown", () => {
    expect(tierByKey("nonsense").key).toBe("bronze");
    expect(tierByKey(null).key).toBe("bronze");
    expect(tierIndex(undefined)).toBe(0);
  });

  it("never promotes past the top or relegates below the bottom", () => {
    const top = TIERS[TIERS.length - 1].key;
    expect(promotedTier(top)).toBe(top);
    expect(relegatedTier("bronze")).toBe("bronze");
    expect(promotedTier("bronze")).toBe("silver");
    expect(relegatedTier("gold")).toBe("silver");
  });
});

describe("divisionId", () => {
  it("round-trips", () => {
    expect(parseDivisionId(divisionId("sapphire", 3))).toEqual({ tier: "sapphire", index: 3 });
  });

  it("survives malformed input", () => {
    expect(parseDivisionId("garbage")).toEqual({ tier: "bronze", index: 1 });
    expect(parseDivisionId("gold-0")).toEqual({ tier: "gold", index: 1 });
  });
});

describe("zonesFor", () => {
  it("promotes a quarter of a full division, capped at seven", () => {
    expect(zonesFor(DIVISION_SIZE, "silver").promote).toBe(7);
    expect(zonesFor(16, "silver").promote).toBe(4);
  });

  it("does not promote out of the top tier", () => {
    expect(zonesFor(DIVISION_SIZE, "obsidian").promote).toBe(0);
  });

  it("does not relegate out of the bottom tier", () => {
    expect(zonesFor(DIVISION_SIZE, "bronze").relegate).toBe(0);
  });

  it("switches relegation off in a thin division", () => {
    // A board of nine shouldn't tell three people they are dropping.
    expect(zonesFor(9, "silver").relegate).toBe(0);
    expect(zonesFor(12, "silver").relegate).toBe(2);
  });

  it("leaves a safe middle at every size", () => {
    for (const tier of TIERS.map((t) => t.key)) {
      for (let size = 0; size <= DIVISION_SIZE; size++) {
        const z = zonesFor(size, tier);
        expect(z.promote + z.relegate).toBeLessThan(Math.max(size, 1));
      }
    }
  });

  it("promotes nobody on an almost-empty board", () => {
    expect(zonesFor(0, "silver")).toEqual({ promote: 0, relegate: 0 });
    expect(zonesFor(3, "silver")).toEqual({ promote: 0, relegate: 0 });
  });
});

describe("zoneOf", () => {
  const zones = zonesFor(DIVISION_SIZE, "silver"); // promote 7, relegate 5

  it("labels the three bands", () => {
    expect(zoneOf(1, DIVISION_SIZE, zones)).toBe("promotion");
    expect(zoneOf(7, DIVISION_SIZE, zones)).toBe("promotion");
    expect(zoneOf(8, DIVISION_SIZE, zones)).toBe("safe");
    expect(zoneOf(25, DIVISION_SIZE, zones)).toBe("safe");
    expect(zoneOf(26, DIVISION_SIZE, zones)).toBe("relegation");
    expect(zoneOf(30, DIVISION_SIZE, zones)).toBe("relegation");
  });

  it("reports safe when a zone is switched off", () => {
    const none = { promote: 0, relegate: 0 };
    expect(zoneOf(1, 5, none)).toBe("safe");
  });
});
