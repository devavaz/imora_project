import { describe, expect, it } from "vitest";

import {
  GRAMMAR_TAG_IDS,
  GRAMMAR_TAG_TITLES,
  MAX_GRAMMAR_TAGS,
  grammarTagCatalogue,
  normalizeGrammarTags,
} from "@/lib/grammar/tags";
import { NODES } from "@/app/grammar/nodes";

describe("the tag catalogue", () => {
  it("is every lesson and no checkpoint", () => {
    // A checkpoint has no body, so a link to one answers "what did I get
    // wrong" with "sit a test".
    expect(GRAMMAR_TAG_IDS).toHaveLength(NODES.filter((n) => n.kind !== "checkpoint").length);
    for (const id of GRAMMAR_TAG_IDS) {
      expect(NODES.find((n) => n.id === id)?.kind).not.toBe("checkpoint");
    }
  });

  it("carries a title for every id it offers", () => {
    for (const id of GRAMMAR_TAG_IDS) expect(GRAMMAR_TAG_TITLES[id]).toBeTruthy();
  });

  it("goes to the prompt as one compact line", () => {
    const line = grammarTagCatalogue();
    expect(line).not.toContain("\n");
    expect(line.split(", ")).toHaveLength(GRAMMAR_TAG_IDS.length);
    // Every id has to survive the join verbatim, or the model is being asked
    // to copy something it was never shown.
    for (const id of GRAMMAR_TAG_IDS) expect(line.split(", ")).toContain(id);
  });
});

describe("normalizeGrammarTags", () => {
  it("keeps real node ids", () => {
    expect(normalizeGrammarTags(["agreement", "articles"])).toEqual(["agreement", "articles"]);
  });

  it("drops anything that is not a node, however plausible", () => {
    // The failure mode is a near-miss, not gibberish: a model asked for ids
    // returns "subject-verb-agreement" or the lesson's title about as often as
    // it returns nothing. Fuzzy-matching those would ship wrong links.
    expect(
      normalizeGrammarTags([
        "subject-verb-agreement",
        "Subject–verb agreement",
        "grammar",
        "checkpoint-beginner-foundation",
        "",
      ]),
    ).toEqual([]);
  });

  it("lowercases and trims what the model copied loosely", () => {
    expect(normalizeGrammarTags([" Articles ", "PASSIVE"])).toEqual(["articles", "passive"]);
  });

  it("dedupes", () => {
    expect(normalizeGrammarTags(["articles", "articles"])).toEqual(["articles"]);
  });

  it("caps at three — a report naming eight things names nothing", () => {
    expect(
      normalizeGrammarTags(["agreement", "articles", "passive", "hedging", "inversion"]),
    ).toHaveLength(MAX_GRAMMAR_TAGS);
  });

  it("survives every shape a model can return instead of an array", () => {
    for (const junk of [undefined, null, "articles", 42, {}, [null, 7, {}]]) {
      expect(normalizeGrammarTags(junk)).toEqual([]);
    }
  });
});
