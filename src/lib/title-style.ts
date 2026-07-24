/**
 * Title / preamble styling read from the plain wire string.
 *
 * The admin editor (get9admin) encodes optional styling on group titles and
 * table preambles without breaking the plain-string contract:
 *   - bold          → `**Title**`             (already rendered elsewhere)
 *   - align + size  → leading `[[…]]` tokens   e.g. `[[center lg]]**Title**`
 *
 * A plain title with no tokens returns null align/size, so callers keep their
 * existing default look (exam titles default to centered/bold). Keep this in
 * sync with get9admin `src/components/test-editor/context-format.ts`.
 */

export type TitleAlign = "left" | "center" | "right";
export type TitleSize = "sm" | "md" | "lg" | "xl";

export type StyledTitle = {
  /** Text with style tokens and outer `**` bold markers removed. */
  text: string;
  bold: boolean;
  /** null = unspecified → caller keeps its own default alignment. */
  align: TitleAlign | null;
  /** null = unspecified → caller keeps its own default size. */
  size: TitleSize | null;
};

const ALIGN_ALIASES: Record<string, TitleAlign> = {
  left: "left",
  l: "left",
  start: "left",
  center: "center",
  centre: "center",
  c: "center",
  middle: "center",
  right: "right",
  r: "right",
  end: "right",
};

const SIZE_ALIASES: Record<string, TitleSize> = {
  sm: "sm",
  small: "sm",
  s: "sm",
  md: "md",
  m: "md",
  base: "md",
  normal: "md",
  lg: "lg",
  large: "lg",
  big: "lg",
  xl: "xl",
  xlarge: "xl",
  huge: "xl",
};

/**
 * Strip any leading `[[…]]` style-token groups, returning the remaining text
 * (with `**` bold markers left intact) plus the resolved align/size.
 * Unknown `[[…]]` prefixes are left untouched as literal text.
 */
export function consumeStyleTokens(raw: string): {
  text: string;
  align: TitleAlign | null;
  size: TitleSize | null;
} {
  let s = String(raw ?? "");
  let align: TitleAlign | null = null;
  let size: TitleSize | null = null;

  const tokenRe = /^\s*\[\[\s*([^\]]*?)\s*\]\]/;
  let m: RegExpExecArray | null;
  while ((m = tokenRe.exec(s)) !== null) {
    const parts = m[1].toLowerCase().split(/[\s,|]+/).filter(Boolean);
    if (parts.length === 0 || !parts.every((p) => ALIGN_ALIASES[p] || SIZE_ALIASES[p])) {
      break;
    }
    for (const p of parts) {
      if (ALIGN_ALIASES[p]) align = ALIGN_ALIASES[p];
      else if (SIZE_ALIASES[p]) size = SIZE_ALIASES[p];
    }
    s = s.slice(m[0].length);
  }

  return { text: s.replace(/^\s+/, ""), align, size };
}

/** Full parse: strip tokens and unwrap a whole-string `**bold**` wrapper. */
export function parseStyledTitle(raw: string): StyledTitle {
  const { text, align, size } = consumeStyleTokens(raw);
  let s = text;
  let bold = false;
  const t = s.trim();
  if (t.startsWith("**") && t.endsWith("**") && t.length >= 4) {
    bold = true;
    s = t.slice(2, -2);
  }
  return { text: s, bold, align, size };
}

const ALIGN_CLASS: Record<TitleAlign, string> = {
  left: "text-left",
  center: "text-center",
  right: "text-right",
};

const SIZE_CLASS: Record<TitleSize, string> = {
  sm: "text-xs",
  md: "text-sm",
  lg: "text-lg",
  xl: "text-2xl",
};

/**
 * Tailwind classes for the resolved style. Only emits overrides for values the
 * author explicitly set, so `cn(<defaults>, styledTitleClass(style))` keeps the
 * caller's defaults for anything left unspecified (twMerge resolves conflicts).
 */
export function styledTitleClass(
  style: { align: TitleAlign | null; size: TitleSize | null; bold?: boolean },
): string {
  const parts: string[] = [];
  if (style.align) parts.push(ALIGN_CLASS[style.align]);
  if (style.size) parts.push(SIZE_CLASS[style.size]);
  if (style.bold) parts.push("font-bold");
  return parts.join(" ");
}
