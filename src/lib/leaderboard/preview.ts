/**
 * Synthetic board for looking at the ladder before real seasons have any
 * scores in them.
 *
 * Generated in memory and never written anywhere — seeding placeholder people
 * into `leaderboard_scores` would put invented learners on a real product
 * surface, and the cleanup is always one forgotten step away. The route only
 * reaches this in development (see the NODE_ENV guard in route.ts).
 */

import type { BoardRow } from "./queries";

const NAMES = [
  "Aziz", "Dilnoza", "Bekzod", "Malika", "Sardor", "Nilufar", "Jasur", "Zilola",
  "Otabek", "Kamila", "Rustam", "Shahzoda", "Timur", "Gulnora", "Alisher",
  "Madina", "Farrukh", "Sevara", "Bobur", "Nodira", "Ulugbek", "Charos",
  "Islom", "Zarina", "Davron", "Lola", "Sanjar", "Feruza",
];

/** Deterministic pseudo-random so the preview does not reshuffle on reload. */
function seeded(i: number): number {
  const x = Math.sin(i * 12.9898) * 43758.5453;
  return x - Math.floor(x);
}

export function previewBoard(seasonDays: string[], uid: string, youRank = 11): BoardRow[] {
  const rows = NAMES.map((name, i) => {
    const decay = Math.pow(0.93, i);
    const xp = Math.round((1180 * decay + seeded(i) * 90) / 5) * 5;
    const days: Record<string, number> = {};
    let left = xp;
    for (let d = 0; d < seasonDays.length && left > 0; d++) {
      const active = seeded(i * 7 + d) > 0.32;
      if (!active) continue;
      const take = Math.min(left, Math.round((seeded(i * 13 + d) * 260) / 5) * 5);
      if (take > 0) days[seasonDays[d]] = take;
      left -= take;
    }
    return { uid: `preview-${i}`, name, xp, rank: 0, days, isYou: false };
  });

  rows.sort((a, b) => b.xp - a.xp);
  const me = rows[Math.min(youRank - 1, rows.length - 1)];
  me.isYou = true;
  me.uid = uid || "preview-you";
  me.name = "You";
  return rows.map((r, i) => ({ ...r, rank: i + 1 }));
}
