"use client";

/**
 * Renders SAT math text. Input is the seed-script ASCII format:
 *   x^2 + 3x - 4 = 0,  sqrt(2x+1),  pi/4,  3/8,  <=, >=, !=
 * Math chunks are detected, converted to LaTeX, and typeset via KaTeX.
 * Plain English (e.g. "If" / "find the value of") flows as regular text.
 */

import "katex/dist/katex.min.css";
import katex from "katex";
import { useMemo } from "react";

/* ───────────────────────── ASCII → LaTeX preprocessor ──────────────────────
   Keep ordering: handle multi-char operators before single-char ones, and
   greek/functions before generic word boundaries.
*/
const GREEK = ["pi", "theta", "phi", "alpha", "beta", "gamma", "delta", "lambda", "mu", "sigma", "omega"];
const FUNCS = ["sqrt", "sin", "cos", "tan", "csc", "sec", "cot", "log", "ln", "exp"];

function asciiToLatex(input: string): string {
  let s = input;

  // Comparators
  s = s.replace(/<=/g, "\\le ").replace(/>=/g, "\\ge ").replace(/!=/g, "\\ne ");

  // Functions: sqrt(...) → \sqrt{...}, sin(...) → \sin(...), etc.
  // For sqrt only we swap to \sqrt{}; the rest just get a leading backslash so
  // KaTeX renders them upright instead of italicised.
  s = s.replace(/\bsqrt\s*\(([^()]*(?:\([^()]*\)[^()]*)*)\)/g, "\\sqrt{$1}");
  for (const fn of FUNCS) {
    if (fn === "sqrt") continue;
    const re = new RegExp(`\\b${fn}\\b`, "g");
    s = s.replace(re, `\\${fn}`);
  }

  // Greek letters
  for (const g of GREEK) {
    const re = new RegExp(`\\b${g}\\b`, "g");
    s = s.replace(re, `\\${g} `);
  }

  // Exponents — turn `x^2` / `x^10` / `x^(n+1)` into `x^{...}`
  s = s.replace(/\^\(([^()]+)\)/g, "^{$1}");
  s = s.replace(/\^([A-Za-z0-9]+)/g, "^{$1}");

  // Subscripts (a_1, x_n)
  s = s.replace(/_\(([^()]+)\)/g, "_{$1}");
  s = s.replace(/_([A-Za-z0-9])/g, "_{$1}");

  // Implicit fractions: numeric "a/b" → \frac{a}{b}, but only when both sides
  // are pure numeric tokens so we don't mangle "and/or" or unit URLs.
  s = s.replace(/(?<![\w/])(\d+)\s*\/\s*(\d+)(?!\w)/g, "\\frac{$1}{$2}");

  // Multiplication '*' between math operands → \cdot
  s = s.replace(/(?<=[\w)\}])\s*\*\s*(?=[\w(\\])/g, "\\cdot ");

  return s;
}

/* ─────────────────────────── Math span detection ───────────────────────────
   A "math span" is a contiguous substring that contains math signals:
   operators, exponents, sqrt, greek, comparators, equals, function calls.
   We split the input by sentence-y boundaries (whitespace + punctuation),
   then group adjacent "math-y" tokens into one span so e.g. `3x + 7 = 22`
   stays atomic.
*/

