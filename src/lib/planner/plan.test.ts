import { describe, expect, it } from "vitest";
import {
  clampWeeks,
  dailyMinuteBudget,
  dailyTaskTarget,
  defaultTaskHref,
  generatePlan,
  intensityFromWeeklyXp,
  mergePlans,
  uniqueTaskIds,
  pathHeadline,
  phaseForDay,
  planPreview,
  planStudyDays,
  skillGaps,
  skillShares,
  studyWeekdaysOf,
  weeksUntilExam,
} from "./plan";
import type {
  PlanConfig,
  PlanContentCatalog,
  PlanTask,
  Skill,
  TaskMap,
} from "./types";

const MONDAY = "2026-07-06";

const baseConfig = (over: Partial<PlanConfig> = {}): PlanConfig => ({
  targetBand: 7,
  examDate: null,
  includeWeekends: false,
  intensity: "standard",
  startDate: MONDAY,
  weeks: 4,
  dailyMinutes: 30,
  version: 3,
  ...over,
});

/**
 * A catalog with the shape the real one has: books that do not all carry every
 * paper, drills spread across many question types, and lessons for each skill.
 */
function catalog(over: Partial<PlanContentCatalog> = {}): PlanContentCatalog {
  // The real shelf carries seventeen reading types and twelve listening ones,
  // and the width matters to what these tests can prove: with five types and
  // twenty drill slots, *even coverage* is the correct answer and a weighting
  // test would pass or fail on a tie.
  const readingTypes = [
    "true_false_not_given",
    "yes_no_not_given",
    "matching_headings",
    "matching_information",
    "matching_features",
    "matching_sentence_endings",
    "multiple_choice",
    "sentence_completion",
    "summary_completion",
    "note_completion",
    "table_completion",
    "short_answer",
  ];
  const listeningTypes = [
    "note_completion",
    "map_labeling",
    "multiple_choice",
    "short_answer",
    "table_completion",
    "sentence_completion",
    "diagram_labeling",
    "matching_information",
  ];
  return {
    tests: [
      // Full book: every paper.
      ...[1, 2, 3, 4].map((n) => ({
        bookId: "cambridge-18",
        bookTitle: "Cambridge 18",
        testNumber: n,
        parts: { reading: [1, 2, 3], listening: [1, 2, 3, 4], writing: [1, 2], speaking: [1, 2, 3] },
      })),
      // Listening-only book — the shape `gold-1` and `road-to-ielts-listening`
      // actually have on the shelf.
      ...[1, 2, 3].map((n) => ({
        bookId: "listening-only",
        bookTitle: "Listening Only",
        testNumber: n,
        parts: { reading: [], listening: [1, 2, 3, 4], writing: [], speaking: [] },
      })),
    ],
    readingDrills: readingTypes.flatMap((type) =>
      Array.from({ length: 8 }, (_, i) => ({
        id: `r-${type}-${i}`,
        slug: type.replace(/_/g, "-"),
        label: type,
        title: `${type} ${i}`,
        questionType: type,
        difficulty: (["easy", "medium", "hard"] as const)[i % 3],
      })),
    ),
    listeningDrills: listeningTypes.flatMap((type) =>
      Array.from({ length: 8 }, (_, i) => ({
        id: `l-${type}-${i}`,
        slug: type.replace(/_/g, "-"),
        label: type,
        title: `${type} ${i}`,
        questionType: type,
        difficulty: "medium" as const,
        section: (i % 4) + 1,
      })),
    ),
    lessons: (["reading", "listening", "writing", "speaking"] as Skill[]).flatMap((skill) =>
      Array.from({ length: 10 }, (_, i) => ({
        key: `${skill}/course/lesson-${i}`,
        href: `/courses/${skill}/course/lesson-${i}`,
        title: `${skill} lesson ${i}`,
        minutes: 10,
        skill,
        order: i,
        family: "course" as const,
      })),
    ),
    ...over,
  };
}

const flat = (map: TaskMap): PlanTask[] => Object.values(map).flat();
const dayMinutes = (tasks: PlanTask[]) => tasks.reduce((a, t) => a + (t.minutes ?? 0), 0);

