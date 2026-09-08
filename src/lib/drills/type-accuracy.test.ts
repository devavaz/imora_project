import { describe, expect, it } from "vitest";

import {
  MIN_QUESTIONS_FOR_VERDICT,
  sessionsToTypeAccuracy,
  weakestType,
} from "./type-accuracy";
import type { SessionFingerprint } from "@/lib/aggregates";

const drill = (
  activity_type: string,
  correct: number,
  total: number,
  extra: Partial<SessionFingerprint> = {},
): SessionFingerprint => ({
  module: "drill",
  activity_type,
  correct_count: correct,
  total_questions: total,
  ...extra,
});

describe("sessionsToTypeAccuracy", () => {
  it("folds repeated sessions of one type together", () => {
    const map = sessionsToTypeAccuracy([
      drill("true_false_not_given", 3, 6),
      drill("true_false_not_given", 5, 6),
    ]);
    expect(map.true_false_not_given).toEqual({
      correct: 8,
      total: 12,
      sessions: 2,
      accuracy: 8 / 12,
    });
  });

  it("ignores everything that is not a finished drill", () => {
    const map = sessionsToTypeAccuracy([
      { module: "reading", activity_type: "full", correct_count: 30, total_questions: 40 },
      drill("matching_headings", 2, 5, { incomplete: true }),
      drill("matching_headings", 0, 0),
    ]);
    expect(map).toEqual({});
  });

  it("never reports more correct than were asked", () => {
    const map = sessionsToTypeAccuracy([drill("short_answer", 99, 5)]);
    expect(map.short_answer?.correct).toBe(5);
  });
});

describe("weakestType", () => {
  it("picks the lowest accuracy with enough questions behind it", () => {
    const map = sessionsToTypeAccuracy([
      drill("matching_headings", 4, 12),
      drill("true_false_not_given", 10, 12),
    ]);
    expect(weakestType(map)).toBe("matching_headings");
  });

  it("will not name a type off a handful of questions", () => {
    const map = sessionsToTypeAccuracy([
      drill("matching_features", 0, MIN_QUESTIONS_FOR_VERDICT - 1),
    ]);
    expect(weakestType(map)).toBeNull();
  });

  it("breaks a tie towards the bigger sample", () => {
    const map = sessionsToTypeAccuracy([
      drill("short_answer", 5, 10),
      drill("summary_completion", 10, 20),
    ]);
    expect(weakestType(map)).toBe("summary_completion");
  });
});

/**
 * The two hubs are separate rooms and share almost every question type, so an
 * unscoped fold showed a reader their *reading* record on /drills/listening.
 */
describe("sessionsToTypeAccuracy — skill scoping", () => {
  const mixed = [
    drill("multiple_choice", 8, 10, { skill: "reading" }),
    drill("multiple_choice", 2, 10, { skill: "listening" }),
  ];

  it("counts only the asked-for skill", () => {
    expect(sessionsToTypeAccuracy(mixed, "reading").multiple_choice).toMatchObject({
      correct: 8,
      total: 10,
    });
    expect(sessionsToTypeAccuracy(mixed, "listening").multiple_choice).toMatchObject({
      correct: 2,
      total: 10,
    });
  });

  it("folds both when no skill is asked for", () => {
    expect(sessionsToTypeAccuracy(mixed).multiple_choice).toMatchObject({
      correct: 10,
      total: 20,
    });
  });

  it("never guesses a hub for a session that recorded no skill", () => {
    const noSkill = [drill("matching_headings", 5, 10)];
    expect(sessionsToTypeAccuracy(noSkill, "reading")).toEqual({});
    expect(sessionsToTypeAccuracy(noSkill, "listening")).toEqual({});
    expect(sessionsToTypeAccuracy(noSkill).matching_headings).toMatchObject({ total: 10 });
  });
});
