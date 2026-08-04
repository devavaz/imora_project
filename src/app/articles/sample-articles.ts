import { ARTICLE_SOURCES } from "./sources";
import type { ArticleCardItem } from "./types";

export const SAMPLE_ARTICLES: ArticleCardItem[] = [
  {
    id: "rivers-running-dry",
    source: ARTICLE_SOURCES.economist,
    section: "Science & technology",
    title: "Why the world's great rivers are running dry",
    standfirst:
      "The Colorado, the Indus and the Yellow river all now fail to reach the sea for part of the year. Hydrologists are rewriting what a basin can be asked to supply.",
    date: "3 Aug 2026",
    words: 1140,
    minutes: 9,
    topic: "Environment",
    band: "7.0",
    questions: 13,
    isFree: true,
  },
];
