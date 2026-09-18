import { describe, expect, it } from "vitest";

import { shortUrl, splitProse, type ProseSegment } from "./prose";

/** What the reader sees, whichever way a segment was classified. */
function printed(segments: ProseSegment[], raw = false): string {
  return segments
    .map((s) => (s.kind === "link" ? (raw ? s.href : s.value) : s.value))
    .join("");
}

describe("splitProse", () => {
  it("loses nothing", () => {
    const text =
      "Vacancies are published on dedicated gaming boards including Hitmarker " +
      "(https://hitmarker.net), which highlights worldwide listings, and " +
      "Games Jobs Direct (https://www.gamesjobsdirect.com) for UK postings.";
    expect(printed(splitProse(text), true)).toBe(text);
  });

  it("links the address and prints it short", () => {
    const [, link] = splitProse("Openings sit on Ubisoft Careers (https://www.ubisoft.com/en-us/company/careers).");
    expect(link).toEqual({
      kind: "link",
      value: "ubisoft.com/en-us/company/careers",
      href: "https://www.ubisoft.com/en-us/company/careers",
    });
  });

  it("leaves the punctuation around a URL in the sentence", () => {
    // The bracket, the comma and the full stop are the writer's, not the
    // address's — following one into the href is a 404 the reader gets blamed
    // for.
    for (const [text, href] of [
      ["boards (https://gracklehq.com).", "https://gracklehq.com"],
      ["boards: https://hh.uz.", "https://hh.uz"],
      ["boards https://jobs.gamedeveloper.com, and more", "https://jobs.gamedeveloper.com"],
      ["boards https://ea.gr8people.com; also", "https://ea.gr8people.com"],
    ] as const) {
      const link = splitProse(text).find((s) => s.kind === "link");
      expect(link).toMatchObject({ href });
      expect(printed(splitProse(text), true)).toBe(text);
    }
  });

  it("is one segment when there is nothing to link", () => {
    const text = "Kuningizning 90 foizi Jira va Confluence ichida oʻtadi.";
    expect(splitProse(text)).toEqual([{ kind: "text", value: text }]);
  });

  it("handles a paragraph that is only an address", () => {
    expect(splitProse("https://hitmarker.net")).toEqual([
      { kind: "link", value: "hitmarker.net", href: "https://hitmarker.net" },
    ]);
  });

  it("does not run off the end of one address into the next", () => {
    const segments = splitProse("A (https://a.uz) and B (https://b.uz).");
    expect(segments.filter((s) => s.kind === "link").map((s) => s.href)).toEqual([
      "https://a.uz",
      "https://b.uz",
    ]);
  });
});

describe("shortUrl", () => {
  it("drops the protocol, the www and the trailing slash", () => {
    expect(shortUrl("https://www.bls.gov/oes/")).toBe("bls.gov/oes");
    expect(shortUrl("http://hh.uz")).toBe("hh.uz");
    // A path that only *contains* "www." keeps it — the strip is anchored.
    expect(shortUrl("https://x.uz/www.y")).toBe("x.uz/www.y");
  });
});
