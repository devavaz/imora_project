// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { resolveRange } from "./range-highlights";

function block(html: string): HTMLElement {
  const el = document.createElement("div");
  el.innerHTML = html;
  document.body.appendChild(el);
  return el;
}

describe("resolveRange", () => {
  it("spans inline elements and form controls between the words", () => {
    const el = block("<p>Choose <b>TWO</b> letters, <input /> A to E.</p>");
    const text = el.textContent ?? "";
    const start = text.indexOf("TWO");
    const range = resolveRange(el, { start, end: start + 11, text: "TWO letters" });
    expect(range?.toString()).toBe("TWO letters");
  });

  it("follows the words when text is inserted above them", () => {
    const el = block("<p>The library opens at nine.</p>");
    const stored = { start: 4, end: 11, text: "library" };
    el.insertAdjacentHTML("afterbegin", "<p>Correct answer: B</p>");
    expect(resolveRange(el, stored)?.toString()).toBe("library");
  });

  it("picks the occurrence nearest the stored offset, not the first", () => {
    const el = block("<p>the cat and the dog and the bird</p>");
    const stored = { start: 12, end: 15, text: "the" };
    el.insertAdjacentHTML("afterbegin", "<span>x</span>");
    const range = resolveRange(el, stored);
    expect(range?.startOffset).toBe(12);
    expect(range?.toString()).toBe("the");
  });

  it("returns null once the words are gone", () => {
    const el = block("<p>Section 2</p>");
    expect(resolveRange(el, { start: 0, end: 7, text: "Section" })).not.toBeNull();
    el.innerHTML = "<p>Part two</p>";
    expect(resolveRange(el, { start: 0, end: 7, text: "Section" })).toBeNull();
  });
});
