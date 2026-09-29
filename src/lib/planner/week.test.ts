import { describe, expect, it } from "vitest";
import { PlanLibrary } from "./library";
import type { PlanContentCatalog, WeekSetup } from "./types";
import { BREAK_MINUTES, buildWeek, clockMinutes, clockString, normalizeWeekSetup, weekSummary } from "./week";

const TYPES = ["true_false_not_given", "matching_headings", "multiple_choice"];

function catalog(): PlanContentCatalog {
  return {
    tests: [1, 2, 3].map((n) => ({
      bookId: "cambridge-18",
      bookTitle: "Cambridge 18",
      testNumber: n,
      parts: { reading: [1, 2, 3], listening: [1, 2, 3, 4], writing: [1, 2], speaking: [1, 2, 3] },
    })),
    readingDrills: TYPES.flatMap((type) =>
      Array.from({ length: 4 }, (_, i) => ({
        id: `${type}-${i}`,
        slug: type.replace(/_/g, "-"),
        label: type,
        title: `${type} ${i}`,
        questionType: type,
        difficulty: "medium" as const,
      })),
    ),
    listeningDrills: TYPES.map((type, i) => ({
      id: `l-${type}`,
      slug: type.replace(/_/g, "-"),
      label: type,
      title: `listening ${type}`,
      questionType: type,
      difficulty: "medium" as const,
      section: (i % 4) + 1,
    })),
    lessons: [],
  };
}

// 2026-09-28 is a Monday, so the mocks land on Saturday and Sunday.
const MONDAY = "2026-09-28";
const DAYS = ["2026-09-28", "2026-09-29", "2026-09-30", "2026-10-01", "2026-10-02", "2026-10-03", "2026-10-04"];

function setup(over: Partial<WeekSetup> = {}): WeekSetup {
  return normalizeWeekSetup({
    listeningDrills: 1,
    readingDrills: 1,
    listeningSections: [4],
    readingPassages: [3],
    vocab: true,
    ...over,
  });
}

const build = (s: WeekSetup) => buildWeek(s, new PlanLibrary({ catalog: catalog(), seed: "t" }), MONDAY);
const practice = (plan: ReturnType<typeof build>) => DAYS.slice(0, 5).flatMap((d) => plan[d] ?? []);

describe("buildWeek", () => {
  it("plans all seven days, no more", () => {
    expect(Object.keys(build(setup())).sort()).toEqual(DAYS);
  });

  it("puts a full Listening + Reading mock of the same test on each of the last two days", () => {
    const plan = build(setup());
    for (const day of DAYS.slice(5)) {
      const mock = plan[day].filter((t) => t.isMock);
      expect(mock.map((t) => t.type)).toEqual(["listening", "reading"]);
      const [l, r] = mock.map((t) => t.href.split("/").slice(3).join("/"));
      expect(l).toBe(r);
    }
  });

  it("keeps drills and parts off the mock days", () => {
    const plan = build(setup({ listeningDrills: 3, readingDrills: 3 }));
    for (const day of DAYS.slice(5)) {
      expect(plan[day].filter((t) => t.rung === "drill" || t.rung === "section")).toHaveLength(0);
    }
  });

  it("gives the asked-for Listening and Reading drills on each practice day", () => {
    const plan = build(setup({ listeningDrills: 2, readingDrills: 1, listeningSections: [], readingPassages: [] }));
    for (const day of DAYS.slice(0, 5)) {
      const drills = plan[day].filter((t) => t.rung === "drill");
      expect(drills.filter((t) => t.type === "listening")).toHaveLength(2);
      expect(drills.filter((t) => t.type === "reading")).toHaveLength(1);
    }
  });

  it("practises exactly the chosen section and passage, taking turns", () => {
    const parts = practice(build(setup({ listeningDrills: 0, readingDrills: 0, vocab: false })));
    expect(parts.map((t) => `${t.type}:${t.section}`)).toEqual([
      "listening:4",
      "reading:3",
      "listening:4",
      "reading:3",
      "listening:4",
    ]);
    for (const t of parts) expect(t.href).toMatch(new RegExp(`\\?part=${t.section}$`));
  });

  it("fits in every chosen part when there are more than five", () => {
    const parts = practice(
      build(setup({ listeningDrills: 0, readingDrills: 0, vocab: false, listeningSections: [1, 2, 3, 4], readingPassages: [1, 2, 3] })),
    );
    const seen = new Set(parts.map((t) => `${t.type}:${t.section}`));
    expect(seen.size).toBe(7);
  });

  it("skips part practice when none is chosen", () => {
    const parts = practice(build(setup({ listeningSections: [], readingPassages: [] }))).filter((t) => t.rung === "section");
    expect(parts).toHaveLength(0);
  });

  it("adds vocabulary last on every day when asked", () => {
    const plan = build(setup());
    for (const day of DAYS) expect(plan[day].at(-1)?.type).toBe("vocab");
  });

  it("never repeats a task id", () => {
    const ids = Object.values(build(setup({ listeningDrills: 3, readingDrills: 3 }))).flat().map((t) => t.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("lays each day end to end from the start time, with a break between", () => {
    for (const day of Object.values(build(setup({ startTime: "07:30" })))) {
      expect(day[0].at).toBe("07:30");
      for (let i = 1; i < day.length; i++) {
        const prev = day[i - 1];
        const [h, m] = prev.at!.split(":").map(Number);
        expect(day[i].at).toBe(clockString(h * 60 + m + prev.minutes! + BREAK_MINUTES));
      }
    }
  });

  it("never runs a late day past midnight", () => {
    const plan = build(setup({ startTime: "23:30", listeningDrills: 3, readingDrills: 3 }));
    for (const t of Object.values(plan).flat()) expect(clockMinutes(t.at)).not.toBeNull();
  });
});

describe("normalizeWeekSetup", () => {
  it("clamps counts and drops parts the paper does not have", () => {
    const s = normalizeWeekSetup({ listeningDrills: 40, readingDrills: -2, listeningSections: [0, 4, 9], readingPassages: [4, 1] });
    expect(s).toMatchObject({ listeningDrills: 3, readingDrills: 0, listeningSections: [4], readingPassages: [1] });
  });

  it("reads an answer from the old dialog as the defaults", () => {
    const s = normalizeWeekSetup({ days: [1, 2], skills: ["writing"], drillsPerDay: 2, mocks: 1, mockPart: 2 });
    expect(s).toMatchObject({ listeningDrills: 1, readingDrills: 1, listeningSections: [4], readingPassages: [3] });
  });

  it("keeps a real start time, snapped to five minutes, and defaults anything else", () => {
    expect(normalizeWeekSetup({ startTime: "06:07" }).startTime).toBe("06:05");
    expect(normalizeWeekSetup({ startTime: "25:00" }).startTime).toBe("19:00");
    expect(normalizeWeekSetup({}).startTime).toBe("19:00");
  });
});

describe("weekSummary", () => {
  it("counts drills, parts and the two mocks the way buildWeek will", () => {
    const sum = weekSummary(setup({ listeningDrills: 1, readingDrills: 2 }));
    expect(sum).toMatchObject({ drills: 15, parts: 5, mocks: 2 });
    expect(sum.minutesPerPracticeDay).toBeGreaterThan(0);
  });
});
