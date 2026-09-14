import { describe, expect, it } from "vitest";
import {
  dailyMinuteBudget,
  generatePlan,
  pathHeadline,
  phaseForDay,
  poolsFromCatalog,
  skillGaps,
  weeksUntilExam,
  weightedSkillRing,
  planPreview,
  planStudyDays,
  dailyTaskTarget,
  intensityFromWeeklyXp,
  defaultTaskHref,
  type PlanConfig,
  type PlanContentCatalog,
  type Skill,
} from "./plan";

const baseConfig = (over: Partial<PlanConfig> = {}): PlanConfig => ({
  targetBand: 7,
  examDate: null,
  includeWeekends: false,
  intensity: "standard",
  startDate: "2026-07-06", // Monday
  weeks: 2,
  dailyMinutes: 30,
  version: 2,
  ...over,
});

describe("weeksUntilExam", () => {
  it("defaults to 4 weeks without exam", () => {
    expect(weeksUntilExam("2026-07-06", null)).toBe(4);
  });

  it("clamps short horizons to 1 week", () => {
    expect(weeksUntilExam("2026-07-06", "2026-07-08")).toBe(1);
  });

  it("maps ~6 weeks until exam", () => {
    expect(weeksUntilExam("2026-07-06", "2026-08-17")).toBe(6);
  });

  it("clamps long horizons to 8 weeks", () => {
    expect(weeksUntilExam("2026-07-06", "2027-07-06")).toBe(8);
  });
});

describe("phaseForDay", () => {
  it("starts with diagnose", () => {
    expect(phaseForDay(0, 20)).toBe("diagnose");
  });

  it("ends with taper", () => {
    expect(phaseForDay(19, 20)).toBe("taper");
  });

  it("has build and peak in the middle", () => {
    expect(phaseForDay(5, 20)).toBe("build");
    expect(phaseForDay(12, 20)).toBe("peak");
  });
});

describe("skillGaps", () => {
  it("floors strong skills", () => {
    const gaps = skillGaps(7, { reading: 7.5, listening: 7, writing: 7, speaking: 7 });
    expect(gaps.reading).toBe(0.15);
  });

  it("boosts focus skills", () => {
    const gaps = skillGaps(7, { reading: 6, listening: 6, writing: 6, speaking: 6 }, null, [
      "writing",
    ]);
    expect(gaps.writing).toBeGreaterThan(gaps.reading);
  });

  it("uses currentBand when skill unknown", () => {
    const gaps = skillGaps(7, {}, 5.5);
    expect(gaps.writing).toBeCloseTo(1.5);
  });

  it("prefers a reported section band over the single currentBand", () => {
    // The whole point of asking for four numbers: one self-reported level
    // spreads flat across the skills, so the plan cannot tell Writing from
    // Reading until measured data eventually arrives.
    const gaps = skillGaps(7, {}, 6, [], { writing: 5, reading: 7 });
    expect(gaps.writing).toBeCloseTo(2);
    expect(gaps.reading).toBe(0.15);
  });

  it("still prefers a measured band over a reported one", () => {
    // A drill-measured band is this app's own evidence and outranks the
    // report form, however recent the sitting was.
    const gaps = skillGaps(7, { writing: 6.5 }, null, [], { writing: 5 });
    expect(gaps.writing).toBeCloseTo(0.5);
  });

  it("falls back to currentBand for a section the report omits", () => {
    const gaps = skillGaps(7, {}, 6, [], { writing: 5 });
    expect(gaps.reading).toBeCloseTo(1);
  });
});

describe("weightedSkillRing", () => {
  it("gives more slots to higher-gap skills", () => {
    const gaps = skillGaps(7, {
      reading: 6.5,
      listening: 6.5,
      writing: 5,
      speaking: 6.5,
    });
    const ring = weightedSkillRing(gaps);
    const count = (s: Skill) => ring.filter((x) => x === s).length;
    expect(count("writing")).toBeGreaterThan(count("reading"));
  });
});

describe("dailyMinuteBudget", () => {
  it("scales by intensity", () => {
    expect(dailyMinuteBudget("light", 30)).toBe(23);
    expect(dailyMinuteBudget("standard", 30)).toBe(30);
    expect(dailyMinuteBudget("intense", 30)).toBe(41);
  });
});

