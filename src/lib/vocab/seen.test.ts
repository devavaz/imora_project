// @vitest-environment jsdom
/**
 * The rotation log. Runs under jsdom (this file only — the docblock above)
 * because the log lives in localStorage, like the daily allowance.
 */
import { beforeEach, describe, expect, it } from "vitest";
import { SEEN_CAP, markSeen, readSeen } from "./seen";
import { wordKey } from "./srs";

// This jsdom build ships no working localStorage, so stand one up.
const store = new Map<string, string>();
Object.defineProperty(window, "localStorage", {
  configurable: true,
  value: {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => void store.set(k, String(v)),
    removeItem: (k: string) => void store.delete(k),
    clear: () => store.clear(),
  },
});

beforeEach(() => store.clear());

describe("readSeen / markSeen", () => {
  it("returns the words most recently asked, first", () => {
    markSeen("match", ["alleviate", "chronic"]);
    markSeen("match", ["nuanced"]);
    expect(readSeen("match")).toEqual([
      wordKey("nuanced"),
      wordKey("alleviate"),
      wordKey("chronic"),
    ]);
  });

  it("keys by word, so casing and deck cannot split an entry", () => {
    markSeen("match", ["Alleviate"]);
    expect(readSeen("match")).toEqual([wordKey("alleviate")]);
  });

  it("moves a repeat to the front instead of listing it twice", () => {
    markSeen("match", ["alleviate", "chronic"]);
    markSeen("match", ["chronic"]);
    expect(readSeen("match")).toEqual([wordKey("chronic"), wordKey("alleviate")]);
  });

  it("keeps its own log per game", () => {
    markSeen("match", ["alleviate"]);
    markSeen("memory", ["chronic"]);
    expect(readSeen("match")).toEqual([wordKey("alleviate")]);
    expect(readSeen("memory")).toEqual([wordKey("chronic")]);
  });

  it("forgets the oldest past the cap, so words come back round", () => {
    const many = Array.from({ length: SEEN_CAP + 5 }, (_, i) => `w${i}`);
    markSeen("collocations", many);
    const log = readSeen("collocations");
    expect(log).toHaveLength(SEEN_CAP);
    expect(log).toContain(wordKey("w0"));
    expect(log).not.toContain(wordKey(`w${SEEN_CAP + 4}`));
  });

  it("survives junk in storage", () => {
    localStorage.setItem("imora:vocab_seen_v1:match", "{not json");
    expect(readSeen("match")).toEqual([]);
    localStorage.setItem("imora:vocab_seen_v1:match", '{"nope":1}');
    expect(readSeen("match")).toEqual([]);
  });
});
