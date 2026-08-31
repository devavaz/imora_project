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

export type FieldBoard = "weekly" | "monthly" | "alltime";

/**
 * Synthetic standings for the field chart, one flavour per board. The x
 * dimension (days practised, or streak for all-time) loosely tracks XP — the
 * correlation the real board shows — with enough noise that dots land on both
 * sides of the trend line. Weekly and monthly XP respect the 400/day ranked
 * cap so the fixture cannot show a board the rules forbid.
 */
export function previewField(board: FieldBoard, uid: string, youRank = 9) {
  const N = 60;
  const rows = Array.from({ length: N }, (_, i) => {
    const name = NAMES[i % NAMES.length];
    if (board === "weekly") {
      const days = 1 + Math.floor(seeded(i * 3 + 1) * 6.99);
      const xp = Math.round((days * 400 * (0.25 + 0.7 * seeded(i * 5 + 2))) / 5) * 5;
      return { name, xp, days, streak: days, lifetimeXp: xp * 12 };
    }
    if (board === "monthly") {
      const days = 1 + Math.floor(seeded(i * 3 + 1) * 27.99);
      const xp = Math.round((days * 400 * (0.2 + 0.6 * seeded(i * 5 + 2))) / 25) * 25;
      return { name, xp, days, streak: Math.min(days, 14), lifetimeXp: xp * 4 };
    }
    const decay = Math.pow(0.93, i);
    const xp = Math.round((42_000 * decay + seeded(i + 100) * 3_000) / 50) * 50;
    const streak = Math.max(0, Math.round(xp / 1_600 + (seeded(i + 200) - 0.5) * 14));
    return { name, xp, days: 0, streak, lifetimeXp: xp };
  }).map((r, i) => ({ ...r, id: `preview-${i}`, photo: "", isYou: false }));

  rows.sort((a, b) => b.xp - a.xp);
  const me = rows[Math.min(youRank - 1, rows.length - 1)];
  me.isYou = true;
  me.id = uid || "preview-you";
  me.name = "You";
  return rows.map((r, i) => ({ ...r, rank: i + 1 }));
}