describe("generatePlan", () => {
  it("produces tasks with reasons and phases", () => {
    const map = generatePlan(baseConfig({ weeks: 2, targetBand: 7 }), ["writing"], {
      skillBands: { reading: 6.5, listening: 6.5, writing: 5.5, speaking: 6 },
      weakTypes: ["true_false_not_given"],
      dailyMinutes: 30,
    });
    const days = Object.keys(map);
    expect(days.length).toBeGreaterThan(0);
    const all = days.flatMap((d) => map[d]);
    expect(all.length).toBeGreaterThan(0);
    expect(all.every((t) => t.reason && t.phase && t.id)).toBe(true);
  });

  it("skips weekends when includeWeekends is false", () => {
    const map = generatePlan(baseConfig({ weeks: 1, includeWeekends: false }));
    for (const key of Object.keys(map)) {
      const wd = new Date(`${key}T12:00:00`).getDay(); // 0 Sun … 6 Sat
      expect(wd).not.toBe(0);
      expect(wd).not.toBe(6);
    }
  });

  it("still schedules the start day when onboarding lands on a weekend", () => {
    // 2026-07-11 is a Saturday. Sunday should stay empty; Monday onwards fill.
    const map = generatePlan(
      baseConfig({ startDate: "2026-07-11", weeks: 1, includeWeekends: false }),
    );
    expect((map["2026-07-11"] ?? []).length).toBeGreaterThan(0);
    expect(map["2026-07-12"]).toBeUndefined();
    expect((map["2026-07-13"] ?? []).length).toBeGreaterThan(0);
  });

  it("maps onboarding XP picks to intensity", () => {
    expect(intensityFromWeeklyXp(300)).toBe("light");
    expect(intensityFromWeeklyXp(500)).toBe("standard");
    expect(intensityFromWeeklyXp(800)).toBe("intense");
    expect(intensityFromWeeklyXp(Number.NaN)).toBe("standard");
  });

  it("gives writing more of the stretch slots when writing is the gap", () => {
    const countWriting = (focus: Skill) =>
      Object.values(
        generatePlan(baseConfig({ weeks: 4, targetBand: 7, includeWeekends: true }), [focus], {
          skillBands: {
            reading: 6.5,
            listening: 6.5,
            writing: focus === "writing" ? 5 : 6.5,
            speaking: focus === "speaking" ? 5 : 6.5,
          },
          dailyMinutes: 45,
        }),
      )
        .flat()
        .filter((t) => t.type === "writing").length;

    // Focusing writing should surface more writing tasks than focusing speaking.
    expect(countWriting("writing")).toBeGreaterThan(countWriting("speaking"));
  });

  it("schedules three full mock days per week (Mon/Wed/Fri)", () => {
    const map = generatePlan(baseConfig({ weeks: 2, includeWeekends: true }), [], {
      skillBands: { reading: 6, listening: 6, writing: 6, speaking: 6 },
      dailyMinutes: 45,
    });
    const mockDays = Object.entries(map).filter(([, tasks]) =>
      tasks.some((t) => t.isMock),
    );
    // 2 weeks × 3 mock days = 6.
    expect(mockDays.length).toBe(6);
    // Every mock day carries both a reading and a listening full test.
    for (const [, tasks] of mockDays) {
      const mocks = tasks.filter((t) => t.isMock);
      expect(mocks.some((t) => t.type === "reading")).toBe(true);
      expect(mocks.some((t) => t.type === "listening")).toBe(true);
    }
  });

  it("taper days schedule fewer tasks than peak/build", () => {
    const map = generatePlan(
      baseConfig({ weeks: 4, includeWeekends: true, intensity: "standard" }),
      [],
      { skillBands: { reading: 6, listening: 6, writing: 6, speaking: 6 }, dailyMinutes: 40 },
    );
    const keys = Object.keys(map).sort();
    const counts = keys.map((k) => (map[k] ?? []).length);
    const early = counts.slice(2, 8); // skip diagnose edge
    const late = counts.slice(-4, -1); // skip final mock day
    const avg = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / Math.max(1, xs.length);
    expect(avg(late)).toBeLessThanOrEqual(avg(early));
  });
});

describe("pathHeadline", () => {
  it("formats band path", () => {
    expect(pathHeadline(6, 7, "writing", 42)).toBe(
      "Band 6.0 → 7.0 · Writing is the lever · 42 days left",
    );
  });
});