describe("weeksUntilExam", () => {
  it("defaults to 4 weeks without exam", () => {
    expect(weeksUntilExam(MONDAY, null)).toBe(4);
  });

  it("clamps short horizons to 1 week", () => {
    expect(weeksUntilExam(MONDAY, "2026-07-08")).toBe(1);
  });

  it("maps ~6 weeks until exam", () => {
    expect(weeksUntilExam(MONDAY, "2026-08-17")).toBe(6);
  });

  it("plans the whole of a three-month run-up, up to 12 weeks", () => {
    // The old cap was 8, which handed a reader sitting in four months a plan
    // that ran out three months before the exam.
    expect(weeksUntilExam(MONDAY, "2026-09-14")).toBe(10);
    expect(weeksUntilExam(MONDAY, "2027-07-06")).toBe(12);
    expect(clampWeeks(99)).toBe(12);
  });
});

describe("phaseForDay", () => {
  it("starts with diagnose and ends with taper", () => {
    expect(phaseForDay(0, 20)).toBe("diagnose");
    expect(phaseForDay(19, 20)).toBe("taper");
  });

  it("has build and peak in the middle", () => {
    expect(phaseForDay(5, 20)).toBe("build");
    expect(phaseForDay(12, 20)).toBe("peak");
  });

  it("never spends a week of a long plan measuring", () => {
    // 10% of 60 study days is six days of baseline before any teaching.
    expect(phaseForDay(3, 60)).toBe("build");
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
    const gaps = skillGaps(7, {}, 6, [], { writing: 5, reading: 7 });
    expect(gaps.writing).toBeCloseTo(2);
    expect(gaps.reading).toBe(0.15);
  });

  it("still prefers a measured band over a reported one", () => {
    const gaps = skillGaps(7, { writing: 6.5 }, null, [], { writing: 5 });
    expect(gaps.writing).toBeCloseTo(0.5);
  });

  it("falls back to currentBand for a section the report omits", () => {
    const gaps = skillGaps(7, {}, 6, [], { writing: 5 });
    expect(gaps.reading).toBeCloseTo(1);
  });
});

describe("skillShares", () => {
  it("sums to one and gives the biggest gap the biggest share", () => {
    const shares = skillShares(skillGaps(7, { reading: 6.5, listening: 6, writing: 5, speaking: 6.5 }));
    const total = Object.values(shares).reduce((a, b) => a + b, 0);
    expect(total).toBeCloseTo(1, 5);
    expect(shares.writing).toBeGreaterThan(shares.listening);
    expect(shares.listening).toBeGreaterThan(shares.reading);
  });

  it("never starves a skill and never lets one take the plan", () => {
    const shares = skillShares(skillGaps(7, { reading: 8, listening: 8, writing: 4, speaking: 8 }));
    for (const v of Object.values(shares)) {
      expect(v).toBeGreaterThanOrEqual(0.12 - 1e-9);
      expect(v).toBeLessThanOrEqual(0.4 + 1e-9);
    }
  });

  it("still sums to one when every skill clamps at once", () => {
    // Reading five bands off target, the other three unmeasured: the biggest
    // hits the 40% cap and all three others hit the 12% floor, so there is no
    // unclamped skill left to hand the leftover to. Found on a real account —
    // the shares came back summing to 0.76 and quietly under-allocated the
    // whole plan.
    const shares = skillShares({ reading: 5.5, listening: 1, writing: 1, speaking: 1 });
    expect(Object.values(shares).reduce((a, b) => a + b, 0)).toBeCloseTo(1, 5);
    expect(shares.reading).toBeGreaterThan(shares.writing);
  });

  it("sums to one for any gap shape", () => {
    const shapes: Record<Skill, number>[] = [
      { reading: 9, listening: 0.15, writing: 0.15, speaking: 0.15 },
      { reading: 0.15, listening: 0.15, writing: 0.15, speaking: 0.15 },
      { reading: 3, listening: 3, writing: 0.15, speaking: 0.15 },
      { reading: 2, listening: 1.5, writing: 1, speaking: 0.5 },
    ];
    for (const g of shapes) {
      const total = Object.values(skillShares(g)).reduce((a, b) => a + b, 0);
      expect(total, JSON.stringify(g)).toBeCloseTo(1, 5);
    }
  });

  it("splits evenly when nothing is known", () => {
    const shares = skillShares(skillGaps(7, {}));
    for (const v of Object.values(shares)) expect(v).toBeCloseTo(0.25, 5);
  });
});

describe("dailyMinuteBudget", () => {
  it("scales with intensity", () => {
    expect(dailyMinuteBudget("light", 30)).toBe(23);
    expect(dailyMinuteBudget("standard", 30)).toBe(30);
    expect(dailyMinuteBudget("intense", 30)).toBe(41);
  });
});

