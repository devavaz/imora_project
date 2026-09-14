import { DateTime } from "luxon";

// ── Types (client-safe) ──────────────────────────────────────────────────────
export type Skill = "listening" | "reading" | "writing" | "speaking";
export type TaskType = Skill | "vocab";
export type Phase = "diagnose" | "build" | "peak" | "taper";

export interface PlanTask {
  id: string;
  title: string;
  type: TaskType;
  count?: number;
  unit?: "questions" | "words" | "tasks";
  timeEstimate: string;
  href: string;
  /** Why this task is on the path (band-gap coach line). */
  reason?: string;
  phase?: Phase;
  /** Estimated minutes for packing. */
  minutes?: number;
  /** True when this is a full timed mock test (not a drill). */
  isMock?: boolean;
  /** Listening section number (1–4) or reading passage number (1–3). */
  section?: number;
  /** User has marked this task complete. */
  done?: boolean;
}

export interface PlanConfig {
  targetBand: number | null;
  examDate: string | null;
  includeWeekends: boolean;
  intensity: "light" | "standard" | "intense";
  startDate: string;
  /** Plan length in weeks (derived from exam date). */
  weeks: number;
  /** Daily study budget in minutes. */
  dailyMinutes?: number;
  version?: number;
}

export type TaskMap = Record<string, PlanTask[]>;

/** Default deep-link for a custom planner task of this type. */
export function defaultTaskHref(type: TaskType): string {
  switch (type) {
    case "vocab":
      return "/vocabulary";
    case "speaking":
      return "/tests?skill=Speaking";
    case "writing":
      return "/tests?skill=Writing";
    case "listening":
      return "/drills/listening";
    case "reading":
      return "/drills/reading";
  }
}

/** Live catalog item: one full book test (R/L/W). */
export interface PlanCatalogTest {
  bookId: string;
  bookTitle: string;
  testNumber: number;
}

/** Live catalog item: one drill with deep-link id. */
export interface PlanCatalogDrill {
  id: string;
  slug: string;
  label: string;
  title: string;
}

/**
 * Content for the planner. Loaded from Firestore books + drills (+ TTS listening).
 * When empty/missing, generatePlan falls back to a small static seed.
 */
export interface PlanContentCatalog {
  tests: PlanCatalogTest[];
  readingDrills: PlanCatalogDrill[];
  listeningDrills: PlanCatalogDrill[];
}

/** Extra signals from profile + aggregates (all optional). */
export interface PlanContext {
  skillBands?: Partial<Record<Skill, number | null>>;
  focusSkills?: Skill[];
  weakTypes?: string[];
  currentBand?: number | null;
  /** Per-skill bands from a previous official sitting, when one is on file. */
  lastTest?: Partial<Record<Skill, number>> | null;
  dailyMinutes?: number;
  /** Real books + drills; prefer over hardcoded pools. */
  catalog?: PlanContentCatalog;
}

// ── Content pools ────────────────────────────────────────────────────────────
const testHref = (skill: Skill, book: string, n: number, part?: number) =>
  `/tests/${skill}/${book}/${n}${part ? `?part=${part}` : ""}`;

const readingDrillHref = (slug: string, id: string) =>
  `/drills/${slug}?id=${encodeURIComponent(id)}&source=daily`;
const listeningDrillHref = (slug: string, id: string) =>
  `/drills/${slug}?skill=listening&id=${encodeURIComponent(id)}`;

/** Fallback when catalog is empty (dev / cold seed). */
const FALLBACK_BOOKS = ["cambridge-18", "cambridge-19", "cambridge-20"] as const;
const FALLBACK_TESTS = [1, 2, 3, 4] as const;

type Tmpl = Omit<PlanTask, "id" | "reason" | "phase">;

