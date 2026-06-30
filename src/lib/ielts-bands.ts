// Official IELTS raw-score → band conversion tables (40-question papers).
// Shared so the exam UI and any scoring/test code use ONE source of truth.
//
// Sources: Cambridge IELTS official Academic band conversion tables. Boundaries
// differ between Reading and Listening (e.g. Band 7.0 starts at 30 for both,
// but the lower bands diverge), so they are kept as separate tables.

export interface BandRow {
  min: number;
  max: number;
  band: number;
}

export const READING_BAND_TABLE: readonly BandRow[] = [
  { min: 39, max: 40, band: 9.0 },
  { min: 37, max: 38, band: 8.5 },
  { min: 35, max: 36, band: 8.0 },
  { min: 33, max: 34, band: 7.5 },
  { min: 30, max: 32, band: 7.0 },
  { min: 27, max: 29, band: 6.5 },
  { min: 23, max: 26, band: 6.0 },
  { min: 19, max: 22, band: 5.5 },
  { min: 15, max: 18, band: 5.0 },
  { min: 13, max: 14, band: 4.5 },
  { min: 10, max: 12, band: 4.0 },
  { min: 8, max: 9, band: 3.5 },
  { min: 6, max: 7, band: 3.0 },
  { min: 4, max: 5, band: 2.5 },
  { min: 3, max: 3, band: 2.0 },
  { min: 0, max: 2, band: 1.0 },
];

export const LISTENING_BAND_TABLE: readonly BandRow[] = [
  { min: 39, max: 40, band: 9.0 },
  { min: 37, max: 38, band: 8.5 },
  { min: 35, max: 36, band: 8.0 },
  { min: 32, max: 34, band: 7.5 },
  { min: 30, max: 31, band: 7.0 },
  { min: 26, max: 29, band: 6.5 },
  { min: 23, max: 25, band: 6.0 },
  { min: 18, max: 22, band: 5.5 },
  { min: 16, max: 17, band: 5.0 },
  { min: 13, max: 15, band: 4.5 },
  { min: 11, max: 12, band: 4.0 },
  { min: 8, max: 10, band: 3.5 },
  { min: 6, max: 7, band: 3.0 },
  { min: 4, max: 5, band: 2.5 },
  { min: 3, max: 3, band: 2.0 },
  { min: 0, max: 2, band: 1.0 },
];

function lookup(table: readonly BandRow[], raw: number): number {
  for (const row of table) {
    if (raw >= row.min && raw <= row.max) return row.band;
  }
  return 0;
}

/** Reading raw score (0–40) → IELTS band. */
export function readingRawToBand(raw: number): number {
  return lookup(READING_BAND_TABLE, raw);
}

/** Listening raw score (0–40) → IELTS band. */
export function listeningRawToBand(raw: number): number {
  return lookup(LISTENING_BAND_TABLE, raw);
}

/** Clamp any number to a valid IELTS band: 0–9, rounded to the nearest 0.5. */
export function clampBand(n: number): number {
  if (!Number.isFinite(n)) return 0;
  return Math.max(0, Math.min(9, Math.round(n * 2) / 2));
}
