import { describe, expect, it } from "vitest";
import { findChrome, isChrome, layoutPage, rows } from "./layout.mjs";

const W = 1000;
const H = 1400;

const line = (text, x, y, w, h = 20, conf = 1) => ({ text, x, y, w, h, conf });
const page = (lines, over = {}) => ({ page: 1, width: W, height: H, lines, ...over });

/** Sixteen full-width lines per side with a 100px gutter — real two-column prose. */
function twoColumnLines(prefix = "") {
  const out = [];
  for (let i = 0; i < 16; i++) {
    out.push(line(`${prefix}left ${i} and some running body copy`, 50, 200 + i * 30, 400));
    out.push(line(`${prefix}right ${i} and some running body copy`, 550, 200 + i * 30, 400));
  }
  return out;
}

describe("column detection", () => {
  it("reads two-column prose down one column and then the other", () => {
    const { text, columns } = layoutPage(page(twoColumnLines()), new Set());
    expect(columns.length).toBe(1);
    const order = text.split("\n").map((l) => l.trim());
    expect(order.slice(0, 16).every((l) => l.startsWith("left"))).toBe(true);
    expect(order.slice(16).every((l) => l.startsWith("right"))).toBe(true);
  });

  it("does not split a single-column page", () => {
    const lines = Array.from({ length: 15 }, (_, i) =>
      line(`body line ${i} of a single column page`, 50, 200 + i * 30, 900),
    );
    expect(layoutPage(page(lines), new Set()).columns).toEqual([]);
  });

  it("splits columns despite a title and footnotes that span them", () => {
    // Cambridge 7 sets its reading passages in two columns under a full-width
    // title, over full-width footnotes, with a piracy watermark stamped across
    // the foot of every page. Any one of those crosses the gutter; treating a
    // crosser as proof that no gutter exists left every passage in the book
    // interleaved line by line.
    const lines = [
      line("Population movements and genetics", 60, 60, 700),
      ...twoColumnLines(),
      line("1 New World: the American continent, as opposed to the Old World", 60, 700, 890),
      line("2 modern Native American: descended from groups native to America", 60, 740, 880),
    ];
    const { text, columns } = layoutPage(page(lines), new Set());
    expect(columns).toHaveLength(1);
    expect(columns[0].spanning).toBe(3);
    const out = text.split("\n").map((l) => l.trim());
    expect(out[0]).toBe("Population movements and genetics");
    expect(out.slice(1, 17).every((l) => l.startsWith("left"))).toBe(true);
    expect(out.slice(17, 33).every((l) => l.startsWith("right"))).toBe(true);
    expect(out[33]).toMatch(/^1 New World/);
  });

  it("still refuses to split a long form, however many rows it has", () => {
    // Row count alone will not save a form — a twelve-row table clears the
    // line-count bar as easily as a column does. What separates them is that
    // table cells do not fill their band, and that is the guard under test.
    const rows = Array.from({ length: 12 }, (_, i) => [
      line(`Label ${i}`, 50, 300 + i * 40, 150),
      line(`${i}`, 600, 300 + i * 40, 40),
    ]).flat();
    const lines = [line("MEGEQUIP CUSTOMER DETAILS", 200, 250, 700), ...rows];
    const { text, columns } = layoutPage(page(lines), new Set());
    expect(columns).toEqual([]);
    expect(text).toMatch(/Label 0\s+0/);
    expect(text).toMatch(/Label 11\s+11/);
  });

  it("keeps a spanning heading above the columns it introduces", () => {
    const lines = [line("READING PASSAGE 1 heading", 50, 60, 900), ...twoColumnLines()];
    const { text } = layoutPage(page(lines), new Set());
    const out = text.split("\n").map((l) => l.trim());
    expect(out[0]).toBe("READING PASSAGE 1 heading");
    expect(out[1]).toMatch(/^left 0/);
  });

  it("refuses to split a form, keeping each label with its answer", () => {
    // The failure this guards: a label/value gap passes the no-crosser test as
    // readily as a column gutter does, and splitting on it files every label
    // above every answer.
    const labels = ["Name", "Address", "Delivery address", "Payment method", "Reason"];
    const values = ["Greening", "York Terrace", "5 York Road", "in advance", "within city"];
    const lines = labels.flatMap((l, i) => [
      line(l, 50, 300 + i * 60, 150),
      line(values[i], 400, 300 + i * 60, 200),
    ]);
    const { text, columns } = layoutPage(page(lines), new Set());
    expect(columns).toEqual([]);
    for (let i = 0; i < labels.length; i++) {
      expect(text).toMatch(new RegExp(`${labels[i]}\\s+${values[i]}`));
    }
  });

  it("ignores a narrow gap that is not a real gutter", () => {
    const lines = Array.from({ length: 16 }, (_, i) => [
      line(`left ${i} body copy here`, 50, 200 + i * 30, 460),
      line(`right ${i} body copy here`, 520, 200 + i * 30, 430),
    ]).flat();
    // 10px of whitespace is word spacing, not a column boundary.
    expect(layoutPage(page(lines), new Set()).columns).toEqual([]);
  });
});

