import { describe, expect, it } from "vitest";
import {
  agreement,
  coverage,
  inDictionary,
  isJunk,
  isLatinScript,
  normalizeForCompare,
  qualityScore,
  tokens,
} from "./text.mjs";

const CLEAN =
  "Complete the form below. Write ONE WORD AND/OR A NUMBER for each answer. " +
  "Payment method in advance. Reason for discount address within the city.";

// Verbatim Tesseract output for a Cambridge listening form, where the dotted
// answer leaders were read as words.
const GARBAGE =
  "Name 1 micancninonanieee Ghoening Address 2 weesssssteteeseeserseeeees YOK Terrace " +
  "Delivery 3 Dy YOK: scsnsesvassvsivssssicccees 4 vieeceeceesstesseereees IN AdVANCE";

describe("normalizeForCompare", () => {
  it("folds dotted leaders away so engines are comparable", () => {
    expect(normalizeForCompare("York .......... Terrace")).toBe("york terrace");
    expect(normalizeForCompare("York …… Terrace")).toBe("york terrace");
  });

  it("is case- and punctuation-insensitive", () => {
    expect(normalizeForCompare("ONE WORD AND/OR")).toBe(normalizeForCompare("one word and or"));
  });
});

describe("agreement", () => {
  it("scores an identical reading as 1", () => {
    expect(agreement(CLEAN, CLEAN).f1).toBe(1);
  });

  it("scores an unrelated reading near 0", () => {
    expect(agreement(CLEAN, GARBAGE).f1).toBeLessThan(0.3);
  });

  it("counts repeats rather than treating tokens as a set", () => {
    // "a a a" vs "a" must not score as perfect agreement.
    expect(agreement("a a a", "a").f1).toBeLessThan(1);
  });

  it("treats two empty readings as agreeing", () => {
    expect(agreement("", "").f1).toBe(1);
  });
});

describe("coverage", () => {
  it("is 1 when every token of the subset appears in the superset", () => {
    expect(coverage("one word", "write one word and a number")).toBe(1);
  });

  it("falls when the superset is missing tokens", () => {
    expect(coverage("one word missing", "one word")).toBeCloseTo(2 / 3, 5);
  });
});

describe("qualityScore", () => {
  it("rates clean prose high", () => {
    expect(qualityScore(CLEAN).score).toBeGreaterThan(0.8);
  });

  it("rates dotted-leader mush low", () => {
    expect(qualityScore(GARBAGE).score).toBeLessThan(0.3);
  });

  it("reports the evidence behind the score", () => {
    const q = qualityScore(GARBAGE);
    expect(q.runHits).toBeGreaterThan(0);
    expect(q.dictRate).toBeLessThan(qualityScore(CLEAN).dictRate);
  });

  it("scores empty text as 0 without throwing", () => {
    expect(qualityScore("").score).toBe(0);
    expect(qualityScore(undefined).score).toBe(0);
  });
});

describe("inDictionary", () => {
  it("accepts regular inflections the base-form wordlist omits", () => {
    // /usr/share/dict/words is web2, which lists base forms only. Counting
    // every plural and past tense as a miss drags clean prose down to the score
    // garbage gets, which is exactly what the check must not do.
    for (const w of ["presents", "groups", "comparisons", "illustrates", "draws"]) {
      expect(inDictionary(w)).toBe(true);
    }
    for (const w of ["worked", "making", "running", "stopped", "quickly", "cities"]) {
      expect(inDictionary(w)).toBe(true);
    }
  });

  it("accepts British spellings absent from the American list", () => {
    for (const w of ["organised", "colour", "centre", "theatre", "metres"]) {
      expect(inDictionary(w)).toBe(true);
    }
  });

  it("accepts irregular forms no suffix rule reaches", () => {
    // Without these, 8% of ordinary English reads as a miss — the same
    // magnitude as the damage the score is meant to find.
    for (const w of ["began", "heard", "held", "knives", "women", "feet", "taught", "written"]) {
      expect(inDictionary(w)).toBe(true);
    }
  });

  it("accepts words that postdate a 1934 wordlist", () => {
    for (const w of ["email", "website", "download"]) expect(inDictionary(w)).toBe(true);
  });

  it("still rejects OCR damage", () => {
    for (const w of ["lndions", "Amozon", "migrotion", "iormotiOI", "cbcve"]) {
      expect(inDictionary(w)).toBe(false);
    }
  });
});