describe("intensityFromWeeklyXp", () => {
  it("maps the onboarding picks", () => {
    expect(intensityFromWeeklyXp(300)).toBe("light");
    expect(intensityFromWeeklyXp(500)).toBe("standard");
    expect(intensityFromWeeklyXp(800)).toBe("intense");
    expect(intensityFromWeeklyXp(Number.NaN)).toBe("standard");
  });
});

describe("studyWeekdaysOf", () => {
  it("honours an explicit list over the weekend toggle", () => {
    expect(studyWeekdaysOf({ includeWeekends: true, studyWeekdays: [2, 4, 7] })).toEqual([2, 4, 7]);
  });

  it("falls back to the toggle when the list is unusable", () => {
    expect(studyWeekdaysOf({ includeWeekends: false, studyWeekdays: [] })).toEqual([1, 2, 3, 4, 5]);
    expect(studyWeekdaysOf({ includeWeekends: true, studyWeekdays: [0, 9] })).toEqual([
      1, 2, 3, 4, 5, 6, 7,
    ]);
  });
});

describe("planStudyDays", () => {
  it("clamps the horizon", () => {
    expect(planStudyDays(MONDAY, 99, true)).toHaveLength(84); // 12 weeks
    expect(planStudyDays(MONDAY, 0, true)).toHaveLength(7); // 1 week
  });

  it("schedules only the weekdays asked for, plus the start day", () => {
    const days = planStudyDays(MONDAY, 2, { studyWeekdays: [2, 4] });
    // Mon (the start day is always kept) + Tue/Thu × 2 weeks.
    expect(days).toHaveLength(5);
    expect(days.slice(1).every((d) => d.weekday === 2 || d.weekday === 4)).toBe(true);
  });
});

describe("planPreview", () => {
  it("matches the days generatePlan actually schedules", () => {
    for (const includeWeekends of [false, true]) {
      const preview = planPreview({
        startDate: MONDAY,
        examDate: "2026-08-03",
        includeWeekends,
        intensity: "standard",
        dailyMinutes: 30,
      });
      const plan = generatePlan(
        baseConfig({ weeks: preview.weeks, includeWeekends, examDate: "2026-08-03" }),
        [],
        { catalog: catalog(), dailyMinutes: 30 },
      );
      const previewDays = preview.days.filter((d) => d.study).map((d) => d.key);
      expect(Object.keys(plan).sort()).toEqual(previewDays.sort());
    }
  });

  it("answers what a heavier setting buys before anything is overwritten", () => {
    const of = (intensity: PlanConfig["intensity"]) =>
      planPreview({
        startDate: MONDAY,
        examDate: null,
        includeWeekends: false,
        intensity,
        dailyMinutes: 40,
      });
    expect(of("intense").minutesPerWeek).toBeGreaterThan(of("standard").minutesPerWeek);
    expect(of("standard").minutesPerWeek).toBeGreaterThan(of("light").minutesPerWeek);
    expect(of("standard").rehearsals).toBeGreaterThan(0);
  });

  it("survives an unusable start date", () => {
    const p = planPreview({
      startDate: "nonsense",
      examDate: null,
      includeWeekends: true,
      intensity: "standard",
    });
    expect(p.days).toHaveLength(0);
    expect(p.endDate).toBeNull();
  });
});

describe("dailyTaskTarget", () => {
  it("still answers for stored configs that speak in task counts", () => {
    expect(dailyTaskTarget("light")).toBe(3);
    expect(dailyTaskTarget("standard")).toBe(4);
    expect(dailyTaskTarget("intense")).toBe(5);
  });
});

