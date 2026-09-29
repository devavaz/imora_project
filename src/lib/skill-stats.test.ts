import { describe, expect, it } from "vitest";
import {
  computePracticeAccuracy,
  computeSkillStats,
  formatSessionScore,
} from "./skill-stats";
import type { SessionFingerprint } from "./aggregates";

describe("computeSkillStats", () => {
  it("averages last full tests per skill (newest first)", () => {
    const sessions: SessionFingerprint[] = [
      { module: "reading", activity_type: "full", band_estimate: 7.0, completed_at: "2026-07-11" },
      { module: "reading", activity_type: "full", band_estimate: 6.0, completed_at: "2026-07-10" },
      { module: "reading", activity_type: "full", band_estimate: 5.0, completed_at: "2026-07-09" },
      { module: "reading", activity_type: "full", band_estimate: 4.0, completed_at: "2026-07-08" },
      { module: "listening", activity_type: "full", band_estimate: 6.5, completed_at: "2026-07-11" },
    ];
    const stats = computeSkillStats(sessions);
    // avg of 7, 6, 5 (ignore older 4)
    expect(stats.skillBands.reading).toBe(6);
    expect(stats.skillMeta.reading.n).toBe(3);
    expect(stats.skillMeta.reading.fullN).toBe(3);
    expect(stats.skillBands.listening).toBe(6.5);
    expect(stats.overallBand).toBe(6.5); // (6 + 6.5) / 2 = 6.25, IELTS rounds up to 6.5
    expect(stats.weakestSkill).toBe("reading");
  });

  it("falls back to parts when no full test exists", () => {
    const sessions: SessionFingerprint[] = [
      { module: "writing", activity_type: "academic-task-1", band_estimate: 6.0 },
      { module: "speaking", activity_type: "part-2", band_estimate: 5.5 },
    ];
    const stats = computeSkillStats(sessions);
    expect(stats.skillBands.writing).toBe(6);
    expect(stats.skillBands.speaking).toBe(5.5);
    expect(stats.skillMeta.writing.fullN).toBe(0);
  });

  it("prefers full tests over parts for the same skill", () => {
    const sessions: SessionFingerprint[] = [
      { module: "reading", activity_type: "passage-1", band_estimate: 9.0 },
      { module: "reading", activity_type: "full", band_estimate: 6.0 },
    ];
    const stats = computeSkillStats(sessions);
    expect(stats.skillBands.reading).toBe(6);
  });
});

describe("computePracticeAccuracy", () => {
  it("aggregates drill accuracy and skips incomplete", () => {
    const sessions: SessionFingerprint[] = [
      {
        module: "drill",
        activity_type: "multiple_choice",
        correct_count: 8,
        total_questions: 10,
      },
      {
        module: "drill",
        activity_type: "multiple_choice",
        correct_count: 2,
        total_questions: 10,
        incomplete: true,
      },
      {
        module: "writing",
        criteria: [
          { name: "Task Achievement", band: 6 },
          { name: "Task Achievement", band: 7 },
        ],
      },
    ];
    const acc = computePracticeAccuracy(sessions);
    expect(acc.questionTypes).toHaveLength(1);
    expect(acc.questionTypes[0].accuracy).toBe(80);
    expect(acc.criteria[0].band).toBe(6.5);
  });
});

describe("formatSessionScore", () => {
  it("formats objective and band scores", () => {
    expect(
      formatSessionScore({ correct_count: 8, total_questions: 10 }),
    ).toBe("8/10 · 80%");
    expect(formatSessionScore({ band_estimate: 6.5 })).toBe("Band 6.5");
  });
});