describe("qualityScore signals", () => {
  const REAL_PASSAGE =
    "According to Turner, this ties in with the region of Brazil. The idea of a single " +
    "migration predicted that the earliest people would have arrived and then spread out " +
    "slowly across the continent over many generations of settlement.";
  const GARBLED =
    "Ticuno lndions in the Upper Amozon According to Turner, this ties in with the region " +
    "of Brozil. As would have been ideo of a single Poleo-lndion migrotion predicted";

  it("separates a clean passage from the same passage garbled", () => {
    const clean = qualityScore(REAL_PASSAGE).score;
    const bad = qualityScore(GARBLED).score;
    expect(clean).toBeGreaterThan(0.9);
    expect(bad).toBeLessThan(0.8);
    expect(clean - bad).toBeGreaterThan(0.15);
  });

  it("does not punish proper nouns, which no wordlist carries", () => {
    const q = qualityScore(
      "Wheatstone and Cooke installed the telegraph between Paddington and Slough in " +
        "England, and Morse demonstrated his system in Baltimore soon afterwards.",
    );
    expect(q.score).toBeGreaterThan(0.9);
    expect(q.lowerDictRate).toBeGreaterThan(q.dictRate);
  });

  it("ignores answer blanks and table rules, which are structure not language", () => {
    const table = "| Date | Event | | 1832 | 31_____ | | In her teens | Alcott worked to 32_____ |";
    expect(qualityScore(table).score).toBeGreaterThan(0.8);
  });

  it("catches a passage shredded into fragments even when every word is real", () => {
    // Shipped in cambridge-9/test-2: answer-sheet fragments spliced into a
    // reading passage. Dictionary agreement stays high because the words are
    // real; only the sentence structure gives it away.
    const shredded =
      "has more opportunities than the averag Reading answer sheet. seeks to understand " +
      "brain chemistry. made in the brain. achievement in competitive fields. urons in " +
      "different areas of the brain. distinctive because efficiently because waves";
    const q = qualityScore(shredded);
    expect(q.fragmentRate).toBeGreaterThan(0.8);
    expect(q.score).toBeLessThan(0.6);
  });

  it("does not call ordinary prose fragmented", () => {
    expect(qualityScore(REAL_PASSAGE).fragmentRate).toBeLessThan(0.3);
  });

  it("does not call a bullet-list handout fragmented", () => {
    // Note-completion contexts are lists whose items begin lower-case by
    // design. Scoring them as shredded condemns every correct handout.
    const notes = [
      "Noise in Cities",
      "",
      "Noise 'maps':",
      "• show that highest noise levels are usually on roads",
      "• do not show other sources of noise, such as open windows",
      "• ignore variations in people's perceptions of noise",
      "• have made people realise that noise must be dealt with",
    ].join("\n");
    const q = qualityScore(notes);
    expect(q.fragmentRate).toBe(0);
    expect(q.score).toBeGreaterThan(0.9);
  });

  it("does not call a table handout fragmented", () => {
    const table = [
      "Social history of the East End of London",
      "",
      "Period | Situation",
      "1st-4th centuries | Produce from the area was used to 31_____ the people of London.",
      "5th-10th centuries | New technology allowed the production of goods made of 32_____.",
      "11th century | Lack of 33_____ in the East End encouraged the growth of businesses.",
      "16th century | Increasing numbers of 34_____ arrived from continental Europe.",
      "17th century | The area became known for its 35_____ and its shipbuilding yards.",
      "19th century | Overcrowding led to the building of 36_____ across the district.",
    ].join("\n");
    const q = qualityScore(table);
    expect(q.fragmentRate).toBe(0);
    expect(q.score).toBeGreaterThan(0.9);
  });

  it("catches text clipped at a page edge, where every surviving word is real", () => {
    // Shipped in cambridge-10 and cambridge-11: writing prompts OCRed from a
    // crop that cut the right margin. Dictionary agreement stays high because
    // nothing is misread — words are simply missing.
    const clipped =
      "You should spend about 20 minutes on this t The charts below show the proportions " +
      "in England who were able to speak othe 2000 and 2010. Summarise the information by " +
      "selectin and make comparisons where relevant. Some people claim that not enough of " +
      "the we say that the only way to increase recyc it a legal requirement.";
    const q = qualityScore(clipped);
    expect(q.truncationRate).toBeGreaterThan(0.03);
    expect(q.score).toBeLessThan(0.85);
  });

  it("does not call complete prose truncated", () => {
    expect(qualityScore(REAL_PASSAGE).truncationRate).toBeLessThan(0.015);
  });

  it("counts a literal backslash-n, which ships as visible text", () => {
    expect(qualityScore("AGENT: Good morning.\\nPAUL: I am ringing about the flat.").literalEscapes).toBe(1);
    expect(qualityScore("AGENT: Good morning.\nPAUL: I am ringing about the flat.").literalEscapes).toBe(0);
  });
});

describe("isJunk", () => {
  it("keeps a bare question number even at low confidence", () => {
    // Vision returns ~0.30 for an isolated numeral; on a gap-fill page that
    // numeral is the question number, so confidence alone must not delete it.
    expect(isJunk("1", 0.3)).toBe(false);
    expect(isJunk("10.", 0.25)).toBe(false);
  });

  it("drops a repeated-character run", () => {
    expect(isJunk("[wWWwwwwwwwwwwwwwwwww", 0.3)).toBe(true);
  });

  it("keeps any line containing a real word", () => {
    expect(isJunk("Payment method", 0.4)).toBe(false);
  });

  it("drops a line that is mostly punctuation", () => {
    expect(isJunk("...:...;...", 0.9)).toBe(true);
  });

  it("treats blank text as junk", () => {
    expect(isJunk("", 1)).toBe(true);
    expect(isJunk("   ", 1)).toBe(true);
  });
});

describe("isLatinScript", () => {
  it("recognises English", () => {
    expect(isLatinScript(CLEAN)).toBe(true);
  });

  it("rejects Korean, so the dictionary scorer is skipped for it", () => {
    expect(isLatinScript("고용허가제한국어능력시험 EPS-KLT")).toBe(false);
  });
});

describe("tokens", () => {
  it("returns an empty array for empty input", () => {
    expect(tokens("")).toEqual([]);
    expect(tokens("   ...  ")).toEqual([]);
  });
});