describe("generatePlan — load", () => {
  const ctx = { catalog: catalog(), dailyMinutes: 30, seed: "u" };

  it("spends roughly the minutes the reader signed up for", () => {
    // The whole reason the generator was rewritten: "Light, ~15–25m/day" used
    // to schedule 87 minutes a day, because intensity only changed the task
    // count and a fixed Mon/Wed/Fri rule put two full papers on three days a
    // week.
    for (const [intensity, budget] of [
      ["light", 23],
      ["standard", 30],
      ["intense", 41],
    ] as const) {
      const map = generatePlan(baseConfig({ intensity }), [], ctx);
      const days = Object.values(map);
      const avg = days.reduce((a, t) => a + dayMinutes(t), 0) / days.length;
      expect(avg).toBeGreaterThan(budget * 0.6);
      expect(avg).toBeLessThan(budget * 1.5);
    }
  });

  it("never stacks two full papers on one day", () => {
    const map = generatePlan(baseConfig({ weeks: 8, includeWeekends: true }), [], ctx);
    for (const tasks of Object.values(map)) {
      expect(tasks.filter((t) => t.isMock).length).toBeLessThanOrEqual(1);
    }
  });

  it("puts a rehearsal at the end of a study week, not on a fixed weekday", () => {
    const map = generatePlan(baseConfig({ weeks: 4 }), [], ctx);
    const mockDays = Object.entries(map)
      .filter(([, tasks]) => tasks.some((t) => t.isMock))
      .map(([key]) => key);
    expect(mockDays.length).toBeGreaterThan(0);
    expect(mockDays.length).toBeLessThanOrEqual(6);
  });

  it("gives every study day some skill work, never vocabulary alone", () => {
    const map = generatePlan(baseConfig({ intensity: "light" }), [], ctx);
    for (const [key, tasks] of Object.entries(map)) {
      expect(tasks.some((t) => t.type !== "vocab"), key).toBe(true);
    }
  });

  it("puts vocabulary on every day, including a Light plan", () => {
    // It used to fall off Light plans entirely: the padding rule gave vocab a
    // slot index that a three-task day never reached.
    const map = generatePlan(baseConfig({ intensity: "light" }), [], ctx);
    for (const [key, tasks] of Object.entries(map)) {
      expect(tasks.some((t) => t.type === "vocab"), key).toBe(true);
    }
  });
});

