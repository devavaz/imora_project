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
  dailyMinutes?: number;
  /** Real books + drills; prefer over hardcoded pools. */
  catalog?: PlanContentCatalog;
}

// ── Content pools ────────────────────────────────────────────────────────────
const testHref = (skill: Skill, book: string, n: number, part?: number) =>
  `/tests/${skill}/${book}/${n}${part ? `?part=${part}` : ""}`;
const course = (skill: Skill) => `/courses/${skill}`;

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

function lessonTask(skill: Skill): Tmpl {
  const label: Record<Skill, string> = {
    listening: "Listening",
    reading: "Reading",
    writing: "Writing",
    speaking: "Speaking",
  };
  return {
    title: `${label[skill]} strategy lesson`,
    type: skill,
    count: 1,
    unit: "tasks",
    timeEstimate: "15m",
    minutes: 15,
    href: course(skill),
  };
}

function mockTask(
  skill: "reading" | "listening",
  dayIdx: number,
  k: number,
  pools: Record<Skill, Tmpl[]>,
): Tmpl {
  // Prefer full tests (longer minutes) from the pool.
  const full = pools[skill].filter((t) => (t.minutes ?? 0) >= 40);
  const list = full.length > 0 ? full : pools[skill];
  if (list.length === 0) {
    return {
      title: `MOCK — ${skill === "reading" ? "Reading" : "Listening"} full test`,
      type: skill,
      count: 40,
      unit: "questions",
      timeEstimate: skill === "reading" ? "1h" : "40m",
      minutes: skill === "reading" ? 60 : 40,
      href: testHref(skill, "cambridge-18", 1),
    };
  }
  const t = list[(dayIdx + k) % list.length];
  return {
    ...t,
    title: t.title.startsWith("MOCK") ? t.title : `MOCK — ${t.title}`,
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

export function skillGaps(
  targetBand: number | null,
  skillBands: Partial<Record<Skill, number | null>> = {},
  currentBand: number | null = null,
  focusSkills: Skill[] = [],
): Record<Skill, number> {
  const target = targetBand ?? 7;
  const gaps = {} as Record<Skill, number>;
  for (const s of SKILLS) {
    const band = skillBands[s];
    const current =
      typeof band === "number" ? band : currentBand != null ? currentBand : target - 1;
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

function parseMinutesFromEstimate(estimate: string): number {
  let mins = 0;
  const h = estimate.match(/(\d+)\s*h/i);
  const m = estimate.match(/(\d+)\s*m/i);
  if (h) mins += parseInt(h[1], 10) * 60;
  if (m) mins += parseInt(m[1], 10);
  return mins || 20;
}

function preferWeakType(
  skill: Skill,
  weakTypes: string[],
  pools: Record<Skill, Tmpl[]>,
  cursor: Record<Skill, number>,
): Tmpl | null {
  if (skill !== "reading" && skill !== "listening") return null;
  if (weakTypes.length === 0) return null;
  const pool = pools[skill];
  for (const wt of weakTypes) {
    const slug = wt.replace(/_/g, "-");
    const idx = pool.findIndex((t) => t.href.includes(slug));
    if (idx >= 0) {
      cursor[skill] = idx + 1;
      return pool[idx];
    }
  }
  return null;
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
      ? Math.min(MAX_WEEKS, Math.max(MIN_WEEKS, config.weeks))
      : weeksUntilExam(config.startDate, config.examDate);
  const totalDays = weeks * 7;
  // Daily task-count target: standard days carry 4 tasks, intense up to 5,
  // light 3. Mock/section base tasks are padded up to this with supplements.
  const targetCount = config.intensity === "intense" ? 5 : config.intensity === "light" ? 3 : 4;

  const studyDays: DateTime[] = [];
  for (let i = 0; i < totalDays; i++) {
    const d = start.plus({ days: i });
    if (d.weekday >= 6 && !config.includeWeekends) continue;
    studyDays.push(d);
  }
  if (studyDays.length === 0) return {};

  const gaps = skillGaps(
    config.targetBand,
    ctx.skillBands,
    ctx.currentBand ?? null,
    ctx.focusSkills ?? [],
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
