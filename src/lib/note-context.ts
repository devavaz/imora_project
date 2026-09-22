/**
 * Helpers for IELTS note/form completion handouts.
 *
 * Many Cambridge extracts flatten paper notes into "Section: bullet text 1_____ …"
 * instead of a section header plus `•` rows. On the computer-delivered player that
 * reads as a jagged wall of mid-line answer boxes. These helpers restore the
 * paper shape without requiring every JSON file to be re-authored.
 */

const BLANK_RE = /(?:£\s*)?(?:\((\d+)\)|(\d+))?\.?\s*(?:£|\$)?\s*(?:_{3,}|\.{3,}|…+)/;

export function lineHasAnswerBlank(text: string): boolean {
  return BLANK_RE.test(text);
}

function stripBlanks(text: string): string {
  return text.replace(new RegExp(BLANK_RE.source, "g"), " ").replace(/\s+/g, " ").trim();
}

/** Longest lead-in (in characters) that still earns its own aligned column. */
export const MAX_LEAD_IN = 8;

/**
 * Text sitting between the label and the gap — the "a" in "Heard about: a 5_____"
 * or the "in the" in "Meeting place: in the 8_____".
 *
 * The two-column form grid only lines the answer boxes up when the gap starts
 * the value; a lead-in word pushes that row's box right and the column goes
 * ragged. Splitting the lead-in out lets it have its own track so every box in
 * a block starts at the same x. Returns "" when the gap comes first.
 */
export function formFieldLeadIn(rest: string): string {
  const m = new RegExp(BLANK_RE.source).exec(rest);
  return m ? rest.slice(0, m.index).trim() : "";
}

/**
 * True when "Label: rest" is a short form field (Name: 1_____) rather than a
 * flattened note bullet (Beach: making sure the beach does not have 1_____ on it).
 */
export function isShortFormFieldRest(rest: string): boolean {
  if (!lineHasAnswerBlank(rest)) return false;
  const without = stripBlanks(rest);
  if (without.length <= 12) return true;
  // Short crumbs after the gap ("13th", "evenings") still count as form fields.
  if (without.length <= 23 && !/\b(the|and|with|for|to|of|on|in|a|an|by|from)\b/i.test(without)) {
    return true;
  }
  return false;
}

type ParsedLine =
  | { kind: "empty" }
  | { kind: "keep"; text: string }
  | { kind: "promote"; label: string; rest: string };

function parseLine(line: string): ParsedLine {
  const trimmed = line.trim();
  if (!trimmed) return { kind: "empty" };

  const indent = line.match(/^(\s*)/)?.[1] ?? "";

  // Main `•` bullets / numbered list markers — preserve original indent so
  // ContextBlock can distinguish top-level numbers from sub-item numbers.
  if (/^[•●○▪◦]\s+/.test(trimmed) || /^\d+[.)]\s+/.test(trimmed)) {
    return { kind: "keep", text: indent + trimmed };
  }

  // Nested dash rows MUST keep a ≥2-space indent. ContextBlock only treats a
  // line as a sub-bullet when `indent >= 2`; trimming here used to turn
  // `  – cooking indoors` into a top-level `•` after normalize.
  if (/^[-–—]\s+/.test(trimmed) && !/^[-–—]{2,}/.test(trimmed)) {
    const body = trimmed.replace(/^[-–—]\s+/, "");
    return { kind: "keep", text: `  – ${body}` };
  }

  // Prefer em-dash splits when present so
  // "Weather — Best month to go: 7_____" becomes Weather + bullet, not a
  // short form field on the whole left side of the colon.
  const m =
    trimmed.match(/^([^—–\n]{1,48}?)\s*[—–]\s+(.+)$/) ??
    trimmed.match(/^([^:]{1,48}):\s+(.+)$/);
  if (!m) return { kind: "keep", text: indent + trimmed };

  const label = m[1].trim();
  const rest = m[2].trim();
  if (!label || !rest) return { kind: "keep", text: indent + trimmed };

  // "Level: Advanced" / bare metadata without a gap — keep as a field line.
  if (!lineHasAnswerBlank(rest)) {
    return { kind: "keep", text: indent + trimmed };
  }

  if (isShortFormFieldRest(rest)) {
    return { kind: "keep", text: indent + trimmed };
  }

  // Substantial note phrase with an embedded gap → section header + bullet.
  if (stripBlanks(rest).length >= 8 || lineHasAnswerBlank(rest)) {
    return { kind: "promote", label, rest };
  }

  return { kind: "keep", text: indent + trimmed };
}

