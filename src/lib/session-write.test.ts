import { describe, expect, it } from "vitest";
import {
  computeSessionXp,
  computeXp,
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

describe("computeXp (legacy)", () => {
  it("still awards server-rate XP from a correct count", () => {
    expect(computeXp(5)).toBe(50);
    expect(computeXp(100)).toBe(MAX_XP_PER_SESSION);
  });
});
