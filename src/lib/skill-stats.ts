/**
 * Pure helpers that turn practice session fingerprints into home-dashboard
 * scores (skill shape, accuracy, overall band). Used by:
 *   - POST /api/sessions  (materialise aggregates/skills on every write)
 *   - GET  /api/home      (derive cards; recompute if cache is stale/missing)
 *
 * Always prefer recompute-from-sessions over hand-edited profile fields so
 * newly uploaded tests + new practice stay connected without manual backfill.
 */
import type { SessionFingerprint } from "@/lib/aggregates";

export type SkillKey = "listening" | "reading" | "writing" | "speaking";

export const SKILL_KEYS: SkillKey[] = ["listening", "reading", "writing", "speaking"];

export type SkillMeta = {
  /** Sessions that contributed to the displayed band. */
  n: number;
  /** How many of those were full tests. */
  fullN: number;
  updatedAt: string | null;
};

export type SkillStats = {
  skillBands: Record<SkillKey, number | null>;
  skillMeta: Record<SkillKey, SkillMeta>;
  /** Mean of assessed skills, to the nearest half band — null if none assessed. */
  overallBand: number | null;
  /** Lowest assessed skill (for challenge personalisation). */
  weakestSkill: SkillKey | null;
  updatedAt: string;
};

/** How many recent banded sessions to average per skill. */
const BAND_WINDOW = 3;

function sessionModule(s: SessionFingerprint): string | null {
  if (typeof s.module === "string" && s.module) return s.module;
  if (typeof s.mode === "string" && s.mode) return s.mode;
  return null;
}

/** Full Cambridge-style tests preferred over single parts. */
export function isFullActivity(activityType: string | null | undefined): boolean {
  if (!activityType) return false;
  return activityType === "full";
}

function roundBand(n: number): number {
  return Math.round(n * 10) / 10;
}

/**
 * Per-skill band = average of the last `BAND_WINDOW` banded sessions.
 * Prefers full tests when any exist for that skill; otherwise uses parts
 * (Writing Task 1/2, Speaking Part 2, single Reading passage, etc.).
 *
 * `sessions` must be newest-first.
 */
export function computeSkillStats(sessions: SessionFingerprint[]): SkillStats {
  const skillBands = {
    listening: null,
    reading: null,
    writing: null,
    speaking: null,
  } as Record<SkillKey, number | null>;

  const skillMeta = {
    listening: { n: 0, fullN: 0, updatedAt: null },
    reading: { n: 0, fullN: 0, updatedAt: null },
    writing: { n: 0, fullN: 0, updatedAt: null },
    speaking: { n: 0, fullN: 0, updatedAt: null },
  } as Record<SkillKey, SkillMeta>;

  for (const skill of SKILL_KEYS) {
    const banded = sessions.filter((s) => {
      if (sessionModule(s) !== skill) return false;
      if (typeof s.band_estimate !== "number") return false;
      if (s.band_estimate < 0 || s.band_estimate > 9) return false;
      return true;
    });

    const full = banded.filter((s) => isFullActivity(s.activity_type));
    const pool = full.length > 0 ? full : banded;
    const window = pool.slice(0, BAND_WINDOW);
    if (window.length === 0) continue;

    const avg =
      window.reduce((sum, s) => sum + (s.band_estimate as number), 0) / window.length;
    skillBands[skill] = roundBand(avg);
    skillMeta[skill] = {
      n: window.length,
      fullN: window.filter((s) => isFullActivity(s.activity_type)).length,
      updatedAt: window[0]?.completed_at ?? null,
    };
  }

  const assessed = SKILL_KEYS.filter((k) => skillBands[k] != null);
  // The overall is reported the way IELTS reports it — to the nearest half
  // band (6.25 → 6.5, 6.75 → 7) — so home never shows a "6.3" no test gives.
  const overallBand =
    assessed.length > 0
      ? Math.round(
          (assessed.reduce((sum, k) => sum + (skillBands[k] as number), 0) / assessed.length) * 2,
        ) / 2
      : null;

  let weakestSkill: SkillKey | null = null;
  for (const k of assessed) {
    if (weakestSkill === null || (skillBands[k] as number) < (skillBands[weakestSkill] as number)) {
      weakestSkill = k;
    }
  }

  return {
    skillBands,
    skillMeta,
    overallBand,
    weakestSkill,
    updatedAt: new Date().toISOString(),
  };
}

