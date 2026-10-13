"use client";

import React from "react";

/**
 * Render IELTS instructions with the standard keyword phrases bolded. Mirrors
 * the way the official paper highlights TRUE/FALSE/NOT GIVEN, word limits, and
 * similar instruction markers. Keeps everything as React nodes so React 19
 * doesn't warn about un-keyed children when arrays mix raw strings with
 * <strong> elements.
 */
const INSTRUCTION_KEYWORDS = [
  "TRUE",
  "FALSE",
  "NOT GIVEN",
  "YES",
  "NO",
  "NO MORE THAN THREE WORDS AND/OR A NUMBER",
  "NO MORE THAN THREE WORDS",
  "NO MORE THAN TWO WORDS AND/OR A NUMBER",
  "NO MORE THAN TWO WORDS",
  "NO MORE THAN ONE WORD AND/OR A NUMBER",
  "ONE WORD ONLY",
  "ONE WORD AND/OR A NUMBER",
  "A NUMBER",
  // Answer counts: the paper sets these bold too ("Choose THREE correct
  // answers.", "List TWO things…").
  "TWO",
  "THREE",
  "FOUR",
  "FIVE",
  "SIX",
  "SEVEN",
];

/**
 * Alternation is first-match-wins, and the list above is authored for reading,
 * not for regex precedence — left as-is, "NO" shadows "NO MORE THAN TWO WORDS"
 * and only the first two letters come out bold. Always try the longest phrase.
 */