function fallbackPools(): Record<Skill, Tmpl[]> {
  const readingTests: Tmpl[] = FALLBACK_BOOKS.flatMap((b) =>
    FALLBACK_TESTS.map((n) => ({
      title: `Reading: Cambridge ${b.replace("cambridge-", "")} Test ${n}`,
      type: "reading" as const,
      count: 40,
      unit: "questions" as const,
      timeEstimate: "1h",
      minutes: 60,
      href: testHref("reading", b, n),
    })),
  );
  const listeningTests: Tmpl[] = FALLBACK_BOOKS.flatMap((b) =>
    FALLBACK_TESTS.map((n) => ({
      title: `Listening: Cambridge ${b.replace("cambridge-", "")} Test ${n}`,
      type: "listening" as const,
      count: 40,
      unit: "questions" as const,
      timeEstimate: "40m",
      minutes: 40,
      href: testHref("listening", b, n),
    })),
  );
  const writing: Tmpl[] = FALLBACK_BOOKS.flatMap((b) =>
    FALLBACK_TESTS.flatMap((n) => [
      {
        title: `Writing Task 1: Cambridge ${b.replace("cambridge-", "")} Test ${n}`,
        type: "writing" as const,
        count: 1,
        unit: "tasks" as const,
        timeEstimate: "20m",
        minutes: 20,
        href: testHref("writing", b, n, 1),
      },
      {
        title: `Writing Task 2: Cambridge ${b.replace("cambridge-", "")} Test ${n}`,
        type: "writing" as const,
        count: 1,
        unit: "tasks" as const,
        timeEstimate: "40m",
        minutes: 40,
        href: testHref("writing", b, n, 2),
      },
    ]),
  );
  return {
    reading: readingTests,
    listening: listeningTests,
    writing,
    speaking: speakingPool(),
  };
}

function speakingPool(): Tmpl[] {
  return [
    {
      title: "Speaking Part 2: Long-turn cue card",
      type: "speaking",
      count: 1,
      unit: "tasks",
      timeEstimate: "15m",
      minutes: 15,
      href: "/tests/speaking",
    },
    {
      title: "Speaking Part 1 & 3: AI interview",
      type: "speaking",
      count: 1,
      unit: "tasks",
      timeEstimate: "20m",
      minutes: 20,
      href: "/tests/speaking",
    },
  ];
}

/** Build skill pools from live catalog (books + reading/listening drills). */
export function poolsFromCatalog(catalog: PlanContentCatalog | undefined | null): Record<Skill, Tmpl[]> {
  if (!catalog || (catalog.tests.length === 0 && catalog.readingDrills.length === 0 && catalog.listeningDrills.length === 0)) {
    return fallbackPools();
  }

  const tests = catalog.tests;
  const readingDrills: Tmpl[] = catalog.readingDrills.map((d) => ({
    title: d.title?.trim() ? `${d.label}: ${d.title}` : `${d.label} drill`,
    type: "reading" as const,
    count: 5,
    unit: "questions" as const,
    timeEstimate: "20m",
    minutes: 20,
    href: readingDrillHref(d.slug, d.id),
  }));
  const listeningDrills: Tmpl[] = catalog.listeningDrills.map((d) => ({
    title: d.title?.trim() ? `Listening: ${d.title}` : `Listening: ${d.label}`,
    type: "listening" as const,
    count: 5,
    unit: "questions" as const,
    timeEstimate: "15m",
    minutes: 15,
    href: listeningDrillHref(d.slug, d.id),
  }));

  const readingTests: Tmpl[] = tests.map((t) => ({
    title: `Reading: ${t.bookTitle} Test ${t.testNumber}`,
    type: "reading" as const,
    count: 40,
    unit: "questions" as const,
    timeEstimate: "1h",
    minutes: 60,
    href: testHref("reading", t.bookId, t.testNumber),
  }));
  const listeningTests: Tmpl[] = tests.map((t) => ({
    title: `Listening: ${t.bookTitle} Test ${t.testNumber}`,
    type: "listening" as const,
    count: 40,
    unit: "questions" as const,
    timeEstimate: "40m",
    minutes: 40,
    href: testHref("listening", t.bookId, t.testNumber),
  }));
  const writing: Tmpl[] = tests.flatMap((t) => [
    {
      title: `Writing Task 1: ${t.bookTitle} Test ${t.testNumber}`,
      type: "writing" as const,
      count: 1,
      unit: "tasks" as const,
      timeEstimate: "20m",
      minutes: 20,
      href: testHref("writing", t.bookId, t.testNumber, 1),
    },
    {
      title: `Writing Task 2: ${t.bookTitle} Test ${t.testNumber}`,
      type: "writing" as const,
      count: 1,
      unit: "tasks" as const,
      timeEstimate: "40m",
      minutes: 40,
      href: testHref("writing", t.bookId, t.testNumber, 2),
    },
  ]);

  return {
    // Drills first so build/diagnose prefer short practice; full tests later / peak.
    reading: readingDrills.length + readingTests.length > 0
      ? [...readingDrills, ...readingTests]
      : fallbackPools().reading,
    listening: listeningDrills.length + listeningTests.length > 0
      ? [...listeningDrills, ...listeningTests]
      : fallbackPools().listening,
    writing: writing.length > 0 ? writing : fallbackPools().writing,
    speaking: speakingPool(),
  };
}

