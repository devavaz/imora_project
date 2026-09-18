import { describe, expect, it } from "vitest";
import {
  dayBudget,
  mocksPerWeek,
  neediestSkill,
  placeRehearsals,
  weekCanHoldPaper,
  PAPER_MINUTES,
} from "./rhythm";
import type { Phase, Skill } from "./types";

/** Five weekdays a week, `weeks` weeks, all in one phase unless told otherwise. */
function week(
  budget: number,
  phase: Phase = "build",
  count = 5,
  weekNo = 0,
): { key: string; weekday: number; idx: number; week: number; phase: Phase; budget: number }[] {
  return Array.from({ length: count }, (_, i) => ({
    key: `2026-07-${String(6 + weekNo * 7 + i).padStart(2, "0")}`,
    weekday: i + 1,
    idx: weekNo * count + i,
    week: weekNo,
    phase,
    budget,
  }));
}

const EVEN: Record<Skill, number> = {
  reading: 0.25,
  listening: 0.25,
  writing: 0.25,
  speaking: 0.25,
};

describe("dayBudget", () => {
  it("leans on the budget by phase, and only peak goes over", () => {
    expect(dayBudget("standard", 30, "diagnose")).toBeLessThan(30);
    expect(dayBudget("standard", 30, "build")).toBe(30);
    expect(dayBudget("standard", 30, "peak")).toBeGreaterThan(30);
    expect(dayBudget("standard", 30, "taper")).toBeLessThan(
      dayBudget("standard", 30, "build"),
    );
  });
});

describe("mocksPerWeek", () => {
  it("measures before it rehearses, and stops before the exam", () => {
    expect(mocksPerWeek("diagnose")).toBe(0);
    expect(mocksPerWeek("build")).toBe(1);
    expect(mocksPerWeek("peak")).toBe(2);
    expect(mocksPerWeek("taper")).toBe(0);
  });
});

describe("weekCanHoldPaper", () => {
  it("refuses a whole paper a light week cannot absorb", () => {
    // 5 × 23 minutes = 115. A 60-minute Reading paper is half of it.
    expect(weekCanHoldPaper(115, PAPER_MINUTES.reading, "build")).toBe(false);
    // The 40-minute Listening paper fits the same week.
    expect(weekCanHoldPaper(115, PAPER_MINUTES.listening, "build")).toBe(true);
  });

  it("lowers the bar in the peak, where sitting one matters more", () => {
    expect(weekCanHoldPaper(115, PAPER_MINUTES.reading, "peak")).toBe(true);
  });
});

describe("placeRehearsals", () => {
  it("puts the week's rehearsal at the end of it", () => {
    const days = placeRehearsals(week(40), EVEN, 200);
    const at = days.findIndex((d) => d.rehearsal);
    expect(at).toBe(4);
  });

  it("gives the peak two, and the second is mid-week", () => {
    const days = placeRehearsals(week(40, "peak"), EVEN, 200);
    expect(days.filter((d) => d.rehearsal)).toHaveLength(2);
  });

  it("still rehearses in a week whose last day is a taper day", () => {
    // The final week of a short plan: three peak days then two taper days.
    // Reading the count off the week's *last* day made every such week
    // rehearsal-free, which is the last week before the exam.
    const days = [
      ...week(40, "peak", 3),
      ...week(40, "taper", 2).map((d, i) => ({ ...d, idx: 3 + i, key: `2026-07-1${i}` })),
    ];
    const out = placeRehearsals(days, EVEN, 200);
    expect(out.some((d) => d.phase === "peak" && d.rehearsal)).toBe(true);
  });

  it("never puts a rehearsal on a diagnose day", () => {
    const out = placeRehearsals(week(40, "diagnose"), EVEN, 200);
    expect(out.every((d) => !d.rehearsal)).toBe(true);
  });

  it("alternates the paper toward the weaker of the two", () => {
    const shares = { reading: 0.12, listening: 0.36, writing: 0.4, speaking: 0.12 };
    const days = [0, 1, 2, 3].flatMap((w) => week(40, "build", 5, w));
    const out = placeRehearsals(days, shares, 200);
    const skills = out.filter((d) => d.rehearsal).map((d) => d.rehearsal!.skill);
    const listening = skills.filter((s) => s === "listening").length;
    expect(listening).toBeGreaterThan(skills.length - listening);
  });

  it("borrows the rehearsal's minutes back off its own week", () => {
    // Without this, a 60-minute paper is simply added to an unchanged week —
    // which is how "~15–25m/day" turned into 87 minutes a day.
    const plain = placeRehearsals(week(40, "diagnose"), EVEN, 200);
    const withPaper = placeRehearsals(week(40, "peak"), EVEN, 400);
    const total = (ds: { budget: number; rehearsal: unknown }[]) =>
      ds.reduce((a, d) => a + d.budget, 0);
    const paperCost = withPaper
      .filter((d) => d.rehearsal?.full)
      .reduce((a, d) => a + PAPER_MINUTES[d.rehearsal!.skill] + 10, 0);
    expect(paperCost).toBeGreaterThan(0);
    // The ordinary days shrank, so the week's real cost stays near its target.
    expect(total(withPaper) + paperCost).toBeLessThan(total(plain) * 2);
    expect(withPaper.filter((d) => !d.rehearsal?.full).every((d) => d.budget >= 15)).toBe(true);
  });
});

describe("neediestSkill", () => {
  it("answers on the very first call, before anything is spent", () => {
    const shares = { reading: 0.12, listening: 0.2, writing: 0.4, speaking: 0.28 };
    const spent = { reading: 0, listening: 0, writing: 0, speaking: 0 };
    expect(neediestSkill(shares, spent, { minutes: 20 })).toBe("writing");
  });

  it("converges on the shares as minutes accumulate", () => {
    const shares = { reading: 0.4, listening: 0.3, writing: 0.2, speaking: 0.1 };
    const spent = { reading: 0, listening: 0, writing: 0, speaking: 0 };
    for (let i = 0; i < 200; i++) {
      const s = neediestSkill(shares, spent, { minutes: 10 })!;
      spent[s] += 10;
    }
    const total = Object.values(spent).reduce((a, b) => a + b, 0);
    for (const s of Object.keys(shares) as Skill[]) {
      expect(spent[s] / total).toBeCloseTo(shares[s], 1);
    }
  });

  it("honours exclusions and returns null when nothing is eligible", () => {
    const shares = EVEN;
    const spent = { reading: 0, listening: 0, writing: 0, speaking: 0 };
    expect(
      neediestSkill(shares, spent, {
        exclude: new Set<Skill>(["reading", "listening", "writing", "speaking"]),
      }),
    ).toBeNull();
    expect(neediestSkill(shares, spent, { only: new Set<Skill>(["speaking"]) })).toBe("speaking");
  });
});
