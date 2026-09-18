/**
 * The one piece of structure in a career-map answer: the bare URL.
 *
 * "Where are the jobs posted?" names four boards and four studio portals, and
 * the research writes each one the way a citation is written — the name, then
 * the address in brackets. Printed as text that is a dead end: **7,090
 * addresses across 420 jobs**, every one of them something the reader has to
 * select, copy and paste. They are the single most actionable thing on the
 * panel — the page a seventeen-year-old is supposed to *go to* — and they
 * were the one thing that could not be clicked.
 *
 * Pure and split out of the panel so the corpus can be run through it: a
 * renderer that silently swallows half a sentence is invisible in a
 * screenshot and obvious in a test. Deliberately not a markdown parser — the
 * corpus is plain prose in two languages and the URL is the only structure in
 * it, so it is the only thing recognised here. Anything cleverer would be a
 * dialect the research pipeline does not know it is writing in.
 */

/**
 * Trailing punctuation is never part of the address. A URL is almost always
 * written inside brackets after the name it belongs to — `Hitmarker
 * (https://hitmarker.net), which…` — so the closing bracket and the comma
 * after it have to fall outside the match, and a full stop ending the
 * sentence with it.
 */
const URL_RE = /https?:\/\/[^\s()<>]+[^\s()<>.,;:!?'"»]/g;

export type ProseSegment =
  | { kind: "text"; value: string }
  /** `value` is what to print; `href` is where it goes. */
  | { kind: "link"; value: string; href: string };

/** `https://www.ubisoft.com/en-us/careers/` → `ubisoft.com/en-us/careers`. */
export function shortUrl(url: string): string {
  return url
    .replace(/^https?:\/\//, "")
    .replace(/^www\./, "")
    .replace(/\/$/, "");
}

/**
 * One paragraph, split into the runs of text around its addresses.
 *
 * Every character of the input comes back out in order, which is the property
 * the test holds: an answer must read the same whether or not it happens to
 * cite a job board.
 */
export function splitProse(text: string): ProseSegment[] {
  const out: ProseSegment[] = [];
  let last = 0;
  for (const m of text.matchAll(URL_RE)) {
    const at = m.index;
    if (at > last) out.push({ kind: "text", value: text.slice(last, at) });
    out.push({ kind: "link", value: shortUrl(m[0]), href: m[0] });
    last = at + m[0].length;
  }
  if (last < text.length) out.push({ kind: "text", value: text.slice(last) });
  return out;
}
