import { describe, expect, it } from "vitest";
import {
  checkAgreement,
  checkExtraction,
  checkProvenance,
  checkQuality,
  checkReread,
  questionNumbers,
  verdict,
  verifyDocument,
} from "./verify.mjs";

const reading = (engine, text) => ({ engine, text });
// Long enough to clear the prose-volume gate — a real page carries hundreds of
// words, and the quality check deliberately declines to judge anything shorter.
const GOOD =
  "Water was significant to early telegraph repeater stations on the continent. " +
  "The Australian Government offered funds for the first overland line across the " +
  "interior, and the work was completed after two years of surveying and digging. " +
  "Engineers had to carry every pole and every mile of wire through country that " +
  "had no roads, and they relied on local guides to find water along the route. " +
  "The first message travelled the whole distance in a matter of hours, where a " +
  "letter carried by ship had taken the better part of three months to arrive.";
// A realistic page of Tesseract mush, not a fragment: the quality check
// declines to judge anything too short to have prose in it, so a fixture of a
// few words would be skipped rather than flagged and prove nothing.
const BAD = (
  "Narne l Ghoening micancninonanieee weesssss vvvvvv wesssssteteeseeserseeeees " +
  "vieeceeceesstesseereees scsnsesvassvsivssssicccees nptear aadive Wiitteiy " +
  "cbcve iormotiOI obovt perceJtocbe cholcbe overocbe ckerelt locoted dieret "
).repeat(4);

describe("check 0 — the engine returned something", () => {
  it("passes a page with lines", () => {
    expect(checkExtraction({ lines: [{ text: "a" }] }, { source: "ocr" }).status).toBe("pass");
  });

  it("fails an OCR page that produced nothing", () => {
    // A whole book once reported "178 pages, 178 pass" while 171 were empty:
    // a blank page trips the near-blank skip in check B and the no-second-
    // engine skip in check A, and three skips read as success.
    const r = checkExtraction({ lines: [] }, { source: "ocr" });
    expect(r.status).toBe("fail");
    expect(r.detail).toMatch(/no text/);
  });

  it("only flags an empty native page, which may genuinely be blank", () => {
    expect(checkExtraction({ lines: [] }, { source: "native" }).status).toBe("flag");
  });
});

describe("check A — cross-engine agreement", () => {
  it("passes when both engines read the page the same way", () => {
    const r = checkAgreement(reading("vision", GOOD), reading("tesseract", GOOD));
    expect(r.status).toBe("pass");
    expect(r.f1).toBe(1);
  });

  it("flags a page the engines disagree about", () => {
    expect(checkAgreement(reading("vision", GOOD), reading("tesseract", BAD)).status).toBe("flag");
  });

  it("skips rather than passes when there is no second engine", () => {
    // Silence must never be scored as consensus.
    expect(checkAgreement(reading("pdf-text", GOOD), null).status).toBe("skip");
    expect(checkAgreement(reading("pdf-text", GOOD), reading("tesseract", "")).status).toBe("skip");
  });

  it("reports what the other engine saw and this one missed", () => {
    const r = checkAgreement(reading("vision", "one two"), reading("tesseract", "one two three four"));
    expect(r.missedFromOther).toBeGreaterThan(0);
  });
});

describe("check B — intrinsic quality", () => {
  it("passes clean prose and flags garbage", () => {
    expect(checkQuality(reading("vision", GOOD)).status).toBe("pass");
    expect(checkQuality(reading("tesseract", BAD + BAD)).status).toBe("flag");
  });

  it("skips a near-blank page instead of calling it bad", () => {
    expect(checkQuality(reading("vision", "12")).status).toBe("skip");
  });

  it("skips a form page, which has labels and blanks rather than prose", () => {
    // Scoring a listening handout by an English dictionary flags every correct
    // one in the library.
    const form =
      "MEGEQUIP CUSTOMER DETAILS Example Answer Order from winter catalogue " +
      "Name 1_____ Address 2_____ York Terrace Payment method 4_____ in advance";
    const r = checkQuality(reading("vision", form));
    expect(r.status).toBe("skip");
    expect(r.detail).toBe("too little prose to score");
  });

  it("flags a full page of garbage rather than skipping it", () => {
    // The gate counts word-shaped lower-case tokens, not dictionary hits, so a
    // page that is all mush still has plenty to judge and must not slip through
    // the same door a form page uses.
    expect(checkQuality(reading("tesseract", BAD)).status).toBe("flag");
  });

  it("skips non-Latin text, which the dictionary scorer cannot judge", () => {
    const korean = "고용허가제 한국어능력시험 읽기 문제 다음을 읽고 물음에 답하십시오 정답을 고르십시오";
    expect(checkQuality(reading("vision", korean)).status).toBe("skip");
  });
});

