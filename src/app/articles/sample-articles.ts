import { ARTICLE_SOURCES } from "./sources";
import type { ArticleCardItem } from "./types";

/**
 * Placeholder content for the card design only — these headlines stand in for
 * the real feed and are not sourced from the publications named. Replace with
 * the licensed/linked feed before this ships.
 */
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
  {
    id: "battery-chemistry",
    source: ARTICLE_SOURCES.newScientist,
    section: "Technology",
    title: "The quiet revolution inside battery chemistry",
    standfirst:
      "Sodium-ion cells were a laboratory curiosity five years ago. Two grid-scale plants later, the economics of storing a windy afternoon have changed completely.",
    date: "28 Jul 2026",
    words: 960,
    minutes: 7,
    topic: "Technology",
    band: "6.5",
    questions: 11,
    isFree: true,
  },
  {
    id: "tropical-glaciers",
    source: ARTICLE_SOURCES.natGeo,
    section: "Environment",
    title: "The last glaciers of the tropics",
    standfirst:
      "Venezuela lost its final glacier in 2024. The Andean ice that remains is being surveyed by the communities whose dry-season water it has always been.",
    date: "21 Jul 2026",
    words: 1320,
    minutes: 10,
    topic: "Environment",
    band: "7.5",
    questions: 14,
    locked: true,
  },
  {
    id: "octopus-dreams",
    source: ARTICLE_SOURCES.aeon,
    section: "Psychology",
    title: "What an octopus dreams about",
    standfirst:
      "Colour flickers across a sleeping octopus's skin in bursts that look uncannily like REM. Whether that counts as an inner life is the harder question.",
    date: "16 Jul 2026",
    words: 1480,
    minutes: 11,
    topic: "Psychology",
    band: "8.0",
    questions: 14,
    locked: true,
    read: true,
  },
  {
    id: "birdsong-pitch",
    source: ARTICLE_SOURCES.nature,
    section: "Research highlight",
    title: "Cities got louder, and birdsong changed pitch to match",
    standfirst:
      "A twelve-year recording archive from thirty European cities shows great tits singing a semitone higher beside arterial roads — and quieter again after lockdown.",
    date: "9 Jul 2026",
    words: 840,
    minutes: 6,
    topic: "Nature",
    band: "7.5",
    questions: 12,
    locked: true,
  },
  {
    id: "babylonian-recipe",
    source: ARTICLE_SOURCES.smithsonian,
    section: "History",
    title: "The 3,000-year-old recipe archaeologists finally cooked",
    standfirst:
      "Four Babylonian tablets held the oldest known recipes. A team in Cambridge sourced the ingredients, followed the instructions, and ate the result.",
    date: "2 Jul 2026",
    words: 1020,
    minutes: 8,
    topic: "History",
    band: "6.5",
    questions: 13,
    read: true,
  },
  {
    id: "four-day-week",
    source: ARTICLE_SOURCES.guardian,
    section: "Work & careers",
    title: "What four years of the four-day week actually proved",
    standfirst:
      "The trials are over and the data has been audited. Output held; the surprise was which industries could not make the arithmetic work at all.",
    date: "24 Jun 2026",
    words: 1210,
    minutes: 9,
    topic: "Work",
    band: "7.0",
    questions: 13,
    locked: true,
  },
  {
    id: "antibiotic-soil",
    source: ARTICLE_SOURCES.economist,
    section: "Science & technology",
    title: "The next antibiotic may be under a car park",
    standfirst:
      "Soil bacteria produced most of the drugs we still rely on. Machine learning has sent researchers back to the dirt with a far better map.",
    date: "19 Jun 2026",
    words: 1080,
    minutes: 8,
    topic: "Health",
    band: "7.5",
    questions: 14,
    locked: true,
  },
];
