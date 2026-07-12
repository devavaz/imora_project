import { DateTime } from "luxon";

// ── Types (client-safe) ──────────────────────────────────────────────────────
export type Skill = "listening" | "reading" | "writing" | "speaking";
export type TaskType = Skill | "vocab";

export interface PlanTask {
  id: string;
  title: string;
  type: TaskType;
  count?: number;
  unit?: "questions" | "words" | "tasks";
  timeEstimate: string;
  href: string;
}

export interface PlanConfig {
  targetBand: number | null;
  examDate: string | null;
  includeWeekends: boolean;
  intensity: "light" | "standard" | "intense";
  startDate: string; // ISO date the plan begins (a Monday or today)
  weeks: number;
}

export type TaskMap = Record<string, PlanTask[]>;

// ── Deep-link helpers (point at content that actually exists in the DB) ──────
// Path-based exam URLs match the real routes (/tests/{skill}/{book}/{n}).
// Avoid the legacy ?book=&test= shape — it only redirects and used to land on
// ISR pages that 500'd when cookies() ran (DYNAMIC_SERVER_USAGE).
const drill = (slug: string) => `/drills/${slug}?source=daily`;
const test = (skill: Skill, book: string, n: number, part?: number) =>
  `/tests/${skill}/${book}/${n}${part ? `?part=${part}` : ""}`;
const course = (skill: Skill) => `/courses/${skill}`;

const BOOKS = ["cambridge-18", "cambridge-19"] as const;
const TESTS = [1, 2, 3, 4] as const;

// Reading drill types that have content (deep-linked by slug).
const READING_DRILLS: { slug: string; label: string }[] = [
  { slug: "true-false-not-given", label: "True / False / Not Given" },
  { slug: "matching-headings", label: "Matching Headings" },
  { slug: "matching-information", label: "Matching Information" },
  { slug: "matching-features", label: "Matching Features" },
  { slug: "matching-sentence-endings", label: "Matching Sentence Endings" },
  { slug: "multiple-choice", label: "Multiple Choice" },
  { slug: "multiple-choice-multi", label: "Multiple Choice (Multi)" },
  { slug: "sentence-completion", label: "Sentence Completion" },
  { slug: "summary-completion", label: "Summary Completion" },
  { slug: "note-completion", label: "Note Completion" },
  { slug: "table-completion", label: "Table Completion" },
  { slug: "flow-chart-completion", label: "Flow-Chart Completion" },
  { slug: "short-answer", label: "Short-Answer Questions" },
  { slug: "yes-no-not-given", label: "Yes / No / Not Given" },
];

type Tmpl = Omit<PlanTask, "id">;

// A rotating pool of concrete, deep-linked activities per skill. The generator
// cycles each skill's pool so a learner never repeats the same thing twice in a row.
function poolFor(skill: Skill): Tmpl[] {
  if (skill === "reading") {
    const drills: Tmpl[] = READING_DRILLS.map((d) => ({
      title: `${d.label} drill`, type: "reading", count: 5, unit: "questions", timeEstimate: "20m", href: drill(d.slug),
    }));
    const tests: Tmpl[] = BOOKS.flatMap((b) =>
      TESTS.map((n) => ({
        title: `Reading: ${b.replace("cambridge-", "Cambridge ")} Test ${n}`,
        type: "reading" as const, count: 40, unit: "questions" as const, timeEstimate: "1h", href: test("reading", b, n),
      })),
    );
    return [...drills, ...tests];
  }
  if (skill === "listening") {
    return BOOKS.flatMap((b) =>
      TESTS.map((n) => ({
        title: `Listening: ${b.replace("cambridge-", "Cambridge ")} Test ${n}`,
        type: "listening" as const, count: 40, unit: "questions" as const, timeEstimate: "40m", href: test("listening", b, n),
      })),
    );
  }
  if (skill === "writing") {
    return BOOKS.flatMap((b) =>
      TESTS.flatMap((n) => [
        { title: `Writing Task 1: ${b.replace("cambridge-", "Cambridge ")} Test ${n}`, type: "writing" as const, count: 1, unit: "tasks" as const, timeEstimate: "20m", href: test("writing", b, n, 1) },
        { title: `Writing Task 2: ${b.replace("cambridge-", "Cambridge ")} Test ${n}`, type: "writing" as const, count: 1, unit: "tasks" as const, timeEstimate: "40m", href: test("writing", b, n, 2) },
      ]),
    );
  }
  // speaking
  return [
    { title: "Speaking Part 2: Long-turn cue card", type: "speaking", count: 1, unit: "tasks", timeEstimate: "15m", href: "/tests/speaking" },
    { title: "Speaking Part 1 & 3: AI interview", type: "speaking", count: 1, unit: "tasks", timeEstimate: "20m", href: "/tests/speaking" },
  ];
}