/**
 * Rewrite flattened "Label: note phrase 1_____ …" lines into:
 *
 *   Label
 *   • note phrase 1_____ …
 *
 * Also splits a leading "Title — Subtitle" handout line into two headers.
 * Short form fields (Arrival date: 1_____) are left unchanged.
 */
export function normalizeFlattenedNoteContext(context: string): string {
  let text = context.replace(/\r\n/g, "\n");

  // "Buckworth Conservation Group — Regular activities" → two headers.
  text = text.replace(
    /^([^\n—–]{4,80}?)\s*[—–]\s*([^\n]{2,60})\n/,
    (full, title: string, subtitle: string) => {
      if (lineHasAnswerBlank(full)) return full;
      return `${title.trim()}\n\n${subtitle.trim()}\n`;
    },
  );

  const lines = text.split("\n");
  const parsed = lines.map(parseLine);
  const out: string[] = [];
  let lastLabel: string | null = null;

  for (const p of parsed) {
    if (p.kind === "empty") {
      // Keep a single blank line between blocks; reset section tracking so a
      // later repeat of the same label still reprints the header if needed.
      if (out.length > 0 && out[out.length - 1] !== "") out.push("");
      lastLabel = null;
      continue;
    }
    if (p.kind === "keep") {
      out.push(p.text);
      lastLabel = null;
      continue;
    }
    if (p.label !== lastLabel) {
      out.push(p.label);
      lastLabel = p.label;
    }
    out.push(`• ${p.rest}`);
  }

  // Trim trailing blank lines introduced by the empty-line collapse.
  while (out.length > 0 && out[out.length - 1] === "") out.pop();
  return out.join("\n");
}

/* ────────────────────────── Form handouts ──────────────────────────── */

/**
 * A row of a "Complete the form below" handout. On paper these print as two
 * columns — a label column and a value column — with wrapped values continuing
 * under the value column, never back at the left margin.
 */
export type FormRow =
  | { kind: "title"; text: string }
  | { kind: "header"; text: string }
  /** A paper form's left-hand group label. Its following rows occupy the value
   * column until another section begins (for example, "Flight information"). */
  | { kind: "section"; text: string }
  /** A labelled full-width row before grouped sections. Keeping the label
   * separate preserves editor-authored emphasis without bolding its value. */
  | { kind: "intro"; label: string; value: string; bold: boolean }
  /** `bullet` is set when the value itself opens a bullet list ("Good Points: • …"). */
  | { kind: "field"; label: string; value: string; bullet?: string; nested?: boolean; bold?: boolean }
  /** A wrapped value ("value", under the value column) or a free line inside a
   * section block ("full", across both columns). */
  | { kind: "continuation"; text: string; column: "value" | "full" }
  /** A `•` / `(a)` row inside an otherwise field-shaped form. */
  | { kind: "bullet"; marker: string; text: string }
  | { kind: "gap" };

// "Label:" and "Label?" both head a form row ("Special offer? Yes, from 5_____").
// The punctuation stays on the label because that is what the paper prints.
const FIELD_RE = /^([^:?]{1,40}[:?])[ \t]*(.*)$/;
// ZIM-family extracts bold the label: `**Name:** Cirilla Fionna`.
const BOLD_FIELD_RE = /^\*\*\s*([^*]{1,40}[:?])\s*\*\*[ \t]*(.*)$/;
const BULLET_RE = /^([•●○▪◦]|[-–—]|\([a-z]\)|\d+[.)])\s+(.*)$/;

/**
 * Parse a form-shaped context into label/value rows, or `null` when the context
 * is not really a form (tables, bulleted notes, mostly-prose handouts).
 *
 * Lines that are not `Label: value` attach to the preceding field as value
 * continuations ("4_____ Street" under "Place:"), unless they sit after a blank
 * line and introduce more fields — those are section headers.
 */