const VOCAB_TASK: Tmpl = {
  title: "Vocabulary review",
  type: "vocab",
  count: 20,
  unit: "words",
  timeEstimate: "10m",
  minutes: 10,
  href: "/vocabulary",
};

// ── Horizon / phases / gaps (pure, exported for tests) ───────────────────────

const SKILLS: Skill[] = ["reading", "listening", "writing", "speaking"];

const INTENSITY_MIN_MULT: Record<PlanConfig["intensity"], number> = {
  light: 0.75,
  standard: 1,
  intense: 1.35,
};

/**
 * Map the onboarding weekly-XP pick (Casual 300 / Steady 500 / Intense 800)
 * onto a plan intensity. Anything in between lands on standard.
 */
export function intensityFromWeeklyXp(xp: number): PlanConfig["intensity"] {
  if (!Number.isFinite(xp)) return "standard";
  if (xp >= 800) return "intense";
  if (xp <= 300) return "light";
  return "standard";
}

const DEFAULT_DAILY_MIN = 30;
const MIN_WEEKS = 1;
const MAX_WEEKS = 8;
const DEFAULT_WEEKS = 4;

/**
 * Weeks of plan from exam date. No exam → 4 weeks. Clamp 1–8.
 */
export function weeksUntilExam(startDate: string, examDate: string | null): number {
  if (!examDate) return DEFAULT_WEEKS;
  const start = DateTime.fromISO(startDate).startOf("day");
  const exam = DateTime.fromISO(examDate).startOf("day");
  if (!start.isValid || !exam.isValid) return DEFAULT_WEEKS;
  const days = Math.floor(exam.diff(start, "days").days);
  if (days < 5) return MIN_WEEKS;
  const weeks = Math.ceil(days / 7);
  return Math.min(MAX_WEEKS, Math.max(MIN_WEEKS, weeks));
}

/** Phase for a study day (0-based index among study days only). */
export function phaseForDay(dayIdx: number, totalStudyDays: number): Phase {
  if (totalStudyDays <= 0) return "build";
  const t = dayIdx / totalStudyDays;
  if (dayIdx < Math.max(1, Math.ceil(totalStudyDays * 0.1))) return "diagnose";
  if (t < 0.55) return "build";
  if (t < 0.85) return "peak";
  return "taper";
}

/**
 * How far each skill is from the target, weighted by declared focus.
 *
 * The chain matters more than it looks: **measured → last test → self-
 * reported → target − 1**. Without the second link one number is spread
 * across all four skills, so the plan cannot tell Writing from Reading until
 * enough work has revealed the gap — backwards, since a plan should be
 * sharpest at the start, when the student knows least. A reported sitting
 * gives it four numbers on day one.
 *
 * `target - 1` is the last resort and is deliberately never displayed
 * anywhere: it is a weighting assumption, not a claim about the student.
 */
export function skillGaps(
  targetBand: number | null,
  skillBands: Partial<Record<Skill, number | null>> = {},
  currentBand: number | null = null,
  focusSkills: Skill[] = [],
  lastTest: Partial<Record<Skill, number>> | null = null,
): Record<Skill, number> {
  const target = targetBand ?? 7;
  const gaps = {} as Record<Skill, number>;
  for (const s of SKILLS) {
    const band = skillBands[s];
    const reported = lastTest?.[s];
    const current =
      typeof band === "number"
        ? band
        : typeof reported === "number"
          ? reported
          : currentBand != null
            ? currentBand
            : target - 1;
    const raw = Math.max(0, target - current);
    const boost = focusSkills.includes(s) ? 1.4 : 1;
    gaps[s] = Math.max(0.15, raw * boost);
  }
  return gaps;
}

/** Weighted skill order — higher gap skills appear more often. */
export function weightedSkillRing(gaps: Record<Skill, number>): Skill[] {
  const max = Math.max(...SKILLS.map((s) => gaps[s]), 0.15);
  const ring: Skill[] = [];
  for (const s of SKILLS) {
    const slots = Math.max(1, Math.round((gaps[s] / max) * 3));
    for (let i = 0; i < slots; i++) ring.push(s);
  }
  return ring.sort((a, b) => {
    if (gaps[a] !== gaps[b]) return gaps[b] - gaps[a];
    return SKILLS.indexOf(a) - SKILLS.indexOf(b);
  });
}