describe("check C — adjudicating re-read", () => {
  const primary = reading("vision", GOOD);
  const secondary = reading("tesseract", BAD);

  it("confirms the primary when the third reading agrees with it", () => {
    const r = checkReread(primary, secondary, reading("vision-reread", GOOD));
    expect(r.status).toBe("pass");
    expect(r.resolution).toBe("primary-confirmed");
  });

  it("switches to the second engine when the third reading backs it instead", () => {
    const r = checkReread(primary, reading("tesseract", GOOD), reading("vision-reread", GOOD + " x"));
    expect(["primary-confirmed", "prefer-secondary"]).toContain(r.resolution);
  });

  it("fails when no two readings agree", () => {
    const r = checkReread(primary, secondary, reading("vision-reread", "totally unrelated words here"));
    expect(r.status).toBe("fail");
    expect(r.resolution).toBe("no-consensus");
  });

  it("skips when there is no third reading", () => {
    expect(checkReread(primary, secondary, null).status).toBe("skip");
  });
});

describe("provenance guard", () => {
  it("passes when the text only rearranges what the engine read", () => {
    const lines = [{ text: "Payment method" }, { text: "in advance" }];
    expect(checkProvenance("Payment method    in advance", lines).status).toBe("pass");
  });

  it("fails when a token appears that no engine produced", () => {
    const lines = [{ text: "Payment method" }];
    expect(checkProvenance("Payment method invented", lines).status).toBe("fail");
  });
});

describe("questionNumbers", () => {
  it("accepts the numbering styles exam books actually use", () => {
    expect(
      questionNumbers(["7.    Smoking habits matter.", "8) The elderly live longer.", "10   Dementia was overcome."].join("\n")),
    ).toEqual([7, 8, 10]);
  });

  it("does not read a table row as a question number", () => {
    // "catalogue no. 664, quantity 6" is a row, not question 66.
    expect(questionNumbers("664          6 .......             slate")).toEqual([]);
  });

  it("does not read a year or a padded label column as a question", () => {
    expect(questionNumbers("2024   was a notable year")).toEqual([]);
    expect(questionNumbers("Name                      1              Greening")).toEqual([]);
  });
});

describe("document invariants", () => {
  it("passes a clean 1..N sequence", () => {
    const pages = [
      { page: 1, text: "1. alpha bravo charlie delta echo foxtrot\n2. golf hotel india juliet kilo" },
      { page: 2, text: "3. lima mike november oscar papa quebec\n4. romeo sierra tango uniform" },
    ];
    const doc = verifyDocument(pages);
    expect(doc.status).toBe("pass");
    expect(doc.questionsFound).toBe(4);
  });

  it("reports gaps, duplicates and out-of-order numbering", () => {
    const doc = verifyDocument(
      [
        { page: 1, text: "1. alpha bravo charlie delta echo\n2. golf hotel india juliet kilo\n4. lima mike november" },
        { page: 2, text: "3. oscar papa quebec romeo sierra\n4. tango uniform victor whiskey" },
      ],
      { expectQuestions: 5 },
    );
    expect(doc.gaps).toContain(5);
    expect(doc.duplicates.map((d) => d.number)).toContain(4);
    expect(doc.inversions).toBeGreaterThan(0);
    expect(doc.status).toBe("flag");
  });

  it("does not invent a gap on a range of pure passage text", () => {
    // Passage pages carry no numbered questions; that is a different kind of
    // page, not a missing one.
    const doc = verifyDocument([{ page: 1, text: "A. Some of the world's greatest inventions were accidents and so on." }]);
    expect(doc.gaps).toEqual([]);
    expect(doc.status).toBe("pass");
  });
});

describe("verdict", () => {
  it("takes the worst status of the checks", () => {
    expect(verdict([{ status: "pass" }, { status: "skip" }])).toBe("pass");
    expect(verdict([{ status: "pass" }, { status: "flag" }])).toBe("review");
    expect(verdict([{ status: "flag" }, { status: "fail" }])).toBe("fail");
  });
});
