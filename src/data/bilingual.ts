/**
 * The two languages a reader-facing answer ships in, and the one way to read
 * one out.
 *
 * Lifted out of `data/kasb/layout.ts` when the majors map arrived. It is the
 * same vocabulary — a bare string is Uzbek, an object is a researched pair —
 * but `kasb/layout.ts` also carries the wage index (`pay.ts`, 31KB) and the
 * board geometry, so a second map importing `say` for its plate names paid for
 * a salary table it never prints. Nothing here imports anything.
 *
 * `kasb/layout.ts` re-exports all four, so every existing import still
 * resolves and there is exactly one definition behind them.
 */

/**
 * Uzbek is the product; English is not a translation afterthought but the
 * language the research is done in, and the language a student who is already
 * reading IELTS material half the day would rather read a salary table in.
 */
export type Lang = "uz" | "en";

/**
 * A reader-facing answer.
 *
 * A bare string is Uzbek — the state a hand-authored first pass is in, and the
 * state it stays in until the research pipeline reaches it. `say()` is the only
 * way this is read, so a corpus can gain its English half one item at a time
 * with nothing downstream changing.
 */
export type Bilingual = string | { uz: string; en: string };

/** Read one language out of an answer, falling back to Uzbek. */
export function say(text: Bilingual | undefined, lang: Lang): string {
  if (!text) return "";
  if (typeof text === "string") return text;
  return (lang === "en" ? text.en : text.uz) || text.uz || text.en || "";
}

/** Whether an answer actually has the requested language of its own. */
export function hasLang(text: Bilingual | undefined, lang: Lang): boolean {
  if (!text) return false;
  if (typeof text === "string") return lang === "uz";
  return Boolean(lang === "en" ? text.en : text.uz);
}
