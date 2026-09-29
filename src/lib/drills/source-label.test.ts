import { describe, expect, it } from "vitest";
import { formatDrillSource } from "./source-label";

describe("formatDrillSource", () => {
  it("prints nothing for a passage written for Imora", () => {
    expect(formatDrillSource("original")).toBe("");
    expect(formatDrillSource(null)).toBe("");
    expect(formatDrillSource("")).toBe("");
  });

  it("names the provider of a checked ai-gen source", () => {
    expect(
      formatDrillSource("ai-gen:noaa:https://oceanservice.noaa.gov/facts/vents.html:2026-06-08"),
    ).toBe("Adapted from NOAA");
    expect(formatDrillSource("ai-gen:theconversation:https://theconversation.com/x-1")).toBe(
      "Adapted from The Conversation",
    );
    expect(formatDrillSource("ai-gen:some-site:https://example.org/a")).toBe(
      "Adapted from Some Site",
    );
  });

  it("names the article for the generator's wikipedia/<Article> form", () => {
    expect(formatDrillSource("wikipedia/Space_debris")).toBe("Adapted from Wikipedia: Space debris");
    expect(formatDrillSource("Wikipedia/Ocean_current")).toBe(
      "Adapted from Wikipedia: Ocean current",
    );
  });

  it("leaves a hand-written attribution as it is", () => {
    expect(formatDrillSource("NOAA (Adapted)")).toBe("NOAA (Adapted)");
  });
});
