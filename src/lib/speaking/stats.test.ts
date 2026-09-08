import { describe, expect, it } from "vitest";
import {
  bulletCoverage,
  countFillers,
  findMarkers,
  paceLabel,
  scriptOverlap,
  wordsPerMinute,
} from "./stats";

describe("speech stats", () => {
  it("counts pace over the clip and refuses to judge a short one", () => {
    const text = Array(60).fill("word").join(" ");
    expect(wordsPerMinute(text, 30)).toBe(120);
    expect(paceLabel(120, 60)).toBe("natural");
    expect(paceLabel(300, 5)).toBe("too short");
    expect(wordsPerMinute("", 0)).toBe(0);
  });

  it("counts fillers as whole words, including two-word ones", () => {
    const r = countFillers("Um, I think, you know, it was like, um, fine. Unlike him.");
    expect(r.found.um).toBe(2);
    expect(r.found["you know"]).toBe(1);
    expect(r.found.like).toBe(1);
    expect(r.total).toBe(4);
  });

  it("finds one marker per family", () => {
    const m = findMarkers("I think cities are better because there is work. For example, Tashkent. However, it is loud.");
    expect(m.map((x) => x.label)).toEqual(["reason", "example", "contrast", "opinion"]);
    expect(m.every((x) => x.hit)).toBe(true);
  });

  it("covers a bullet on a stem match and reports the words it looked for", () => {
    const hits = bulletCoverage(
      "It was in Samarkand with my cousin and I remember it because we got lost.",
      [
        { text: "where you went", cues: ["city", "village", "samarkand"] },
        { text: "who you went with", cues: ["friend", "cousin", "family"] },
        { text: "why it was memorable", cues: ["because", "never forget"] },
        { text: "what you ate" },
      ],
    );
    expect(hits.map((h) => h.covered)).toEqual([true, true, true, false]);
    expect(hits[2]!.keywords).toEqual(["memorable", "because", "never forget"]);
  });

  it("scores shadowing in order, so a swapped phrase is not credited twice", () => {
    const script = "I usually walk to work because the traffic is terrible";
    expect(scriptOverlap(script, script).ratio).toBe(1);
    const r = scriptOverlap(script, "I usually walk to work because traffic is terrible");
    expect(r.matched).toBe(9);
    expect(scriptOverlap(script, "").ratio).toBe(0);
  });
});
