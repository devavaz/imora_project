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

export function renderInstructions(text: string): React.ReactNode {
  if (!text) return null;
  // Whole tokens only, so "NO" doesn't fire inside "NOTES".
  const pattern = new RegExp(`\\b(${INSTRUCTION_PATTERN})\\b`, "g");
  const parts = text.split(pattern);
  return parts.map((part, idx) => {
    if (INSTRUCTION_KEYWORDS.includes(part)) {
      return (
        <strong key={`kw-${idx}`} className="font-bold text-black">
          {part}
        </strong>
      );
    }
    return <React.Fragment key={`tx-${idx}`}>{part}</React.Fragment>;
  });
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
  /\s+(?=(?:In boxes|On lines|Write the correct|Write your answers|Write the appropriate|There are more|You may use|NB\b))/g;

type InstructionBlock =
  | { kind: "text"; text: string }
  | { kind: "example"; text: string }
  | { kind: "legend"; rows: { key: string; text: string }[] };

export function parseInstructionBlocks(text: string): InstructionBlock[] {
  const blocks: InstructionBlock[] = [];
  const lines = text
    .split(/\n+/)
    .flatMap((l) => l.split(OWN_PARAGRAPH))
    .map((l) => l.trim())
    .filter(Boolean);
  for (const line of lines) {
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
