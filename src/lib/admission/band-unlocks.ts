/**
 * What a band opens: the counts behind the "Where this band takes you" card.
 *
 * The table is generated from the universities index on every build and dev
 * start (`scripts/admission/uni-band-unlocks.mjs`, wired into `prebuild` and
 * `predev`), so this module is ~3 KB, safe in a client component, and never
 * older than the list it links to. Every figure it prints is a count of researched
 * rows whose cited IELTS minimum is at or below the band — an English-entry
 * requirement met, never an admission promised.
 */
import table from "@/data/admission/band-unlocks.json";
import { LISTENING_BAND_TABLE, READING_BAND_TABLE } from "@/lib/ielts-bands";

export type UnlockLevel = "bachelor" | "master";

interface UnlockStep {
  band: number;
  universities: number;
  countries: number;
  fullScholarships: number;
}

const LEVELS = table.levels as Record<UnlockLevel, UnlockStep[]>;

/** False while the corpus is empty (the sample-data state): show nothing. */
export function hasUnlockData(level: UnlockLevel): boolean {
  const steps = LEVELS[level];
  return (steps?.[steps.length - 1]?.universities ?? 0) > 0;
}

/** The step for a band, rounded down to the half band the table holds. */
export function unlocksAt(band: number, level: UnlockLevel): UnlockStep {
  const steps = LEVELS[level];
  const floor = Math.floor(band * 2) / 2;
  let hit: UnlockStep = { band: floor, universities: 0, countries: 0, fullScholarships: 0 };
  for (const s of steps) if (s.band <= floor) hit = s;
  return { ...hit, band: floor };
}

interface NextUnlock {
  /** The next half band that opens anything new. */
  band: number;
  /** Universities added at that band, over what is open now. */
  addedUniversities: number;
  addedScholarships: number;
}

/**
 * The next band worth naming — the first half band above this one that
 * actually adds a university. Null at the top, where nothing is left to open.
 */
export function nextUnlock(band: number, level: UnlockLevel): NextUnlock | null {
  const now = unlocksAt(band, level);
  for (const s of LEVELS[level]) {
    if (s.band <= now.band || s.universities <= now.universities) continue;
    return {
      band: s.band,
      addedUniversities: s.universities - now.universities,
      addedScholarships: s.fullScholarships - now.fullScholarships,
    };
  }
  return null;
}

/**
 * How many more correct answers a 40-question paper needs to reach `target`.
 * Null when the paper is not a whole 40-question test (the conversion table
 * only holds for those) or when the score already clears it.
 */
export function marksToBand(
  skill: "reading" | "listening",
  score: number,
  total: number,
  target: number,
): number | null {
  if (total !== 40) return null;
  const rows = skill === "reading" ? READING_BAND_TABLE : LISTENING_BAND_TABLE;
  const row = rows.find((r) => r.band === target);
  if (!row) return null;
  const gap = row.min - score;
  return gap > 0 ? gap : null;
}

/** `/admission/universities` opened at this band and level. */
export function universitiesHref(band: number, level: UnlockLevel): string {
  return `/admission/universities?band=${Math.floor(band * 2) / 2}&level=${level}`;
}