/** Plan length is only ever 1–8 weeks; one clamp, used everywhere. */
export function clampWeeks(weeks: number): number {
  if (!Number.isFinite(weeks)) return DEFAULT_WEEKS;
  return Math.min(MAX_WEEKS, Math.max(MIN_WEEKS, Math.round(weeks)));
}

/**
 * The days a plan of this shape puts work on, in order.
 *
 * Extracted so the setup dialog can draw the horizon it is about to build
 * from the same rule `generatePlan` schedules by — a preview computed from a
 * second copy of the weekend rule is a preview that can lie.
 */
export function planStudyDays(
  startDate: string,
  weeks: number,
  includeWeekends: boolean,
): DateTime[] {
  const start = DateTime.fromISO(startDate).startOf("day");
  if (!start.isValid) return [];
  const totalDays = clampWeeks(weeks) * 7;
  const out: DateTime[] = [];
  for (let i = 0; i < totalDays; i++) {
    const d = start.plus({ days: i });
    // Always keep the start day so onboarding on a Saturday still puts a
    // task on Today's Route. Later weekends stay off unless opted in.
    if (d.weekday >= 6 && !includeWeekends && i !== 0) continue;
    out.push(d);
  }
  return out;
}

/**
 * Tasks a study day carries: standard 4, intense up to 5, light 3.
 * Mock/section base tasks are padded up to this with supplements.
 */
export function dailyTaskTarget(intensity: PlanConfig["intensity"]): number {
  return intensity === "intense" ? 5 : intensity === "light" ? 3 : 4;
}

/** One day on the horizon strip: a rest day carries no phase. */
export interface PlanPreviewDay {
  /** ISO date, "YYYY-MM-DD". */
  key: string;
  /** Luxon weekday, 1 = Monday. */
  weekday: number;
  study: boolean;
  phase: Phase | null;
}

export interface PlanPreview {
  weeks: number;
  studyDays: number;
  tasksPerDay: number;
  dailyMinutes: number;
  /** Rough task count — every study day is padded to `tasksPerDay`. */
  totalTasks: number;
  days: PlanPreviewDay[];
  /** Last day on the horizon, or null when the start date is unusable. */
  endDate: string | null;
}

/**
 * What a plan built with these settings would look like, without building it.
 *
 * Pure and synchronous, so the setup dialog can answer "what does intense buy
 * me?" as the reader presses the button rather than after a round trip that
 * has already overwritten their plan.
 */
export function planPreview(opts: {
  startDate: string;
  examDate: string | null;
  includeWeekends: boolean;
  intensity: PlanConfig["intensity"];
  dailyMinutes?: number;
}): PlanPreview {
  const weeks = weeksUntilExam(opts.startDate, opts.examDate);
  const study = planStudyDays(opts.startDate, weeks, opts.includeWeekends);
  const tasksPerDay = dailyTaskTarget(opts.intensity);
  const studyKeys = new Map(study.map((d, i) => [d.toISODate() as string, i]));

  const start = DateTime.fromISO(opts.startDate).startOf("day");
  const days: PlanPreviewDay[] = [];
  if (start.isValid) {
    for (let i = 0; i < weeks * 7; i++) {
      const d = start.plus({ days: i });
      const key = d.toISODate() as string;
      const idx = studyKeys.get(key);
      days.push({
        key,
        weekday: d.weekday,
        study: idx !== undefined,
        phase: idx === undefined ? null : phaseForDay(idx, study.length),
      });
    }
  }

  return {
    weeks,
    studyDays: study.length,
    tasksPerDay,
    dailyMinutes: dailyMinuteBudget(opts.intensity, opts.dailyMinutes),
    totalTasks: study.length * tasksPerDay,
    days,
    endDate: days.length > 0 ? days[days.length - 1].key : null,
  };
}

export function dailyMinuteBudget(
  intensity: PlanConfig["intensity"],
  dailyMinutes?: number,
): number {
  const base = dailyMinutes && dailyMinutes > 0 ? dailyMinutes : DEFAULT_DAILY_MIN;
  return Math.max(15, Math.round(base * INTENSITY_MIN_MULT[intensity]));
}

