import { describe, expect, it } from "vitest";
import { accuracyPct, charStates, correctChars, netWpm, slipsAdded, toTypeable, untypeable } from "./typing";

describe("typing", () => {
  it("marks every character against the target, and nothing past it", () => {
    expect(charStates("cat", "")).toEqual(["todo", "todo", "todo"]);
    expect(charStates("cat", "ca")).toEqual(["ok", "ok", "todo"]);
    expect(charStates("cat", "cot")).toEqual(["ok", "bad", "ok"]);
    // A typed string longer than the target cannot lengthen the marking.
    expect(charStates("cat", "cattle")).toHaveLength(3);
  });

  it("counts only characters that match in place", () => {
    expect(correctChars("cat", "cot")).toBe(2);
    expect(correctChars("cat", "")).toBe(0);
    // Not an anagram scorer: the letters are right and the positions are not.
    expect(correctChars("ab", "ba")).toBe(0);
  });

  it("net wpm is correct characters over five, per minute", () => {
    expect(netWpm(300, 60)).toBe(60);
    expect(netWpm(200, 120)).toBe(20);
    // A run too short to measure reports nothing rather than a huge number.
    expect(netWpm(10, 0.2)).toBe(0);
    expect(netWpm(0, 60)).toBe(0);
  });

  it("accuracy is the share never mistyped, floored", () => {
    expect(accuracyPct(100, 0)).toBe(100);
    expect(accuracyPct(100, 4)).toBe(96);
    // One mistyped key must never round its way back to a clean copy.
    expect(accuracyPct(1218, 3)).toBe(99);
    // A reader who mistyped more positions than exist cannot go negative.
    expect(accuracyPct(10, 40)).toBe(0);
    expect(accuracyPct(0, 0)).toBe(100);
  });

  it("names the characters a keyboard cannot produce", () => {
    expect(untypeable("Overall, the four museums drew 60,000 visitors.")).toEqual([]);
    expect(untypeable("it’s")).toEqual(["’"]);
    expect(untypeable("a — b")).toEqual(["—"]);
  });

  it("flattens typeset prose into something a keyboard can produce", () => {
    const typeset = "The “Gran Vía” — closed in 2018 — now carries more people…";
    // The em dashes and curly quotes go; the accented character does not, and
    // is what disqualifies the sentence rather than being silently mangled.
    expect(toTypeable(typeset)).toBe('The "Gran Vía" - closed in 2018 - now carries more people...');
    expect(untypeable(toTypeable(typeset))).toEqual(["í"]);
    // Runs of whitespace collapse: a double space is invisible and untypeable
    // in the sense that matters — the reader cannot see what they owe.
    expect(toTypeable("  two   spaces  ")).toBe("two spaces");
  });
});

describe("slips, counted where the keystroke landed", () => {
  const target = "Yoga was the only sport.";

  it("counts a wrong character as it is typed", () => {
    expect(slipsAdded(target, "Yoga was the onl", "Yoga was the onlz")).toEqual([16]);
    expect(slipsAdded(target, "Yoga was the onl", "Yoga was the only")).toEqual([]);
  });

  it("charges one keystroke for an edit that shifts the rest of the line", () => {
    // The reader left "only" as "onl", typed on, then went back for the "y".
    // Everything after the caret shifts, and none of it is a new mistake —
    // those characters were counted when they were first typed.
    const before = "Yoga was the onl sport.";
    const after = "Yoga was the only sport.";
    expect(slipsAdded(target, before, after)).toEqual([]);
  });

  it("still catches a wrong letter inserted in the middle", () => {
    expect(slipsAdded(target, "Yoga was the onl sport.", "Yoga was the onlx sport.")).toEqual([16]);
  });

  it("a deletion is a correction, never a new slip", () => {
    expect(slipsAdded(target, "Yoga was the onlz", "Yoga was the onl")).toEqual([]);
    expect(slipsAdded(target, "Yoga", "")).toEqual([]);
  });
});
