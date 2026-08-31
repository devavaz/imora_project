import { describe, expect, it } from "vitest";
import { reconcile, unmatched } from "./reconcile.mjs";

const line = (text, x, y, w, h = 40, conf = 0.95) => ({ text, x, y, w, h, conf });

const BODY = "Water was significant to early telegraph repeater stations on the continent.";

describe("reconcile", () => {
  it("restores a question number the winning engine dropped", () => {
    // Measured on a degraded scan: Vision read every question perfectly but
    // skipped the bracketed numerals; Tesseract caught them all.
    const primary = [line(BODY, 359, 1670, 1540)];
    const secondary = [line(`31) ${BODY}`, 260, 1655, 1640)];
    const { lines, repairs } = reconcile(primary, secondary);
    expect(lines[0].text).toBe(`31. ${BODY}`);
    expect(repairs).toHaveLength(1);
    expect(repairs[0].marker).toBe("31");
  });

  it("restores a paragraph label the same way", () => {
    const primary = [line("Some of the world's greatest inventions were accidents.", 359, 400, 1500)];
    const secondary = [line("A. Some of the world's greatest inventions were accidents.", 300, 398, 1560)];
    expect(reconcile(primary, secondary).lines[0].text).toMatch(/^A\. Some/);
  });

  it("does not promote a stray capital onto a continuation line", () => {
    // Observed on Cambridge 7 p72: the second engine offered a marginal "U"
    // in front of a line continuing mid-sentence, and it was prepended as a
    // paragraph label.
    const primary = [line("provides strong backing for Greenberg's view.", 1182, 1431, 790)];
    const secondary = [line("U provides strong backing for Greenberg's view.", 1120, 1428, 850)];
    expect(reconcile(primary, secondary).repairs).toHaveLength(0);
  });

  it("does not double up a marker the winner already has", () => {
    const primary = [line(`31. ${BODY}`, 300, 1670, 1600)];
    const secondary = [line(`31) ${BODY}`, 260, 1655, 1640)];
    expect(reconcile(primary, secondary).repairs).toHaveLength(0);
  });

  it("does not add a marker the winner already read as its own line", () => {
    // Vision emits a numeral it recognised as a separate line in the same row;
    // the row grouper joins them, so prepending would duplicate it.
    const primary = [line("30", 268, 1564, 58), line("Morse was a famous inventor.", 364, 1545, 1200)];
    const secondary = [line("30 Morse was a famous inventor.", 265, 1550, 1300)];
    expect(reconcile(primary, secondary).repairs).toHaveLength(0);
  });

  it("ignores a marker that sits to the right of the text", () => {
    const primary = [line(BODY, 100, 1670, 1000)];
    const secondary = [line(`31) ${BODY}`, 400, 1670, 1000)];
    expect(reconcile(primary, secondary).repairs).toHaveLength(0);
  });

  it("ignores a candidate on a different line of the page", () => {
    const primary = [line(BODY, 359, 1670, 1540)];
    const secondary = [line(`31) ${BODY}`, 260, 400, 1640)];
    expect(reconcile(primary, secondary).repairs).toHaveLength(0);
  });

  it("ignores a candidate whose body does not match", () => {
    const primary = [line(BODY, 359, 1670, 1540)];
    const secondary = [line("31) something else entirely different words", 260, 1655, 1640)];
    expect(reconcile(primary, secondary).repairs).toHaveLength(0);
  });

  it("rejects a low-confidence marker", () => {
    const primary = [line(BODY, 359, 1670, 1540)];
    const secondary = [line(`31) ${BODY}`, 260, 1655, 1640, 40, 0.2)];
    expect(reconcile(primary, secondary).repairs).toHaveLength(0);
  });

  it("rejects a number too large to be a question or label", () => {
    const primary = [line(BODY, 359, 1670, 1540)];
    const secondary = [line(`87) ${BODY}`, 260, 1655, 1640)];
    expect(reconcile(primary, secondary, { maxMarker: 60 }).repairs).toHaveLength(0);
  });

  it("never repairs an excluded line", () => {
    // A folio beside a running head has the same geometry as a question number
    // beside its question; this is what stopped "18 IELTSMaterial.com" becoming
    // question 8.
    const primary = [line("IELTSMaterial.com", 300, 60, 400)];
    const secondary = [line("18 IELTSMaterial.com", 200, 58, 500)];
    const { repairs } = reconcile(primary, secondary, { exclude: (l) => l.text.includes("IELTSMaterial") });
    expect(repairs).toHaveLength(0);
  });

  it("is a no-op without a second engine", () => {
    const primary = [line(BODY, 359, 1670, 1540)];
    expect(reconcile(primary, null).lines).toBe(primary);
    expect(reconcile(primary, []).repairs).toEqual([]);
  });
});

describe("unmatched", () => {
  it("reports second-engine lines the winner has no geometry for", () => {
    const primary = [line(BODY, 359, 1670, 1540)];
    const secondary = [line(BODY, 359, 1670, 1540), line("Questions 33-40", 292, 2019, 400)];
    expect(unmatched(primary, secondary).map((u) => u.text)).toEqual(["Questions 33-40"]);
  });

  it("does not report junk as missing content", () => {
    const primary = [line(BODY, 359, 1670, 1540)];
    const secondary = [line("wwwwwwwwwwww", 100, 2500, 400, 40, 0.3)];
    expect(unmatched(primary, secondary)).toEqual([]);
  });
});