const INSTRUCTION_PATTERN = INSTRUCTION_KEYWORDS.slice()
  .sort((a, b) => b.length - a.length)
  .map((k) => k.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"))
  .join("|");

/**
 * Words a word-limit phrase is built from. The limit is bolded as ONE phrase
 * whatever its wording — the keyword list above only knew a dozen spellings,
 * so "NO MORE THAN ONE NUMBER" came out as a bold "NO" and plain capitals,
 * and "…THREE WORDS OR A NUMBER" lost its "OR".
 */
const LIMIT_WORD =
  /^(?:NO|MORE|THAN|ONLY|ONE|TWO|THREE|FOUR|FIVE|SIX|A|AN|WORDS?|NUMBERS?|LETTERS?|AND\/OR|AND|OR|FOR|EACH|ANSWER)$/;
/** A caps run is a limit only if it actually names a unit. */
const LIMIT_UNIT = /\b(?:WORDS?|NUMBERS?|LETTERS?)\b/;
/** Maximal runs of capitalised tokens ("NO MORE THAN TWO WORDS AND/OR A NUMBER"). */
const CAPS_RUN = /\b[A-Z]+(?:\/[A-Z]+)?(?:\s+[A-Z]+(?:\/[A-Z]+)?)*\b/g;

function isLimitPhrase(run: string): boolean {
  return LIMIT_UNIT.test(run) && run.split(/\s+/).every((w) => LIMIT_WORD.test(w));
}

function renderKeywords(text: string, keyBase: string): React.ReactNode[] {
  // Whole tokens only, so "NO" doesn't fire inside "NOTES".
  const pattern = new RegExp(`\\b(${INSTRUCTION_PATTERN})\\b`, "g");
  return text.split(pattern).map((part, idx) => {
    if (INSTRUCTION_KEYWORDS.includes(part)) {
      return (
        <strong key={`${keyBase}-kw-${idx}`} className="font-bold text-black">
          {part}
        </strong>
      );
    }
    return <React.Fragment key={`${keyBase}-tx-${idx}`}>{part}</React.Fragment>;
  });
}

export function renderInstructions(text: string): React.ReactNode {
  if (!text) return null;
  const nodes: React.ReactNode[] = [];
  let last = 0;
  for (const m of text.matchAll(CAPS_RUN)) {
    const run = m[0];
    if (!isLimitPhrase(run)) continue;
    const at = m.index ?? 0;
    if (at > last) nodes.push(...renderKeywords(text.slice(last, at), `p${last}`));
    nodes.push(
      <strong key={`limit-${at}`} className="font-bold text-black">
        {run}
      </strong>,
    );
    last = at + run.length;
  }
  if (last < text.length) nodes.push(...renderKeywords(text.slice(last), `p${last}`));
  return nodes;
}

/** "TRUE   if the statement agrees…" — one row of the verdict legend. */
// Anchored on "if" so "NO MORE THAN TWO WORDS…" never reads as a legend row.
const LEGEND_LINE = /^(TRUE|FALSE|NOT GIVEN|YES|NO)\s+(if\b.+)$/;

/**
 * Sentences the paper sets as their own paragraph even when the source text
 * runs them on: "…in Reading Passage 1? In boxes 1–4 on your answer sheet,
 * choose". Split before them so the eye lands on the task, then the how.
 */
const OWN_PARAGRAPH =
  /(?<!\bNB)\s+(?=(?:In boxes|On lines|Write the correct|Write your answers|Write the appropriate|There are more|You may use|NB\b))/g;

/** A line that only repeats the group's own range. */
const RANGE_ECHO = /^Questions?\s+\d+(?:\s*[–—-]\s*\d+)?\.?$/i;

/** "<instruction sentence>. <Short Title>" on one line. */
const TRAILING_TITLE = /^(.*[.?])\s+([A-Z][^.?!]{2,60}\.?)$/;

/** Title case, near enough: most words capitalised ("Art and History in the Sheepmarket"). */
function looksTitleCased(text: string): boolean {
  const words = text.replace(/\.$/, "").split(/\s+/).filter((w) => w.length > 3);
  return words.length > 0 && words.filter((w) => /^[A-Z]/.test(w)).length * 2 > words.length;
}

/** How an instruction sentence opens — a title does not. */
const INSTRUCTION_OPENER =
  /^(?:choose|write|complete|answer|listen|label|match|which|what|who|where|when|why|how|do|does|did|is|are|in|on|you|there|nb|classify|decide|select|tick|circle|look|read|use|for|the following|according)\b/i;

/**
 * The handout's title, when the source left it on the end of the instructions
 * ("Choose the correct letter, A, B or C.\n\nGlobal Design Competition").
 * Printed as running text it read as one more instruction; on the paper it is
 * the bold heading over the questions.
 */
function isHandoutTitle(line: string): boolean {
  const t = line.trim();
  return (
    t.length >= 3 &&
    t.length <= 60 &&
    /^[A-Z0-9'‘“"]/.test(t) &&
    !/[?!:;,]$/.test(t) &&
    !/\.\s/.test(t) &&
    t.split(/\s+/).length <= 8 &&
    !/^example\b/i.test(t) &&
    !INSTRUCTION_OPENER.test(t) &&
    !/\b(?:TRUE|FALSE|NOT GIVEN|YES|NO|WORDS?|NUMBERS?|LETTERS?)\b/.test(t)
  );
}

type InstructionBlock =
  | { kind: "text"; text: string }
  | { kind: "title"; text: string }
  | { kind: "example"; text: string }
  | { kind: "legend"; rows: { key: string; text: string }[] };

function parseInstructionBlocks(text: string): InstructionBlock[] {
  const blocks: InstructionBlock[] = [];
  const lines = text
    .split(/\n+/)
    .flatMap((l) => l.split(OWN_PARAGRAPH))
    .map((l) => l.trim())
    .filter(Boolean);
  for (const [index, line] of lines.entries()) {
    // The heading above already says "Questions 16–20".
    if (RANGE_ECHO.test(line)) continue;
    const isLast = index === lines.length - 1;
    if (isLast && blocks.length > 0 && isHandoutTitle(line)) {
      blocks.push({ kind: "title", text: line.replace(/\.$/, "") });
      continue;
    }
    // "…for each answer. Paxton Nature Reserve." — the title rode in on the
    // end of the last instruction sentence.
    const tail = isLast ? TRAILING_TITLE.exec(line) : null;
    if (tail && isHandoutTitle(tail[2]) && looksTitleCased(tail[2])) {
      blocks.push({ kind: "text", text: tail[1] });
      blocks.push({ kind: "title", text: tail[2].replace(/\.$/, "") });
      continue;
    }
    const legend = LEGEND_LINE.exec(line);
    if (legend) {
      const row = { key: legend[1], text: legend[2] };
      const last = blocks[blocks.length - 1];
      if (last?.kind === "legend") last.rows.push(row);
      else blocks.push({ kind: "legend", rows: [row] });
    } else if (/^example(\s+answer)?:?$/i.test(line)) {
      blocks.push({ kind: "example", text: line });
    } else {
      blocks.push({ kind: "text", text: line });
    }
  }
  return blocks;
}

/**
 * The instruction block as the paper lays it out: each sentence group on its
 * own paragraph with air between them, and the TRUE / FALSE / NOT GIVEN key as
 * a two-column legend — verdict bold italic, meaning italic — rather than
 * three run-on lines.
 */
export function InstructionBlocks({
  text,
  className,
}: {
  text: string;
  className?: string;
}) {
  const blocks = parseInstructionBlocks(text);
  return (
    <div className={className}>
      {blocks.map((b, i) => {
        const gap = i === 0 ? undefined : "mt-[14px]";
        if (b.kind === "legend") {
          return (
            <dl
              key={i}
              className={`grid grid-cols-[max-content_1fr] gap-x-[28px] gap-y-[4px] ${gap ?? ""}`}
            >
              {b.rows.map((r) => (
                <React.Fragment key={r.key}>
                  <dt className="font-bold italic">{r.key}</dt>
                  <dd className="italic">{r.text}</dd>
                </React.Fragment>
              ))}
            </dl>
          );
        }
        if (b.kind === "title") {
          return (
            <p key={i} className="mt-[20px] text-[17px] font-bold">
              {b.text}
            </p>
          );
        }
        if (b.kind === "example") {
          return (
            <p key={i} className={`font-bold ${gap ?? ""}`}>
              {b.text}
            </p>
          );
        }
        return (
          <p key={i} className={gap}>
            {renderInstructions(b.text)}
          </p>
        );
      })}
    </div>
  );
}