function reasonFor(
  skill: Skill,
  phase: Phase,
  gaps: Record<Skill, number>,
  targetBand: number | null,
  kind: "lesson" | "drill" | "mock" | "vocab" | "weak-type",
  weakTypeLabel?: string,
): string {
  const g = gaps[skill];
  const skillLabel = skill.charAt(0).toUpperCase() + skill.slice(1);
  if (kind === "vocab") return "Quick retention boost";
  if (kind === "lesson") return `${skillLabel} foundations before heavy practice`;
  if (kind === "mock") {
    if (phase === "taper") return "Light timed check — exam readiness";
    return "Full section under exam conditions";
  }
  if (kind === "weak-type" && weakTypeLabel) {
    return `Weak spot: ${weakTypeLabel}`;
  }
  if (g >= 1) {
    const t = targetBand != null ? targetBand.toFixed(1) : "target";
    return `Closes ${skillLabel} gap toward Band ${t}`;
  }
  if (phase === "taper") return "Keep sharp without burning out";
  if (phase === "diagnose") return "Baseline so we know where you stand";
  return `${skillLabel} maintenance — stay above target`;
}

// ── Mock day weekdays (1=Mon, 3=Wed, 5=Fri) ─────────────────────────────────
const MOCK_WEEKDAYS = new Set([1, 3, 5]);
// Listening section rotation order: S1 → S2 → S3 → S4
const SECTION_CYCLE = [1, 2, 3, 4] as const;

/**
 * Build a personalised study plan as a date→tasks map.
 *
 * Weekly rhythm:
 *   • Mon / Wed / Fri → Full Mock: one complete Reading test + one Listening test.
 *   • Other days      → Section practice: one Listening section drill (S1→S2→S3→S4)
 *                        + one Reading passage drill + writing/speaking/vocab as budget allows.
 */