describe("poolsFromCatalog", () => {
  const catalog: PlanContentCatalog = {
    tests: [
      { bookId: "cambridge-15", bookTitle: "Cambridge 15", testNumber: 2 },
      { bookId: "gold-1", bookTitle: "Gold 1", testNumber: 1 },
    ],
    readingDrills: [
      {
        id: "rd-1",
        slug: "true-false-not-given",
        label: "True / False / Not Given",
        title: "Coral reefs",
      },
    ],
    listeningDrills: [
      {
        id: "ld-1",
        slug: "map-labeling",
        label: "Map / Plan Labelling",
        title: "Campus tour",
      },
    ],
  };

  it("uses real book + drill deep links", () => {
    const pools = poolsFromCatalog(catalog);
    expect(pools.reading.some((t) => t.href.includes("cambridge-15") && t.href.includes("/2"))).toBe(
      true,
    );
    expect(pools.reading.some((t) => t.href.includes("id=rd-1"))).toBe(true);
    expect(pools.listening.some((t) => t.href.includes("id=ld-1") && t.href.includes("skill=listening"))).toBe(
      true,
    );
    expect(pools.writing.some((t) => t.href.includes("gold-1"))).toBe(true);
  });

  it("generatePlan prefers catalog hrefs when provided", () => {
    const map = generatePlan(baseConfig({ weeks: 1, includeWeekends: true }), [], {
      catalog,
      skillBands: { reading: 6, listening: 6, writing: 6, speaking: 6 },
    });
    const hrefs = Object.values(map)
      .flat()
      .map((t) => t.href)
      .join(" ");
    expect(hrefs.includes("cambridge-15") || hrefs.includes("gold-1") || hrefs.includes("rd-1") || hrefs.includes("ld-1")).toBe(
      true,
    );
  });
});

describe("defaultTaskHref", () => {
  it("sends custom tasks to the matching surface", () => {
    expect(defaultTaskHref("vocab")).toBe("/vocabulary");
    expect(defaultTaskHref("listening")).toBe("/drills/listening");
    expect(defaultTaskHref("reading")).toBe("/drills/reading");
    expect(defaultTaskHref("writing")).toBe("/tests?skill=Writing");
    expect(defaultTaskHref("speaking")).toBe("/tests?skill=Speaking");
  });
});

describe("planPreview", () => {
  const MONDAY = "2026-07-06";

  it("matches the days generatePlan actually schedules", () => {
    for (const includeWeekends of [false, true]) {
      const preview = planPreview({
        startDate: MONDAY,
        examDate: "2026-08-03", // 4 weeks out
        includeWeekends,
        intensity: "standard",
      });
      const tasks = generatePlan(
        baseConfig({
          startDate: MONDAY,
          examDate: "2026-08-03",
          weeks: 0, // force the exam-date horizon, as the API route does
          includeWeekends,
        }),
      );
      const scheduled = Object.keys(tasks).sort();
      const previewed = preview.days.filter((d) => d.study).map((d) => d.key);
      expect(previewed).toEqual(scheduled);
    }
  });

  it("covers the whole horizon, resting on weekends", () => {
    const p = planPreview({
      startDate: MONDAY,
      examDate: null,
      includeWeekends: false,
      intensity: "standard",
    });
    expect(p.weeks).toBe(4);
    expect(p.days).toHaveLength(28);
    expect(p.studyDays).toBe(20);
    expect(p.days.filter((d) => !d.study)).toHaveLength(8);
    expect(p.endDate).toBe("2026-08-02");
  });

  it("keeps a Saturday start as a study day", () => {
    const p = planPreview({
      startDate: "2026-07-11", // Saturday
      examDate: null,
      includeWeekends: false,
      intensity: "standard",
    });
    expect(p.days[0].study).toBe(true);
    expect(p.days[1].study).toBe(false); // the Sunday after it is not
  });

  it("runs diagnose first and taper last", () => {
    const study = planPreview({
      startDate: MONDAY,
      examDate: null,
      includeWeekends: true,
      intensity: "standard",
    }).days.filter((d) => d.study);
    expect(study[0].phase).toBe("diagnose");
    expect(study[study.length - 1].phase).toBe("taper");
  });

  it("scales the task and minute estimates with intensity", () => {
    const of = (intensity: PlanConfig["intensity"]) =>
      planPreview({ startDate: MONDAY, examDate: null, includeWeekends: false, intensity, dailyMinutes: 40 });
    expect(of("light").totalTasks).toBeLessThan(of("standard").totalTasks);
    expect(of("standard").totalTasks).toBeLessThan(of("intense").totalTasks);
    expect(of("light").dailyMinutes).toBe(30);
    expect(of("intense").dailyMinutes).toBe(54);
  });

  it("survives an unusable start date", () => {
    const p = planPreview({ startDate: "nonsense", examDate: null, includeWeekends: true, intensity: "standard" });
    expect(p.days).toEqual([]);
    expect(p.studyDays).toBe(0);
    expect(p.endDate).toBeNull();
  });
});

describe("planStudyDays", () => {
  it("clamps the horizon to 1-8 weeks", () => {
    expect(planStudyDays("2026-07-06", 99, true)).toHaveLength(56); // 8 weeks
    expect(planStudyDays("2026-07-06", 0, true)).toHaveLength(7); // 1 week
  });
});

describe("dailyTaskTarget", () => {
  it("rises with intensity", () => {
    expect(dailyTaskTarget("light")).toBe(3);
    expect(dailyTaskTarget("standard")).toBe(4);
    expect(dailyTaskTarget("intense")).toBe(5);
  });
});
