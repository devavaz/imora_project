/**
 * Articles — real journal writing (The Economist, Nature, Aeon …) served as
 * IELTS-grade reading practice. This file is the card-level shape only; the
 * full article body / question groups get their own types once the content
 * pipeline exists.
 */

/** A publication. `hue` is the masthead colour, contrast-tuned for paper. */
export interface ArticleSource {
  /** Slug used in URLs and Firestore ids. */
  id: string;
  /** Full nameplate, e.g. "The Economist". */
  name: string;
  /** Short nameplate for narrow cards, e.g. "Economist". */
  short: string;
  /**
   * Masthead hue, used for type. Set in type rather than logo — no publisher
   * marks are reproduced, so a new source costs one hex value and no asset.
   * Darkened where the raw brand colour fails contrast on paper.
   */
  hue: string;
  /**
   * Optional fill for the head rule, where the brand colour is too light to
   * set type in but correct as a block (National Geographic's yellow).
   * Falls back to `hue`.
   */
  rule?: string;
}

export interface ArticleCardItem {
  id: string;
  source: ArticleSource;
  /** The publication's own section line, e.g. "Science & technology". */
  section: string;
  title: string;
  /** Standfirst — the paragraph under the headline. */
  standfirst: string;
  /** Display date, e.g. "3 Aug 2026". */
  date: string;
  words: number;
  minutes: number;
  /** IELTS reading theme — Environment, Technology, History … */
  topic: string;
  /** Target band this piece reads at, e.g. "7.0". */
  band: string;
  /** Number of practice questions attached to the article. */
  questions: number;
  /** Free tier sample (mirrors the course cards' free/Pro split). */
  isFree?: boolean;
  /** Pro-only — renders the amber lock state. */
  locked?: boolean;
  /** Already read: folds the corner of the page. */
  read?: boolean;
}
