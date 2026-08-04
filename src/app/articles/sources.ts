import type { ArticleSource } from "./types";

/**
 * The journals IELTS reading passages are most often adapted from.
 *
 * Hues are each publication's own, darkened where the raw brand colour fails
 * contrast on the paper ground (National Geographic's #ffcc00 → #a37c00), and
 * nudged apart where two brands share a red so the grid stays readable
 * (New Scientist takes its black rather than its red, which would collide
 * with The Economist).
 */
export const ARTICLE_SOURCES = {
  economist: {
    id: "economist",
    name: "The Economist",
    short: "Economist",
    hue: "#e3120b",
  },
  newScientist: {
    id: "new-scientist",
    name: "New Scientist",
    short: "New Scientist",
    hue: "#12283c",
  },
  natGeo: {
    id: "national-geographic",
    name: "National Geographic",
    short: "Nat Geo",
    hue: "#8f6b00",
    rule: "#ffcc00",
  },
  aeon: {
    id: "aeon",
    name: "Aeon",
    short: "Aeon",
    hue: "#242424",
  },
  nature: {
    id: "nature",
    name: "Nature",
    short: "Nature",
    hue: "#00695c",
  },
  smithsonian: {
    id: "smithsonian",
    name: "Smithsonian",
    short: "Smithsonian",
    hue: "#1b75bb",
  },
  guardian: {
    id: "guardian",
    name: "The Guardian",
    short: "Guardian",
    hue: "#052962",
  },
} satisfies Record<string, ArticleSource>;

export type ArticleSourceKey = keyof typeof ARTICLE_SOURCES;
