// Level system — FRONTEND PLACEHOLDER.
// Level is derived from XP entirely on the client for now; the curve and
// titles live here so the backend can adopt the same math later.

export const MAX_TITLED_LEVEL = 10;

const LEVEL_TITLES = [
  "Newcomer", // 1
  "Word Collector", // 2
  "Sentence Builder", // 3
  "Steady Learner", // 4
  "Skill Sharpener", // 5
  "Band Climber", // 6
  "Fluent Thinker", // 7
  "Test Tactician", // 8
  "Band Master", // 9
  "IELTS Legend", // 10+
];

export type LevelInfo = {
  level: number;
  title: string;
  /** XP earned inside the current level */
  intoLevel: number;
  /** XP between this level's threshold and the next */
  span: number;
  /** 0–100 progress toward the next level */
  pct: number;
  /** total XP needed to reach the next level */
  nextThreshold: number;
};

/** Total XP required to reach `level` (level 1 = 0, 2 = 100, 3 = 400, 4 = 900…). */
export function levelThreshold(level: number): number {
  return 100 * (level - 1) * (level - 1);
}

export function levelTitle(level: number): string {
  return LEVEL_TITLES[Math.min(level, MAX_TITLED_LEVEL) - 1];
}

export function levelFromXp(xp: number): LevelInfo {
  const safe = Math.max(0, Math.floor(xp || 0));
  const level = Math.floor(Math.sqrt(safe / 100)) + 1;
  const current = levelThreshold(level);
  const next = levelThreshold(level + 1);
  const span = next - current;
  const intoLevel = safe - current;
  return {
    level,
    title: levelTitle(level),
    intoLevel,
    span,
    pct: Math.min(100, Math.round((intoLevel / span) * 100)),
    nextThreshold: next,
  };
}
