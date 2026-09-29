import { describe, expect, it } from "vitest";
import testData from "@/data/cambridge/books/succeed-ielts-9/test-6.json";
import { splitBodyIntoBlocks } from "./passage-body-blocks";

describe("reading passage line breaks", () => {
  it("keeps editor list items on separate lines while joining ordinary soft wraps", () => {
    const paragraphs = testData.reading.flatMap((passage) => passage.paragraphs);
    const numbered = paragraphs.find((paragraph) => paragraph.text.includes("**1**. undertake"));
    const bulleted = paragraphs.find((paragraph) => paragraph.text.includes("\n- is not fearful"));

    expect(numbered).toBeDefined();
    expect(bulleted).toBeDefined();
    expect(splitBodyIntoBlocks(numbered!.text)[0]).toContain("\n**1**. undertake");
    expect(splitBodyIntoBlocks(numbered!.text)[0]).toContain("\n**4**. work together");
    expect(splitBodyIntoBlocks(bulleted!.text)[0]).toContain("\n- is not fearful");
    expect(splitBodyIntoBlocks(bulleted!.text)[0]).toContain("\n- has courage enough");
    expect(splitBodyIntoBlocks("A sentence broken\nby OCR wraps.")).toEqual([
      "A sentence broken by OCR wraps.",
    ]);
  });
});
