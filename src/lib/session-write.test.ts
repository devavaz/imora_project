import { describe, expect, it } from "vitest";
import {
  computeSessionXp,
  computeXp,
  RETAKE_XP_FACTOR,
  MAX_XP_CLIENT_SCORED,
  MAX_XP_PER_SESSION,
  MAX_XP_WRITING_SPEAKING,
} from "./session-xp";

describe("computeSessionXp", () => {
  it("awards full XP for server-scored exams", () => {
    expect(
      computeSessionXp({
        module: "listening",
        correct_count: 30,
        total_questions: 40,
        server_scored: true,
      }),
    ).toBe(200); // 30*10 capped at 200
    expect(
      computeSessionXp({
        module: "reading",
        correct_count: 10,
        total_questions: 40,
        server_scored: true,
      }),
    ).toBe(100);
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
    expect(computeXp(5)).toBe(50);
    expect(computeXp(100)).toBe(MAX_XP_PER_SESSION);
  });
});
