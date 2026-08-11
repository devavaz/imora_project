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
        <strong key={`kw-${idx}`} className="font-semibold text-slate-900">
          {part}
        </strong>
      );
    }
    return <React.Fragment key={`tx-${idx}`}>{part}</React.Fragment>;
  });
}