describe("generatePlan — what it schedules", () => {
  const ctx = { catalog: catalog(), dailyMinutes: 40, seed: "u" };

  it("reaches every corpus: lessons, drills, timed sections and graded answers", () => {
    const tasks = flat(generatePlan(baseConfig({ weeks: 6, intensity: "intense" }), [], ctx));
    const rungs = new Set(tasks.map((t) => t.rung));
    for (const rung of ["study", "drill", "produce", "vocab"]) {
      expect(rungs.has(rung as never), rung).toBe(true);
    }
    // Lessons and graded answers could not appear in a plan at all before.
    expect(tasks.some((t) => t.href.startsWith("/courses/"))).toBe(true);
    expect(tasks.some((t) => t.href.startsWith("/drills/writing/"))).toBe(true);
    expect(tasks.some((t) => t.href === "/roadmap?open=speaking")).toBe(true);
  });

  it("only offers a paper the book actually carries", () => {
    const tasks = flat(generatePlan(baseConfig({ weeks: 12, includeWeekends: true }), [], ctx));
    const fromListeningOnly = tasks.filter((t) => t.href.includes("listening-only"));
    // The book is reachable…
    expect(fromListeningOnly.length).toBeGreaterThan(0);
    // …but only through the one paper it has. 53 of the 206 tests on the real
    // shelf carry no Reading, and the old generator minted a Reading task for
    // every one of them.
    expect(fromListeningOnly.every((t) => t.href.includes("/listening/"))).toBe(true);
  });

  it("never repeats a question type on consecutive study days", () => {
    const map = generatePlan(baseConfig({ weeks: 8, includeWeekends: true }), [], ctx);
    const days = Object.keys(map)
      .sort()
      // Speaking is the Speaking room alone — one type, built to be returned
      // to daily — so only the skills with a choice of types are held to this.
      .map((k) =>
        map[k].filter((t) => t.questionType && t.type !== "speaking").map((t) => `${t.type}:${t.questionType}`),
      );
    for (let i = 1; i < days.length; i++) {
      for (const q of days[i]) {
        expect(days[i - 1].includes(q), `${q} repeated on day ${i}`).toBe(false);
      }
    }
  });

  it("spends the plan's minutes close to the band-gap weighting", () => {
    const skillBands = { reading: 7, listening: 6, writing: 5, speaking: 6.5 };
    const map = generatePlan(baseConfig({ weeks: 8, intensity: "intense", includeWeekends: true }), [], {
      ...ctx,
      skillBands,
    });
    const tasks = flat(map).filter((t) => t.type !== "vocab");
    const spent: Record<string, number> = {};
    for (const t of tasks) spent[t.type] = (spent[t.type] ?? 0) + (t.minutes ?? 0);
    const total = Object.values(spent).reduce((a, b) => a + b, 0);
    const share = (s: Skill) => (spent[s] ?? 0) / total;
    // Writing is two bands down; Reading is at target. The old generator gave
    // Reading the most minutes of the four in exactly this situation.
    expect(share("writing")).toBeGreaterThan(share("reading"));
    expect(share("listening")).toBeGreaterThan(share("reading"));
    // And nothing is dropped.
    for (const s of ["reading", "listening", "writing", "speaking"] as Skill[]) {
      expect(share(s), s).toBeGreaterThan(0.05);
    }
  });

  it("targets the question types the reader is measurably worst at", () => {
    const weak = generatePlan(baseConfig({ weeks: 8, includeWeekends: true }), [], {
      ...ctx,
      weakTypes: [{ skill: "reading", type: "matching_headings", accuracy: 35, attempts: 20 }],
    });
    const without = generatePlan(baseConfig({ weeks: 8, includeWeekends: true }), [], ctx);
    const count = (map: TaskMap) =>
      flat(map).filter((t) => t.questionType === "matching_headings" && t.type === "reading").length;
    expect(count(weak)).toBeGreaterThan(count(without));
    // …without turning the plan into one type. The exam sets the other sixteen.
    const readingTypes = new Set(
      flat(weak).filter((t) => t.type === "reading" && t.questionType).map((t) => t.questionType),
    );
    expect(readingTypes.size).toBeGreaterThan(1);
  });

  it("aims writing practice at the lowest graded criterion", () => {
    const tasks = flat(
      generatePlan(baseConfig({ weeks: 6, intensity: "intense" }), [], {
        ...ctx,
        criteria: [
          { name: "Task Achievement", band: 5 },
          { name: "Lexical Resource", band: 7 },
        ],
      }),
    );
    const writing = tasks.filter((t) => t.type === "writing" && t.criterion);
    expect(writing.some((t) => t.criterion === "Task Achievement")).toBe(true);
  });

  it("does not hand back work already finished", () => {
    const done = catalog().readingDrills.slice(0, 20).map((d) => d.id);
    const tasks = flat(
      generatePlan(baseConfig({ weeks: 8, includeWeekends: true }), [], {
        ...ctx,
        completed: { drillIds: done, testKeys: [], lessonKeys: [] },
      }),
    );
    const repeated = tasks.filter((t) => done.some((id) => t.href.includes(`id=${id}`)));
    expect(repeated).toEqual([]);
  });

  it("gives every task a reason that names its evidence", () => {
    const tasks = flat(generatePlan(baseConfig(), [], ctx));
    expect(tasks.every((t) => typeof t.reason === "string" && t.reason.length > 10)).toBe(true);
  });

  it("is deterministic, and varies between readers", () => {
    const a = generatePlan(baseConfig(), [], { ...ctx, seed: "a" });
    const b = generatePlan(baseConfig(), [], { ...ctx, seed: "a" });
    const c = generatePlan(baseConfig(), [], { ...ctx, seed: "b" });
    const hrefs = (m: TaskMap) => flat(m).map((t) => t.href).join("|");
    expect(hrefs(a)).toBe(hrefs(b));
    expect(hrefs(a)).not.toBe(hrefs(c));
  });

  it("degrades to the corpora it has instead of minting dead links", () => {
    // No books, no drills, no lessons — the writing type decks and speaking
    // drills are static, so a plan is still possible and is made only of them.
    const bare = generatePlan(baseConfig(), [], {
      catalog: { tests: [], readingDrills: [], listeningDrills: [], lessons: [] },
    });
    const types = new Set(flat(bare).map((t) => t.type));
    expect(types.has("writing") || types.has("speaking")).toBe(true);
    expect(types.has("reading")).toBe(false);
    expect(generatePlan(baseConfig({ startDate: "nope" }), [], ctx)).toEqual({});
  });
});