export function parseFormContext(context: string): FormRow[] | null {
  const lines = context.replace(/\r\n/g, "\n").split("\n");
  // Pipe rows are a table; ContextBlock's table branch owns those.
  if (lines.some((l) => l.includes("|"))) return null;

  type Raw =
    | { kind: "gap" }
    /** `bullet` is set when the value itself opens a bullet list ("Good Points: • …"). */
  | { kind: "field"; label: string; value: string; bullet?: string; bold: boolean }
    | { kind: "bullet"; marker: string; text: string }
    | { kind: "other"; text: string; indented: boolean };
  const raw: Raw[] = lines.map((line) => {
    const trimmed = line.trim();
    if (!trimmed) return { kind: "gap" };
    const b = BULLET_RE.exec(trimmed);
    if (b) return { kind: "bullet", marker: b[1], text: b[2].trim() };
    const boldMatch = BOLD_FIELD_RE.exec(trimmed);
    const m = boldMatch ?? FIELD_RE.exec(trimmed);
    if (m && !lineHasAnswerBlank(m[1])) {
      const value = m[2].trim();
      const vb = BULLET_RE.exec(value);
      return vb
        ? { kind: "field", label: m[1].trim(), value: vb[2].trim(), bullet: vb[1], bold: Boolean(boldMatch) }
        : { kind: "field", label: m[1].trim(), value, bold: Boolean(boldMatch) };
    }
    const indent = line.match(/^(\s*)/)?.[1]?.length ?? 0;
    return { kind: "other", text: trimmed, indented: indent >= 2 };
  });

  const fields = raw.filter((r) => r.kind === "field").length;
  const bullets = raw.filter((r) => r.kind === "bullet").length;
  const content = raw.filter((r) => r.kind !== "gap").length;
  // A form is carried by its fields. A handful of `Label: phrase` lines adrift
  // in prose is a note, and so is a handout the bullets have taken over — the
  // notes renderer already prints both the way the paper does.
  if (fields < 3 || fields * 3 < content || bullets > fields) return null;

  const firstFieldIdx = raw.findIndex((r) => r.kind === "field");
  const prevIsGap = (i: number): boolean => i === 0 || raw[i - 1].kind === "gap";

  const rows: FormRow[] = [];
  let seenTitle = false;
  let inSection = false;
  // Free lines belong to whatever last opened a block: a field's value column,
  // or the full width under a section head.
  let anchor: "field" | "header" = "header";
  raw.forEach((r, i) => {
    if (r.kind === "gap") {
      if (rows.length > 0 && rows[rows.length - 1].kind !== "gap") {
        rows.push({ kind: "gap" });
      }
      inSection = false;
      return;
    }
    if (r.kind === "field") {
      // In the source markup, a bold label with no value denotes the tall
      // left-hand label for a group of rows, not an empty ordinary field.
      // This convention is already preserved by the admin context editor.
      if (r.bold && !r.value) {
        rows.push({ kind: "section", text: r.label.replace(/:$/, "") });
        // Unlabelled lines in this block still belong to the section's right
        // column, just like its labelled fields.
        anchor = "field";
        inSection = true;
        return;
      }
      // A labelled line before the first grouped section is a full-width
      // introduction (e.g. "Maximum weight for carry-on: 7 kilograms").
      if (!inSection && raw.slice(i + 1).some((next) =>
        next.kind === "field" && next.bold && !next.value
      )) {
        rows.push({
          kind: "intro",
          label: r.label,
          value: r.value,
          bold: r.bold,
        });
        anchor = "header";
        return;
      }
      rows.push({
        kind: "field",
        label: r.label,
        value: r.value,
        ...(r.bullet ? { bullet: r.bullet } : {}),
        ...(inSection ? { nested: true } : {}),
        ...(r.bold ? { bold: true } : {}),
      });
      anchor = "field";
      return;
    }
    if (r.kind === "bullet") {
      rows.push({ kind: "bullet", marker: r.marker, text: r.text });
      return;
    }
    // Above the first field: the handout title, then any sub-title.
    if (i < firstFieldIdx && !lineHasAnswerBlank(r.text)) {
      rows.push({ kind: seenTitle ? "header" : "title", text: r.text });
      seenTitle = true;
      anchor = "header";
      return;
    }
    // A standalone line that opens a new block is a section header; a value
    // only ever wraps onto the line directly under its own field.
    if (!r.indented && prevIsGap(i) && !lineHasAnswerBlank(r.text)) {
      rows.push({ kind: "header", text: r.text });
      anchor = "header";
      return;
    }
    rows.push({
      kind: "continuation",
      text: r.text,
      column: anchor === "header" ? "full" : "value",
    });
  });

  while (rows.length > 0 && rows[rows.length - 1].kind === "gap") rows.pop();
  return rows;
}