describe("row grouping", () => {
  it("groups lines sharing a vertical centre and orders them left to right", () => {
    const grouped = rows([
      line("right", 400, 100, 100),
      line("left", 50, 102, 100),
      line("below", 50, 200, 100),
    ]);
    expect(grouped.length).toBe(2);
    expect(grouped[0].lines.map((l) => l.text)).toEqual(["left", "right"]);
  });
});

describe("page chrome", () => {
  const withHead = (n) =>
    page(
      [
        line("IELTSMaterial.com", 50, 30, 200),
        line(String(n), 900, 30, 40),
        line(`body of page ${n} carrying the real content`, 50, 400, 800),
      ],
      { page: n },
    );

  it("finds a running head that repeats across pages", () => {
    const chrome = findChrome([1, 2, 3, 4, 5].map(withHead));
    expect(chrome.size).toBeGreaterThan(0);
    expect(isChrome(line("IELTSMaterial.com", 50, 30, 200), withHead(1), chrome)).toBe(true);
  });

  it("drops the running head and folio but keeps the body", () => {
    const chrome = findChrome([1, 2, 3, 4, 5].map(withHead));
    const { text } = layoutPage(withHead(3), chrome);
    expect(text).not.toMatch(/IELTSMaterial/);
    expect(text).toMatch(/body of page 3/);
  });

  it("never treats mid-page text as chrome, however often it repeats", () => {
    const pages = [1, 2, 3, 4, 5].map((n) =>
      page([line("Questions 1-13", 50, 700, 300)], { page: n }),
    );
    const chrome = findChrome(pages);
    expect(isChrome(line("Questions 1-13", 50, 700, 300), pages[0], chrome)).toBe(false);
  });

  it("returns no chrome for a run too short to establish repetition", () => {
    expect(findChrome([withHead(1), withHead(2)]).size).toBe(0);
  });
});

describe("junk filtering", () => {
  it("drops decoration read as words but keeps a bare answer number", () => {
    const lines = [
      line("Name", 50, 300, 150),
      line("1", 400, 300, 20, 20, 0.3),
      line("[wWWwwwwwwwwwwwwwwwww", 50, 360, 700, 20, 0.3),
      line("Address", 50, 420, 150),
    ];
    const { text, dropped } = layoutPage(page(lines), new Set());
    expect(text).toMatch(/Name\s+1/);
    expect(dropped.map((d) => d.text)).toContain("[wWWwwwwwwwwwwwwwwwww");
  });
});

describe("degenerate input", () => {
  it("handles an empty page", () => {
    expect(layoutPage(page([]), new Set()).text).toBe("");
  });

  it("handles a single line", () => {
    expect(layoutPage(page([line("only", 50, 50, 100)]), new Set()).text).toBe("only");
  });
});
