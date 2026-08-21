// Generated lessons sometimes end with the model's own report on the task
// ("### Summary of Work Done — Adopted the EXAM-MOMENT structural hook…").
// It is not lesson content, but it renders as prose in the lesson shell, so it
// gets stripped at every point a body is written: generation, fact-check and
// seed.

// Headings that mark the start of a trailing commentary block.
const META_HEADING =
  /^\s{0,3}(#{1,6}|\*\*)\s*(summary of (the )?work(\s+done)?|work done|what (i|we) (did|changed|wrote)|changes made|self[- ]?(check|assessment|review)|compliance (check|notes?|summary)|verification (notes?|summary)|(implementation|generation|author(ing)?|writing) notes?|notes? (on|about) (the )?(implementation|generation|lesson|output)|deliverables?)\b/i;

// A thematic break directly above the heading belongs to the block too.
const RULE = /^\s{0,3}(-{3,}|\*{3,}|_{3,})\s*$/;

/**
 * Drop a trailing generator-commentary section from a lesson body.
 * Only touches the tail: the block must reach the end of the file, so a real
 * lesson heading that happens to match is left alone.
 * @param {string} body
 * @returns {string}
 */
export function stripMetaCommentary(body) {
  const lines = body.split("\n");
  for (let i = 0; i < lines.length; i++) {
    if (!META_HEADING.test(lines[i])) continue;
    // Everything after the heading must be list items, prose or blanks — no
    // further heading and no lesson component, or this is real content.
    const rest = lines.slice(i + 1);
    if (rest.some((l) => /^\s{0,3}#{1,6}\s/.test(l) || /<[A-Z][A-Za-z]*[\s/>]/.test(l))) continue;
    let cut = i;
    while (cut > 0 && lines[cut - 1].trim() === "") cut--;
    if (cut > 0 && RULE.test(lines[cut - 1])) {
      cut--;
      while (cut > 0 && lines[cut - 1].trim() === "") cut--;
    }
    return `${lines.slice(0, cut).join("\n").trimEnd()}\n`;
  }
  return body;
}

// Research briefs are written in academic markdown, so models happily copy LaTeX
// into a lesson ("$d = 0.50\\text{--}0.80$"). MDX parses `{` as the start of a JS
// expression, so a stray \\text{--} breaks the whole lesson page at render time —
// and even when it survives, the reader sees raw markup. Convert it to plain text.
const MATH_SPAN = /\$\$?([^$\n]{1,300}?)\$\$?/g;

const SYMBOLS = [
  [/\\text\{--\}|\\text\{-\}|\\textendash|--/g, "–"],
  [/\\approx/g, "≈"],
  [/\\times/g, "×"],
  [/\\pm/g, "±"],
  [/\\leq/g, "≤"],
  [/\\geq/g, "≥"],
  [/\\text\{([^{}]*)\}/g, "$1"],
  [/\\mathrm\{([^{}]*)\}/g, "$1"],
  [/\\[a-zA-Z]+/g, ""],
  [/[{}]/g, ""],
];

/** Flatten LaTeX inside a generated lesson body to plain readable text. */
export function stripMath(body) {
  return body.replace(MATH_SPAN, (whole, inner) => {
    // Only touch spans that actually look like maths — never "$500 … $700".
    // Either LaTeX markup, or a bare statistic like "d = 0.50" / "g > 0.70".
    if (!/[\\^_]/.test(inner) && !/^[a-zA-Z]\s*[=<>≈]/.test(inner.trim())) return whole;
    let out = inner;
    for (const [re, to] of SYMBOLS) out = out.replace(re, to);
    return out.replace(/\s{2,}/g, " ").trim();
  });
}

// A model writing a process or a mapping reaches for ASCII arrows: "so'z <-> obraz".
// MDX reads `<-` as the start of a tag and refuses to compile the whole lesson —
// one arrow in one table cell takes the page down. Typographic arrows are both
// safe and better looking, so normalise them on every write path.
const ARROWS = [
  [/<-{1,2}>/g, "↔"],
  [/<-{1,2}(?=[\s|)])/g, "←"],
  [/-{1,2}>/g, "→"],
];

/** Turn ASCII arrows into real arrow characters (`<-` would start an MDX tag). */
export function stripArrows(body) {
  let out = body;
  for (const [re, to] of ARROWS) out = out.replace(re, to);
  return out;
}

/** Every write path (generate, fact-check, seed) runs a body through this. */
export function cleanLessonBody(body) {
  return stripArrows(stripMath(stripMetaCommentary(body)));
}
