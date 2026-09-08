// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { MARK_ATTR, repaint, tagBlocks, type ProseHighlight } from "./prose-marks";

const colorClass = (c: string) => `hl-${c}`;

function prose(html: string): HTMLElement {
  const el = document.createElement("div");
  el.innerHTML = html;
  document.body.appendChild(el);
  return el;
}

function hl(over: Partial<ProseHighlight>): ProseHighlight {
  return { id: "a", blockId: "0", start: 0, end: 5, color: "yellow", ...over };
}

describe("tagBlocks", () => {
  it("numbers leaf blocks in document order", () => {
    const el = prose("<p>one</p><ul><li>two</li><li>three</li></ul><h3>four</h3>");
    expect(tagBlocks(el).map((b) => b.textContent)).toEqual(["one", "two", "three", "four"]);
  });

  it("counts a loose list item once — the <p> inside it, not both", () => {
    const el = prose("<ul><li><p>only</p></li></ul>");
    const blocks = tagBlocks(el);
    expect(blocks).toHaveLength(1);
    expect(blocks[0].tagName).toBe("P");
  });
});

describe("repaint", () => {
  it("wraps the character range and nothing else", () => {
    const el = prose("<p>Reading is scored out of forty.</p>");
    repaint(el, [hl({ start: 0, end: 7 })], colorClass);
    const mark = el.querySelector("mark")!;
    expect(mark.textContent).toBe("Reading");
    expect(mark.className).toBe("hl-yellow");
    expect(el.textContent).toBe("Reading is scored out of forty.");
  });

  it("paints through inline markup rather than flattening it", () => {
    const el = prose("<p>Audio plays <strong>once only</strong> in the test.</p>");
    repaint(el, [hl({ start: 6, end: 22 })], colorClass);
    expect(el.querySelector("strong")).not.toBeNull();
    expect(
      [...el.querySelectorAll("mark")].map((m) => m.textContent).join(""),
    ).toBe("plays once only ");
  });

  it("keeps one record per block for a selection that crosses two", () => {
    const el = prose("<p>first para</p><p>second para</p>");
    repaint(
      el,
      [
        hl({ id: "g", blockId: "0", start: 6, end: 10 }),
        hl({ id: "g", blockId: "1", start: 0, end: 6 }),
      ],
      colorClass,
    );
    const marks = [...el.querySelectorAll("mark")];
    expect(marks.map((m) => m.textContent)).toEqual(["para", "second"]);
    expect(new Set(marks.map((m) => m.getAttribute(MARK_ATTR)))).toEqual(new Set(["g"]));
  });

  it("recolours an overlap instead of dropping it — last write wins", () => {
    const el = prose("<p>abcdefghij</p>");
    repaint(
      el,
      [
        hl({ id: "one", start: 0, end: 6, color: "yellow" }),
        hl({ id: "two", start: 3, end: 9, color: "teal" }),
      ],
      colorClass,
    );
    expect([...el.querySelectorAll("mark")].map((m) => [m.textContent, m.className])).toEqual([
      ["abc", "hl-yellow"],
      ["defghi", "hl-teal"],
    ]);
  });

  it("marks only the last piece of a noted highlight", () => {
    const el = prose("<p>one <strong>two</strong> three</p>");
    repaint(el, [hl({ start: 0, end: 13, note: "why" })], colorClass);
    const noted = el.querySelectorAll("mark[data-hl-note]");
    expect(el.querySelectorAll("mark").length).toBeGreaterThan(1);
    expect(noted).toHaveLength(1);
    expect(noted[0].textContent).toBe(" three");
  });

  /**
   * The one that matters next to React: a repaint must hand back exactly the
   * DOM it was given, split text nodes merged, or React's own references drift
   * out of step with the document it thinks it rendered.
   */
  it("restores the original DOM when the last highlight goes", () => {
    const el = prose("<p>Audio plays <strong>once only</strong> in the test.</p><p>Then Reading.</p>");
    const before = el.innerHTML;
    repaint(el, [hl({ start: 6, end: 22 }), hl({ id: "b", blockId: "1", start: 0, end: 4 })], colorClass);
    expect(el.querySelectorAll("mark").length).toBeGreaterThan(1);

    repaint(el, [], colorClass);
    el.querySelectorAll("p").forEach((n) => n.removeAttribute("data-hl-block"));
    expect(el.innerHTML).toBe(before);
    const p = el.querySelector("p")!;
    // Merged back, not left as a chain of fragments.
    expect(p.childNodes[0].nodeType).toBe(Node.TEXT_NODE);
    expect((p.childNodes[0] as Text).data).toBe("Audio plays ");
  });

  it("is idempotent — painting twice paints once", () => {
    const el = prose("<p>Reading is scored out of forty.</p>");
    const highlights = [hl({ start: 0, end: 7 })];
    repaint(el, highlights, colorClass);
    const once = el.innerHTML;
    repaint(el, highlights, colorClass);
    expect(el.innerHTML).toBe(once);
  });
});