// A foundation lesson task (early days) pointing at the course hub for that skill.
function lessonTask(skill: Skill): Tmpl {
  const label: Record<Skill, string> = { listening: "Listening", reading: "Reading", writing: "Writing", speaking: "Speaking" };
  return { title: `${label[skill]} strategy lesson`, type: skill, count: 1, unit: "tasks", timeEstimate: "15m", href: course(skill) };
}

const INTENSITY_PER_DAY: Record<PlanConfig["intensity"], number> = { light: 2, standard: 3, intense: 4 };

/**
 * Build a dense, personalised study plan as a date→tasks map.
 *
 * - Weights weak skills heavier (≈2× appearance).
 * - Front-loads a strategy lesson + skill drills; ramps to full tests and ends
 *   on a full mock in the final study days.
 * - Honours weekends on/off and intensity (tasks per day).
 */
export function generatePlan(
  config: PlanConfig,
  weakSkills: Skill[] = [],
): TaskMap {
  const start = DateTime.fromISO(config.startDate).startOf("day");
  const perDay = INTENSITY_PER_DAY[config.intensity];
  const totalDays = config.weeks * 7;

  // The study days (skip weekends unless asked).
  const studyDays: DateTime[] = [];
  for (let i = 0; i < totalDays; i++) {
    const d = start.plus({ days: i });
    const isWeekend = d.weekday >= 6;
    if (isWeekend && !config.includeWeekends) continue;
    studyDays.push(d);
  }
  if (studyDays.length === 0) return {};

  // Weighted skill order: base rotation + weak skills again, so weak skills recur ~2×.
  const base: Skill[] = ["reading", "listening", "writing", "speaking"];
  const weighted: Skill[] = [...base, ...weakSkills.filter((s) => base.includes(s))];

  // Per-skill rotating cursors so we never repeat the same activity back-to-back.
  const cursor: Record<Skill, number> = { reading: 0, listening: 0, writing: 0, speaking: 0 };
  const pools: Record<Skill, Tmpl[]> = {
    reading: poolFor("reading"), listening: poolFor("listening"),
    writing: poolFor("writing"), speaking: poolFor("speaking"),
  };
  const nextFor = (skill: Skill): Tmpl => {
    const pool = pools[skill];
    const t = pool[cursor[skill] % pool.length];
    cursor[skill] += 1;
    return t;
  };

  const map: TaskMap = {};
  let slot = 0; // global counter walking the weighted skill ring
  const lastTwo = new Set(studyDays.slice(-2).map((d) => d.toISODate()));
  let uid = 0;
  const mkId = () => `pt-${start.toMillis?.() ?? 0}-${uid++}`;

  studyDays.forEach((day, dayIdx) => {
    const key = day.toISODate() as string;
    const tasks: PlanTask[] = [];
    const isMockDay = lastTwo.has(key);
    const usedSkills = new Set<Skill>();

    for (let k = 0; k < perDay; k++) {
      const skill = weighted[slot % weighted.length];
      slot += 1;

      let tmpl: Tmpl;
      if (isMockDay && (skill === "reading" || skill === "listening")) {
        // Final days → full-length mock sections.
        const b = BOOKS[(dayIdx + k) % BOOKS.length];
        const n = TESTS[(dayIdx + k) % TESTS.length];
        tmpl = {
          title: `MOCK — ${skill === "reading" ? "Reading" : "Listening"} full test`,
          type: skill, count: 40, unit: "questions", timeEstimate: "1h", href: test(skill, b, n),
        };
      } else if (dayIdx < 2 && !usedSkills.has(skill)) {
        // First two study days → a foundation lesson per fresh skill.
        tmpl = lessonTask(skill);
      } else {
        tmpl = nextFor(skill);
      }
      usedSkills.add(skill);
      tasks.push({ ...tmpl, id: mkId() });
    }
    map[key] = tasks;
  });

  return map;
}

export const INTENSITY_LABELS: Record<PlanConfig["intensity"], { label: string; sub: string }> = {
  light: { label: "Light", sub: "2 tasks/day" },
  standard: { label: "Standard", sub: "3 tasks/day" },
  intense: { label: "Intense", sub: "4 tasks/day" },
};