export type QuestionTypeStat = {
  type: string;
  accuracy: number;
  attempts: number;
  sessions: number;
};

export type CriterionStat = {
  name: string;
  band: number;
  samples: number;
};

/**
 * Drill accuracy by question type + Writing/Speaking criterion averages.
 * Skips incomplete sessions so partial abandons don't pollute the card.
 * `sessions` newest-first; all rows in the window are included (last 50 is fine).
 */
export function computePracticeAccuracy(sessions: SessionFingerprint[]): {
  questionTypes: QuestionTypeStat[];
  criteria: CriterionStat[];
  weakestType: string | null;
} {
  const qTypeAcc: Record<string, { correct: number; total: number; sessions: number }> = {};
  const critAcc: Record<string, { bandSum: number; count: number }> = {};

  for (const s of sessions) {
    if (s.incomplete === true) continue;

    const mod = sessionModule(s);

    if (
      mod === "drill" &&
      typeof s.activity_type === "string" &&
      s.activity_type &&
      typeof s.correct_count === "number" &&
      typeof s.total_questions === "number" &&
      s.total_questions > 0
    ) {
      const k = s.activity_type;
      const cur = qTypeAcc[k] ?? { correct: 0, total: 0, sessions: 0 };
      cur.correct += s.correct_count;
      cur.total += s.total_questions;
      cur.sessions += 1;
      qTypeAcc[k] = cur;
    }

    // Full objective tests also feed a coarse accuracy row by module so Skill
    // shape isn't the only place full Cambridge data shows up.
    if (
      (mod === "reading" || mod === "listening") &&
      typeof s.correct_count === "number" &&
      typeof s.total_questions === "number" &&
      s.total_questions > 0
    ) {
      // Kept on questionTypes under a synthetic key only when no drill types
      // exist yet? Better: leave full tests for skillBands; drills for types.
      // (No-op here — skill shape owns full-test signal.)
    }

    if (Array.isArray(s.criteria)) {
      for (const c of s.criteria) {
        if (c && typeof c.name === "string" && typeof c.band === "number") {
          const cur = critAcc[c.name] ?? { bandSum: 0, count: 0 };
          cur.bandSum += c.band;
          cur.count += 1;
          critAcc[c.name] = cur;
        }
      }
    }
  }

  const questionTypes = Object.entries(qTypeAcc).map(([type, v]) => ({
    type,
    accuracy: Math.round((v.correct / v.total) * 100),
    attempts: v.total,
    sessions: v.sessions,
  }));

  const criteria = Object.entries(critAcc).map(([name, v]) => ({
    name,
    band: roundBand(v.bandSum / v.count),
    samples: v.count,
  }));

  // Weakest type with enough signal for a personalised challenge.
  const ranked = [...questionTypes]
    .filter((q) => q.attempts >= 3)
    .sort((a, b) => a.accuracy - b.accuracy);
  const weakestType = ranked[0]?.type ?? null;

  return { questionTypes, criteria, weakestType };
}

/** Human score label for a completed challenge session. */
export function formatSessionScore(s: SessionFingerprint): string {
  if (
    typeof s.correct_count === "number" &&
    typeof s.total_questions === "number" &&
    s.total_questions > 0
  ) {
    const pct = Math.round((s.correct_count / s.total_questions) * 100);
    return `${s.correct_count}/${s.total_questions} · ${pct}%`;
  }
  if (typeof s.band_estimate === "number") {
    return `Band ${s.band_estimate.toFixed(1)}`;
  }
  return "Done";
}
