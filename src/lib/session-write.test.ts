import { describe, expect, it } from "vitest";
import {
  computeSessionXp,
  computeXp,
  RETAKE_XP_FACTOR,
  MAX_XP_CLIENT_SCORED,
  MAX_XP_PER_SESSION,
  MAX_XP_WRITING_SPEAKING,
  XP_PER_CORRECT_SERVER,
} from "./session-xp";

describe("computeSessionXp", () => {
  it("awards server-scored exams per correct answer, all the way to 40", () => {
    // Rate x correct, and the cap does not bind before a perfect paper — the
    // point of the rate change: a 30/40 paper must out-earn a 20/40 one.
    expect(
      computeSessionXp({
        module: "listening",
        correct_count: 30,
        total_questions: 40,
        server_scored: true,
      }),
    ).toBe(30 * XP_PER_CORRECT_SERVER);
    expect(
      computeSessionXp({
        module: "reading",
        correct_count: 10,
        total_questions: 40,
        server_scored: true,
      }),
    ).toBe(10 * XP_PER_CORRECT_SERVER);
    // A perfect paper is exactly the cap; nothing below it is.
    expect(
      computeSessionXp({
        module: "reading",
        correct_count: 40,
        total_questions: 40,
        server_scored: true,
      }),
    ).toBe(MAX_XP_PER_SESSION);
    expect(
      computeSessionXp({
        module: "reading",
        correct_count: 39,
        total_questions: 40,
        server_scored: true,
      }),
    ).toBeLessThan(MAX_XP_PER_SESSION);
  });

  it("caps client-scored drill XP", () => {
    const xp = computeSessionXp({
      module: "drill",
      correct_count: 40,
      total_questions: 40,
      server_scored: false,
    });
    expect(xp).toBe(MAX_XP_CLIENT_SCORED);
    expect(xp).toBeLessThan(MAX_XP_PER_SESSION);
  });

  it("uses band for writing/speaking, ignores correct_count inflation", () => {
    expect(
      computeSessionXp({
        module: "writing",
        correct_count: 999,
        total_questions: 2,
        band_estimate: 7,
      }),
    ).toBe(28); // 7 * 4
    expect(
      computeSessionXp({
        module: "speaking",
        correct_count: 0,
        total_questions: 0,
        band_estimate: 9,
      }),
    ).toBe(Math.min(36, MAX_XP_WRITING_SPEAKING));
  });

  it("never pays a graded attempt less than an ungraded one", () => {
    // The floor was applied as an alternative rather than as a floor, so the
    // two crossed at band 3.75: a graded band 3 essay paid 12 XP against the
    // 15 an ungraded one paid. Being told your work was weak cannot cost you.
    for (const band of [0.5, 1, 2, 3, 3.5, 4, 5, 6, 7, 8, 9]) {
      const graded = computeSessionXp({
        module: "writing",
        correct_count: 0,
        total_questions: 2,
        band_estimate: band,
      });
      const ungraded = computeSessionXp({
        module: "writing",
        correct_count: 0,
        total_questions: 2,
        band_estimate: null,
      });
      expect(`band ${band}: ${graded}`).toBe(`band ${band}: ${Math.max(graded, ungraded)}`);
    }
  });

  it("caps writing/speaking at a band the rubric can actually award", () => {
    // The cap was 40 against a band validated at 9 or under (9 * 4 = 36), so
    // it could never bind and was guarding nothing.
    expect(MAX_XP_WRITING_SPEAKING).toBe(
      computeSessionXp({
        module: "speaking",
        correct_count: 0,
        total_questions: 0,
        band_estimate: 9,
      }),
    );
  });

  it("returns 0 for incomplete sessions", () => {
    expect(
      computeSessionXp({
        module: "drill",
        correct_count: 10,
        total_questions: 10,
        incomplete: true,
      }),
    ).toBe(0);
  });
});

describe("RETAKE_XP_FACTOR", () => {
  /**
   * The exam submit route returns the answer key in its own response, and the
   * dedupe window is three minutes, so before this a learner could re-post the
   * paper they had just been given the answers to and collect the full 200 XP
   * again every three minutes. A retake still pays — re-sitting a paper is real
   * practice — but it must not out-earn new work.
   */
  it("prices a repeat attempt well below a first one", () => {
    const first = computeSessionXp({
      module: "reading",
      correct_count: 40,
      total_questions: 40,
      server_scored: true,
    });
    expect(first).toBe(MAX_XP_PER_SESSION);
    expect(Math.round(first * RETAKE_XP_FACTOR)).toBe(50);
    expect(RETAKE_XP_FACTOR).toBeGreaterThan(0);
    expect(RETAKE_XP_FACTOR).toBeLessThan(1);
  });

  it("never turns a zero award into a positive one", () => {
    expect(Math.round(0 * RETAKE_XP_FACTOR)).toBe(0);
  });
});

describe("computeXp (legacy)", () => {
  it("still awards server-rate XP from a correct count", () => {
    expect(computeXp(5)).toBe(5 * XP_PER_CORRECT_SERVER);
    expect(computeXp(100)).toBe(MAX_XP_PER_SESSION);
  });
});