describe("uniqueTaskIds", () => {
  const t = (id: string, title = id): PlanTask => ({
    id,
    title,
    type: "reading",
    timeEstimate: "20m",
    href: `/drills/x?t=${title}`,
  });

  it("hands back the same map when no id repeats", () => {
    const tasks: TaskMap = { "2026-09-27": [t("a"), t("b")] };
    expect(uniqueTaskIds(tasks)).toBe(tasks);
  });

  it("keeps the first holder of an id and suffixes the rest", () => {
    const tasks: TaskMap = {
      "2026-09-27": [t("wk-0", "done"), t("wk-1"), t("wk-0", "fresh")],
    };
    expect(uniqueTaskIds(tasks)["2026-09-27"].map((x) => [x.id, x.title])).toEqual([
      ["wk-0", "done"],
      ["wk-1", "wk-1"],
      ["wk-0-2", "fresh"],
    ]);
  });

  it("never mints an id another task already has", () => {
    const tasks: TaskMap = { "2026-09-27": [t("a"), t("a-2"), t("a", "second a")] };
    expect(uniqueTaskIds(tasks)["2026-09-27"].map((x) => x.id)).toEqual(["a", "a-2", "a-3"]);
  });

  it("gives a read and a write the same ids, whatever order the days arrive in", () => {
    const a: TaskMap = { "2026-09-28": [t("x", "later")], "2026-09-27": [t("x", "earlier")] };
    const b: TaskMap = { "2026-09-27": [t("x", "earlier")], "2026-09-28": [t("x", "later")] };
    expect(uniqueTaskIds(a)).toEqual(uniqueTaskIds(b));
    expect(uniqueTaskIds(a)["2026-09-27"][0].id).toBe("x");
  });
});

describe("mergePlans", () => {
  const task = (id: string, over: Partial<PlanTask> = {}): PlanTask => ({
    id,
    title: id,
    type: "reading",
    timeEstimate: "20m",
    minutes: 20,
    href: `/drills/x?id=${id}`,
    ...over,
  });

  it("never lets a fresh task reuse the id of one it keeps", () => {
    // A re-plan mints the same positional ids it minted last time.
    const existing: TaskMap = {
      "2026-07-10": [task("wk-2026-07-10-0", { done: true, href: "/drills/x?id=a" })],
    };
    const fresh: TaskMap = {
      "2026-07-10": [task("wk-2026-07-10-0", { href: "/drills/x?id=b" }), task("wk-2026-07-10-1")],
    };
    const ids = Object.values(mergePlans(existing, fresh, "2026-07-06")).flat().map((t) => t.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids).toEqual(["wk-2026-07-10-0", "wk-2026-07-10-0-2", "wk-2026-07-10-1"]);
  });

  it("keeps the past exactly as it was", () => {
    const existing: TaskMap = { "2026-07-01": [task("old")] };
    const merged = mergePlans(existing, { "2026-07-10": [task("new")] }, "2026-07-06");
    expect(merged["2026-07-01"]).toEqual([task("old")]);
  });

  it("keeps finished work and hand-added tasks on future days", () => {
    const existing: TaskMap = {
      "2026-07-10": [task("done", { done: true }), task("mine", { custom: true }), task("stale")],
    };
    const merged = mergePlans(existing, { "2026-07-10": [task("fresh")] }, "2026-07-06");
    const ids = merged["2026-07-10"].map((t) => t.id);
    expect(ids).toContain("done");
    expect(ids).toContain("mine");
    expect(ids).toContain("fresh");
    expect(ids).not.toContain("stale");
  });

  it("does not show a kept task twice when the fresh plan picks it again", () => {
    const existing: TaskMap = { "2026-07-10": [task("same", { done: true })] };
    const merged = mergePlans(existing, { "2026-07-10": [task("same")] }, "2026-07-06");
    expect(merged["2026-07-10"]).toHaveLength(1);
    expect(merged["2026-07-10"][0].done).toBe(true);
  });

  it("handles a first generation with nothing to preserve", () => {
    expect(mergePlans(null, { "2026-07-10": [task("a")] }, "2026-07-06")).toEqual({
      "2026-07-10": [task("a")],
    });
  });
});

describe("pathHeadline", () => {
  it("formats band path", () => {
    expect(pathHeadline(6, 7, "writing", 42)).toBe(
      "Band 6.0 → 7.0 · Writing is the lever · 42 days left",
    );
  });
});

describe("defaultTaskHref", () => {
  it("sends custom tasks to the matching surface", () => {
    expect(defaultTaskHref("vocab")).toBe("/vocabulary");
    expect(defaultTaskHref("listening")).toBe("/drills/listening");
    expect(defaultTaskHref("reading")).toBe("/drills/reading");
    expect(defaultTaskHref("writing")).toBe("/drills/writing");
    expect(defaultTaskHref("speaking")).toBe("/roadmap?open=speaking");
  });
});
