// The facts a reader acts on: a fee, a sum of money, a deadline, a language
// level. A plain rewrite may drop anything else — decree numbers, statistics,
// history — but losing one of these makes the package less useful, and the
// rewrite's own guards only stop facts being ADDED, never lost.
//
// A fact is a sentence of the verified lesson that carries at least one such
// figure. It counts as kept when any of its figures still appears somewhere in
// the rewritten package: which lesson carries it is the plan's business.
import { lessonText } from "./lesson-check.mjs";

const MONEY =
  /\b(EUR|USD|GBP|JPY|CNY|RMB|PLN|HUF|CHF|KRW|TRY|AUD|CAD|CZK|SEK|NOK|DKK|AED|SAR|QAR|MYR|SGD|HKD|TWD|NZD|UZS)\b|so['’‘]m|[€$£¥₩]|zł|yen|yuan|won|forint|lira/i;
const TIME = /\b(yanvar|fevral|mart|aprel|may|iyun|iyul|avgust|sentabr|sentyabr|oktabr|oktyabr|noyabr|dekabr)\w*/i;
const LEVEL = /\b(IELTS|TOEFL|Duolingo|PTE|TOPIK|HSK|JLPT|EJU|DSH|TestDaF|telc|DELF|DALF|TCF|GPA|[ABC][12]|N[1-5])\b/;

/** Figures in a text, separators stripped; years and single digits are too common to prove anything. */
export function figuresOf(text) {
  return (text.match(/\d{1,3}(?:[ ,.]\d{3}(?!\d))+(?:\.\d+)?|\d[\d.,]*\d/g) || [])
    .map((n) => n.replace(/[\s,]/g, "").replace(/\.0+$/, ""))
    .filter((n) => n.length > 1 && !/^(19|20)\d\d$/.test(n));
}

/** Key-fact sentences of one lesson body (blocks), each with the figures that prove it kept. */
export function keyFacts(blocks) {
  return lessonText(blocks)
    .split(/(?<=[.!?])\s+/)
    .filter((s) => MONEY.test(s) || TIME.test(s) || LEVEL.test(s))
    .map((text) => ({ text: text.trim(), figures: figuresOf(text) }))
    .filter((f) => f.figures.length);
}

/** The key facts of `sources` (a list of block arrays) that no figure of `packageText` keeps. */
export function lostFacts(sources, packageText) {
  const have = new Set(figuresOf(packageText));
  const seen = new Set();
  return sources
    .flatMap(keyFacts)
    .filter((f) => !f.figures.some((n) => have.has(n)))
    .filter((f) => !seen.has(f.text) && seen.add(f.text));
}