export function generatePlan(
  config: PlanConfig,
  weakSkills: Skill[] = [],
  ctx: PlanContext = {},
): TaskMap {
  const start = DateTime.fromISO(config.startDate).startOf("day");
  if (!start.isValid) return {};

  const weeks =
    config.weeks > 0
      ? clampWeeks(config.weeks)
      : weeksUntilExam(config.startDate, config.examDate);
  const targetCount = dailyTaskTarget(config.intensity);

  const studyDays = planStudyDays(config.startDate, weeks, config.includeWeekends);
  if (studyDays.length === 0) return {};

  const gaps = skillGaps(
    config.targetBand,
    ctx.skillBands,
    ctx.currentBand ?? null,
    ctx.focusSkills ?? [],
    ctx.lastTest ?? null,
  );
  for (const s of weakSkills) {
    if (SKILLS.includes(s)) gaps[s] = Math.max(gaps[s], gaps[s] * 1.2 + 0.3);
  }

  const pools = poolsFromCatalog(ctx.catalog);
  const catalog = ctx.catalog;

  // ── Build full-test pools for mock days ───────────────────────────────────
  type MockTmpl = Tmpl & { isMock: true };
  const fullReadingTests: MockTmpl[] = (
    catalog && catalog.tests.length > 0
      ? catalog.tests.map((t) => ({
          title: `${t.bookTitle} · Test ${t.testNumber}`,
          type: "reading" as const,
          count: 40,
          unit: "questions" as const,
          timeEstimate: "1h",
          minutes: 60,
          href: testHref("reading", t.bookId, t.testNumber),
          isMock: true as const,
        }))
      : FALLBACK_BOOKS.flatMap((b) =>
          FALLBACK_TESTS.map((n) => ({
            title: `Cambridge ${b.replace("cambridge-", "")} · Test ${n}`,
            type: "reading" as const,
            count: 40,
            unit: "questions" as const,
            timeEstimate: "1h",
            minutes: 60,
            href: testHref("reading", b, n),
            isMock: true as const,
          })),
        )
  );
  const fullListeningTests: MockTmpl[] = (
    catalog && catalog.tests.length > 0
      ? catalog.tests.map((t) => ({
          title: `${t.bookTitle} · Test ${t.testNumber}`,
          type: "listening" as const,
          count: 40,
          unit: "questions" as const,
          timeEstimate: "40m",
          minutes: 40,
          href: testHref("listening", t.bookId, t.testNumber),
          isMock: true as const,
        }))
      : FALLBACK_BOOKS.flatMap((b) =>
          FALLBACK_TESTS.map((n) => ({
            title: `Cambridge ${b.replace("cambridge-", "")} · Test ${n}`,
            type: "listening" as const,
            count: 40,
            unit: "questions" as const,
            timeEstimate: "40m",
            minutes: 40,
            href: testHref("listening", b, n),
            isMock: true as const,
          })),
        )
  );

  // ── Categorise listening drills by section (s1/s2/s3/s4 id prefix) ────────
  const listeningBySection: Record<number, Tmpl[]> = { 1: [], 2: [], 3: [], 4: [] };
  (catalog?.listeningDrills ?? []).forEach((d) => {
    const m = d.id.match(/^s([1-4])-/);
    const sec = m ? parseInt(m[1], 10) : 1;
    listeningBySection[sec].push({
      title: d.title?.trim() ? d.title : `Listening S${sec} drill`,
      type: "listening",
      count: 5,
      unit: "questions",
      timeEstimate: "15m",
      minutes: 15,
      href: listeningDrillHref(d.slug, d.id),
      section: sec,
    });
  });
  // Ensure every section has at least a fallback entry
  for (const sec of SECTION_CYCLE) {
    if (listeningBySection[sec].length === 0) {
      const pool = pools.listening.filter((t) => (t.minutes ?? 20) <= 20);
      listeningBySection[sec] = pool.length > 0
        ? pool
        : [{ title: `Listening Section ${sec}`, type: "listening", count: 5, unit: "questions", timeEstimate: "15m", minutes: 15, href: "/drills/note_completion?skill=listening", section: sec }];
    }
  }

  // ── Reading passage drills ────────────────────────────────────────────────
  const readingPassageDrills: Tmpl[] =
    catalog && catalog.readingDrills.length > 0
      ? catalog.readingDrills.map((d) => ({
          title: d.title?.trim() ? d.title : `${d.label} drill`,
          type: "reading" as const,
          count: 5,
          unit: "questions" as const,
          timeEstimate: "20m",
          minutes: 20,
          href: readingDrillHref(d.slug, d.id),
        }))
      : pools.reading.filter((t) => (t.minutes ?? 20) <= 25);

  // ── Cursors ───────────────────────────────────────────────────────────────
  let mockReadingIdx = 0;
  let mockListeningIdx = 0;
  const sectionCursors: Record<number, number> = { 1: 0, 2: 0, 3: 0, 4: 0 };
  let sectionDayCount = 0;
  let readingDrillIdx = 0;
  let writingIdx = 0;
  let speakingIdx = 0;

  // Stretch-slot rotation (writing vs speaking) weighted by band gap so the
  // focus / weaker skill takes most of the optional section-day slots.
  const extraRing: Skill[] = [];
  {
    const wg = gaps.writing;
    const sg = gaps.speaking;
    const mx = Math.max(wg, sg, 0.15);
    const wSlots = Math.max(1, Math.round((wg / mx) * 3));
    const sSlots = Math.max(1, Math.round((sg / mx) * 3));
    for (let i = 0; i < wSlots; i++) extraRing.push("writing");
    for (let i = 0; i < sSlots; i++) extraRing.push("speaking");
  }
  let extraIdx = 0;

  const nextMockReading = (): MockTmpl =>
    fullReadingTests[mockReadingIdx++ % fullReadingTests.length];
  const nextMockListening = (): MockTmpl =>
    fullListeningTests[mockListeningIdx++ % fullListeningTests.length];
  const nextSectionDrill = (sectionDayN: number): Tmpl => {
    const sec = SECTION_CYCLE[sectionDayN % 4];
    const pool = listeningBySection[sec];
    return pool[sectionCursors[sec]++ % pool.length];
  };
  const nextReadingDrill = (): Tmpl => {
    if (readingPassageDrills.length === 0)
      return { title: "Reading passage drill", type: "reading", count: 5, unit: "questions", timeEstimate: "20m", minutes: 20, href: "/drills" };
    return readingPassageDrills[readingDrillIdx++ % readingPassageDrills.length];
  };
  const nextWriting = (): Tmpl => {
    const pool = pools.writing;
    if (pool.length === 0)
      return { title: "Writing Task 2", type: "writing", count: 1, unit: "tasks", timeEstimate: "40m", minutes: 40, href: "/tests" };
    return pool[writingIdx++ % pool.length];
  };
  const nextSpeaking = (): Tmpl => {
    const pool = pools.speaking;
    if (pool.length === 0)
      return { title: "Speaking practice", type: "speaking", count: 1, unit: "tasks", timeEstimate: "15m", minutes: 15, href: "/tests/speaking" };
    return pool[speakingIdx++ % pool.length];
  };

  const map: TaskMap = {};
  let uid = 0;
  const mkId = () => `pt-${start.toMillis()}-${uid++}`;

  studyDays.forEach((day, dayIdx) => {
    const key = day.toISODate() as string;
    const phase = phaseForDay(dayIdx, studyDays.length);
    const dayTasks: PlanTask[] = [];

    // Pad a day up to `targetCount` with supplemental tasks. Slot 1 is a quick
    // vocab review; the rest are gap-weighted writing / speaking practice.
    const padToTarget = (target: number) => {
      let slot = 0;
      while (dayTasks.length < target) {
        if (slot === 1) {
          dayTasks.push({ ...VOCAB_TASK, id: mkId(), phase, reason: "Quick retention boost" });
        } else {
          const sk = extraRing[extraIdx++ % extraRing.length];
          if (sk === "writing") {
            const wt = nextWriting();
            dayTasks.push({ ...wt, id: mkId(), phase, reason: reasonFor("writing", phase, gaps, config.targetBand, "drill") });
          } else {
            const sp = nextSpeaking();
            dayTasks.push({ ...sp, id: mkId(), phase, reason: reasonFor("speaking", phase, gaps, config.targetBand, "drill") });
          }
        }
        slot += 1;
      }
    };

    // Taper days: only 1–2 light tasks — wind down before the exam.
    if (phase === "taper") {
      const rd = nextReadingDrill();
      dayTasks.push({ ...rd, id: mkId(), phase, reason: "Keep sharp without burning out" });
      dayTasks.push({ ...VOCAB_TASK, id: mkId(), phase, reason: "Light retention review" });
      map[key] = dayTasks;
      return;
    }

    const isMockDay = MOCK_WEEKDAYS.has(day.weekday);

    if (isMockDay) {
      // ── Full mock: Reading test + Listening test, then supplements ────────
      const rt = nextMockReading();
      dayTasks.push({
        ...rt,
        id: mkId(),
        phase,
        isMock: true,
        reason: "Full Reading test under timed exam conditions",
      });

      const lt = nextMockListening();
      dayTasks.push({
        ...lt,
        id: mkId(),
        phase,
        isMock: true,
        reason: "Full Listening test under timed exam conditions",
      });

      padToTarget(targetCount);
    } else {
      // ── Section day: one listening section + one reading passage + extras ─
      const secNum = SECTION_CYCLE[sectionDayCount % 4];
      const secDrill = nextSectionDrill(sectionDayCount);
      dayTasks.push({
        ...secDrill,
        id: mkId(),
        phase,
        section: secNum,
        reason: `Listening Section ${secNum} — targeted section practice`,
      });

      const rDrill = nextReadingDrill();
      dayTasks.push({
        ...rDrill,
        id: mkId(),
        phase,
        reason: "Reading passage — timed passage practice",
      });

      sectionDayCount++;
      padToTarget(targetCount);
    }

    map[key] = dayTasks;
  });

  return map;
}

