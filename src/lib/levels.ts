// Level system — FRONTEND PLACEHOLDER.
// Level is derived from XP entirely on the client for now; the curve and
// titles live here so the backend can adopt the same math later.
//
// ── Why a table and not a formula ──────────────────────────────────────────
// The curve was 100 × (level−1)², which is one shape everywhere: to make the
// early levels cheap you flatten the whole thing, and to make the last one
// cost something you make level 2 cost something too. The product wants both
// ends at once — a reader's first sitting should already be Lv 2, and Legend
// should be a season's work — so the thresholds are authored.
//
// "First sitting", not "one drill": level 2 is `XP_PER_LESSON * 2`, and a
// drill is capped at `MAX_XP_CLIENT_SCORED` (40), which is under it. The two
// halves of that arithmetic live in different files and drifted apart once
// already — the drill cap was 50, exactly level 2, until it was lowered to
// limit farming and nothing here noticed. `levels.test.ts` pins the gap now
// rather than leaving it to a comment.
//
// Fifteen numbers are also readable in a way an exponent is not: the gap to
// the next level is right there to be argued with, and tuning one band cannot
// silently move the other fourteen. `levels.test.ts` pins the properties that
// actually matter (monotonic, widening, the two endpoints).

/** Total XP required to reach each level. Index 0 is level 1. */
const LEVEL_THRESHOLDS = [
  0, //      1
  50, //     2
  150, //    3
  300, //    4
  500, //    5
  800, //    6
  1_200, //  7
  1_800, //  8
  2_600, //  9
  3_600, // 10
  5_000, // 11
  7_200, // 12
  10_000, // 13
  14_000, // 14
  20_000, // 15
] as const;

const LEVEL_TITLES = [
  "Newcomer", //           1
  "Word Collector", //     2
  "Sentence Builder", //   3
  "Steady Learner", //     4
  "Skill Sharpener", //    5
  "Paragraph Shaper", //   6
  "Band Climber", //       7
  "Fluent Thinker", //     8
  "Task Strategist", //    9
  "Test Tactician", //    10
  "Section Specialist", // 11
  "Band Master", //       12
  "Precision Writer", //  13
  "Exam Virtuoso", //     14
  "IELTS Legend", //      15
] as const;

/** The last level. XP past `MAX_LEVEL_XP` earns no further level. */
export const MAX_LEVEL = LEVEL_THRESHOLDS.length;
export const MAX_LEVEL_XP = LEVEL_THRESHOLDS[MAX_LEVEL - 1];

/** @deprecated Every level is titled now — kept so old imports still resolve. */
export const MAX_TITLED_LEVEL = MAX_LEVEL;

export type LevelInfo = {
  level: number;
  title: string;
  /** XP earned inside the current level */
  intoLevel: number;
  /** XP between this level's threshold and the next; 0 at `MAX_LEVEL` */
  span: number;
  /** 0–100 progress toward the next level; 100 at `MAX_LEVEL` */
  pct: number;
  /** total XP needed to reach the next level; `MAX_LEVEL_XP` at the cap */
  nextThreshold: number;
  /** true once the reader is at `MAX_LEVEL` — there is no next level to show */
  isMax: boolean;
};

/** Total XP required to reach `level` (1 = 0, 2 = 50, 3 = 150, 4 = 300…). */
export function levelThreshold(level: number): number {
  const clamped = Math.min(Math.max(1, Math.floor(level)), MAX_LEVEL);
  return LEVEL_THRESHOLDS[clamped - 1];
}

export function levelTitle(level: number): string {
  const clamped = Math.min(Math.max(1, Math.floor(level)), MAX_LEVEL);
  return LEVEL_TITLES[clamped - 1];
}

export function levelFromXp(xp: number): LevelInfo {
  const safe = Math.max(0, Math.floor(xp || 0));

  // Fifteen entries — a scan is cheaper than the arithmetic that replaced it,
  // and it cannot disagree with the table the way an inverted formula can.
  let level = 1;
  for (let i = MAX_LEVEL - 1; i >= 0; i--) {
    if (safe >= LEVEL_THRESHOLDS[i]) {
      level = i + 1;
      break;
    }
  }

  const current = levelThreshold(level);
  const isMax = level >= MAX_LEVEL;
  const next = isMax ? MAX_LEVEL_XP : levelThreshold(level + 1);
  const span = next - current;
  const intoLevel = safe - current;

  return {
    level,
    title: levelTitle(level),
    intoLevel,
    span,
    pct: isMax ? 100 : Math.min(100, Math.round((intoLevel / span) * 100)),
    nextThreshold: next,
    isMax,
  };
}