const MATH_SIGNAL = /[\^\\=<>≤≥]|sqrt\s*\(|\b(?:pi|theta|phi|alpha|beta|gamma|delta|sin|cos|tan|log|ln)\b|\d+\s*\/\s*\d+|[A-Za-z]\^|\([^()]*[+\-*/=][^()]*\)|\b[a-zA-Z]\s*[=+\-*/]\s*[a-zA-Z0-9]/;

/** Loose check: does this token look like part of a math expression? */
function looksMathy(token: string): boolean {
  if (!token.trim()) return false;
  if (MATH_SIGNAL.test(token)) return true;
  // Pure operator / number / single variable
  if (/^[+\-*/=<>(){}|]$/.test(token)) return true;
  if (/^-?\d+(?:\.\d+)?$/.test(token)) return false; // bare numbers — let them flow as text
  if (/^[a-zA-Z](?:\^.*)?$/.test(token)) return false; // bare letter — let it flow
  return false;
}

interface Segment {
  type: "text" | "math";
  value: string;
}

function segment(input: string): Segment[] {
  if (!input) return [];

  // Tokenize: keep whitespace as separators, words/numbers/operators as tokens.
  const re = /(\s+|[+\-*/^=<>(){}|]|[A-Za-z][A-Za-z_]*|\d+(?:\.\d+)?|[^\s])/g;
  const tokens: string[] = input.match(re) ?? [];

  const segments: Segment[] = [];
  let buffer = "";
  let mode: "text" | "math" = "text";

  // First pass: classify each non-whitespace token; whitespace inherits.
  type Tagged = { tok: string; ws: boolean; mathy: boolean };
  const tagged: Tagged[] = tokens.map((tok) => ({
    tok,
    ws: /^\s+$/.test(tok),
    mathy: looksMathy(tok),
  }));

  // Second pass: a token is "in a math span" if it's mathy OR sandwiched
  // between two mathy tokens (with at most whitespace/punctuation between).
  // This catches `3x + 7 = 22` where `3x` and `7` and `22` aren't individually
  // signal-strong but the `+` and `=` are.
  for (let i = 0; i < tagged.length; i++) {
    if (tagged[i].mathy) continue;
    if (tagged[i].ws) continue;
    // Look back for nearest non-ws math, look forward similarly.
    let back: Tagged | undefined;
    for (let j = i - 1; j >= 0; j--) {
      if (tagged[j].ws) continue;
      back = tagged[j];
      break;
    }
    let fwd: Tagged | undefined;
    for (let j = i + 1; j < tagged.length; j++) {
      if (tagged[j].ws) continue;
      fwd = tagged[j];
      break;
    }
    if (back?.mathy && fwd?.mathy) {
      tagged[i].mathy = true;
    }
  }

  function flush() {
    if (!buffer) return;
    segments.push({ type: mode, value: buffer });
    buffer = "";
  }

  for (const { tok, ws, mathy } of tagged) {
    const newMode: "text" | "math" = mathy ? "math" : ws ? mode : "text";
    if (newMode !== mode && buffer) {
      flush();
    }
    mode = newMode;
    buffer += tok;
  }
  flush();

  // Trim leading/trailing whitespace off math chunks back into the surrounding
  // text segments so KaTeX gets clean input.
  const cleaned: Segment[] = [];
  for (const seg of segments) {
    if (seg.type === "math") {
      const m = seg.value.match(/^(\s*)([\s\S]*?)(\s*)$/);
      if (m) {
        const [, lead, body, trail] = m;
        if (lead) {
          if (cleaned.length && cleaned[cleaned.length - 1].type === "text") {
            cleaned[cleaned.length - 1].value += lead;
          } else {
            cleaned.push({ type: "text", value: lead });
          }
        }
        if (body) cleaned.push({ type: "math", value: body });
        if (trail) cleaned.push({ type: "text", value: trail });
        continue;
      }
    }
    cleaned.push(seg);
  }

  return cleaned;
}

interface MathTextProps {
  children: string;
  /** Wrap KaTeX output in display mode (centered block) instead of inline. */
  display?: boolean;
  className?: string;
}

export default function MathText({ children, display = false, className }: MathTextProps) {
  const html = useMemo(() => {
    const segs = segment(children ?? "");
    return segs
      .map((seg) => {
        if (seg.type === "text") {
          return escapeHtml(seg.value);
        }
        try {
          return katex.renderToString(asciiToLatex(seg.value), {
            throwOnError: false,
            displayMode: display,
            output: "html",
            strict: "ignore",
          });
        } catch {
          return escapeHtml(seg.value);
        }
      })
      .join("");
  }, [children, display]);

  return (
    <span
      className={className}
      // KaTeX returns trusted HTML it generated itself; safe to inject.
      dangerouslySetInnerHTML={{ __html: html }}
    />
  );
}

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}