export const INTENSITY_LABELS: Record<PlanConfig["intensity"], { label: string; sub: string }> = {
  light: { label: "Light", sub: "~15–25m/day" },
  standard: { label: "Standard", sub: "~30–45m/day" },
  intense: { label: "Intense", sub: "~45–60m+/day" },
};

export const PHASE_LABELS: Record<Phase, string> = {
  diagnose: "Diagnose",
  build: "Build",
  peak: "Peak",
  taper: "Taper",
};

/** Human headline for UI / Telegram. */
export function pathHeadline(
  overallCurrent: number | null,
  targetBand: number | null,
  topSkill: Skill | null,
  daysToExam: number | null,
): string {
  const parts: string[] = [];
  if (overallCurrent != null && targetBand != null) {
    parts.push(`Band ${overallCurrent.toFixed(1)} → ${targetBand.toFixed(1)}`);
  } else if (targetBand != null) {
    parts.push(`Path to Band ${targetBand.toFixed(1)}`);
  }
  if (topSkill) {
    parts.push(`${topSkill.charAt(0).toUpperCase() + topSkill.slice(1)} is the lever`);
  }
  if (daysToExam != null && daysToExam >= 0) {
    parts.push(daysToExam === 0 ? "Exam today" : `${daysToExam} days left`);
  }
  return parts.join(" · ") || "Your personalised study path";
}
