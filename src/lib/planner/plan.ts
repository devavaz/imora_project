/**
 * The study plan: horizon, band gaps, and the day-by-day build.
 *
 * This file is the join. `rhythm.ts` decides the *shape* — how many minutes a
 * day has, which skill each slot belongs to, which days are rehearsals.
 * `library.ts` decides the *content* — which real drill, passage, lesson or
 * graded task answers a slot. Here they meet, and the result is a date → tasks
 * map with a coach line on every row saying why it is there.
 *
 * What changed, and why, in one paragraph: the generator used to schedule by
 * task *count* (3, 4 or 5 a day) with a fixed Mon/Wed/Fri full-paper rule, so
 * "Light, ~15–25m/day" actually scheduled 87 minutes a day and two full
 * Cambridge papers on three days of every week; the band gaps it claimed to be
 * weighted by only ever steered two filler slots; the reader's measured weak
 * question types were loaded and ignored; drills came out of the corpus in
 * storage order, so every reading drill in a four-week plan was the same
 * question type; and lessons, writing type decks and speaking drills — the
 * majority of the teaching in the product — could not appear in a plan at all.
 * The plan is now built in **minutes**, weighted by **measured gaps**, filled
 * from **every corpus**, and interleaved so no question type repeats two days
 * running.
 */

import { DateTime } from "luxon";

import { PlanLibrary, questionTypeLabel, type PlanItem } from "./library";
import {
  PAPER_MINUTES,
  SKILLS,
  dailyMinuteBudget,
  dailyTaskTarget,
  dayBudget,
  neediestSkill,
  phaseForDay,
  placeRehearsals,
  skillShares,
  type ShapedDay,
} from "./rhythm";
import type {
  Intensity,
  Phase,
  PlanConfig,
  PlanContext,
  PlanTask,
  Rung,
  Skill,
  TaskMap,
  TaskType,
} from "./types";

export type {
  CriterionBand,
  Difficulty,
  Intensity,
  Phase,
  PlanCatalogDrill,
  PlanCatalogLesson,
  PlanCatalogTest,
  PlanCompleted,
  PlanConfig,
  PlanContentCatalog,
  PlanContext,
  PlanTask,
  Rung,
  Skill,
  TaskMap,
  TaskType,
  WeakType,
} from "./types";

export {
  dailyMinuteBudget,
  dailyTaskTarget,
  dayBudget,
  phaseForDay,
  skillShares,
  PAPER_MINUTES,
} from "./rhythm";
export { questionTypeLabel } from "./library";

/** Default deep-link for a custom planner task of this type. */
export function defaultTaskHref(type: TaskType): string {
  switch (type) {
    case "vocab":
      return "/vocabulary";
    case "speaking":
      // The Speaking room is the daily Challenge's Speaking step.
      return "/roadmap?open=speaking";
    case "writing":
      return "/drills/writing";
    case "listening":
      return "/drills/listening";
    case "reading":
      return "/drills/reading";
  }
}

/**
 * Map the onboarding weekly-XP pick (Casual 300 / Steady 500 / Intense 800)
 * onto a plan intensity. Anything in between lands on standard.
 */
export function intensityFromWeeklyXp(xp: number): Intensity {
  if (!Number.isFinite(xp)) return "standard";
  if (xp >= 800) return "intense";
  if (xp <= 300) return "light";
  return "standard";
}

const MIN_WEEKS = 1;
/**
 * Twelve, not eight.
 *
 * Eight weeks was a cap with nothing behind it, and it produced the one
 * failure mode a study plan must not have: a reader sitting the exam in four
 * months got a plan that stopped three months before it, with nothing in the
 * product to tell them so. The shelf holds 206 tests, 459 listening drills and
 * 1,000+ reading drills — a twelve-week plan is not short of content.
 */
const MAX_WEEKS = 12;
const DEFAULT_WEEKS = 4;

/** Mon–Fri. The default when a config carries no weekday list. */
export const DEFAULT_STUDY_WEEKDAYS: readonly number[] = [1, 2, 3, 4, 5];
export const ALL_WEEKDAYS: readonly number[] = [1, 2, 3, 4, 5, 6, 7];

/**
 * Weeks of plan from exam date. No exam → 4 weeks. Clamp 1–12.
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

/** Plan length is only ever 1–12 weeks; one clamp, used everywhere. */
export function clampWeeks(weeks: number): number {
  if (!Number.isFinite(weeks)) return DEFAULT_WEEKS;
  return Math.min(MAX_WEEKS, Math.max(MIN_WEEKS, Math.round(weeks)));
}

/**
 * Which weekdays a config studies on, normalised.
 *
 * `studyWeekdays` wins when it is present and usable; `includeWeekends` is the
 * older, coarser answer and still honoured. An empty or nonsense list falls
 * back rather than producing a plan with no days in it.
 */
export function studyWeekdaysOf(config: {
  includeWeekends?: boolean;
  studyWeekdays?: number[] | null;
}): number[] {
  const raw = config.studyWeekdays;
  if (Array.isArray(raw)) {
    const clean = [...new Set(raw.filter((n) => Number.isInteger(n) && n >= 1 && n <= 7))].sort(
      (a, b) => a - b,
    );
    if (clean.length > 0) return clean;
  }
  return [...(config.includeWeekends ? ALL_WEEKDAYS : DEFAULT_STUDY_WEEKDAYS)];
}

/**
 * The days a plan of this shape puts work on, in order.
 *
 * Extracted so the setup dialog can draw the horizon it is about to build from
 * the same rule `generatePlan` schedules by — a preview computed from a second
 * copy of the weekday rule is a preview that can lie.
 */
export function planStudyDays(
  startDate: string,
  weeks: number,
  schedule: boolean | { includeWeekends?: boolean; studyWeekdays?: number[] | null },
): DateTime[] {
  const start = DateTime.fromISO(startDate).startOf("day");
  if (!start.isValid) return [];
  const weekdays = new Set(
    studyWeekdaysOf(typeof schedule === "boolean" ? { includeWeekends: schedule } : schedule),
  );
  const totalDays = clampWeeks(weeks) * 7;
  const out: DateTime[] = [];
  for (let i = 0; i < totalDays; i++) {
    const d = start.plus({ days: i });
    // Always keep the start day so onboarding on a Saturday still puts a task
    // on Today's Route. Later off-days stay off unless opted in.
    if (!weekdays.has(d.weekday) && i !== 0) continue;
    out.push(d);
  }
  return out;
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

// ── Preview ─────────────────────────────────────────────────────────────────

/** One day on the horizon strip: a rest day carries no phase. */
export interface PlanPreviewDay {
  /** ISO date, "YYYY-MM-DD". */
  key: string;
  /** Luxon weekday, 1 = Monday. */
  weekday: number;
  study: boolean;
  phase: Phase | null;
  /** True when this day is a rehearsal (a full paper or a timed section). */
  rehearsal: boolean;
  /**
   * Minutes this day asks for — 0 on a rest day, the paper's own length plus
   * settling time on a full rehearsal. Same expression `totalMinutes` sums, so
   * the horizon calendar and the week total can never disagree.
   */
  minutes: number;
}

export interface PlanPreview {
  weeks: number;
  studyDays: number;
  tasksPerDay: number;
  dailyMinutes: number;
  /** Rough task count — every study day is packed to its own minute budget. */
  totalTasks: number;
  /** Total minutes the plan asks for, across every study day. */
  totalMinutes: number;
  minutesPerWeek: number;
  /** How many rehearsals (full papers or timed sections) it schedules. */
  rehearsals: number;
  /** The share of the plan's minutes each skill is due, 0–1. */
  shares: Record<Skill, number>;
  days: PlanPreviewDay[];
  /** Last day on the horizon, or null when the start date is unusable. */
  endDate: string | null;
}

/**
 * What a plan built with these settings would look like, without building it.
 *
 * Pure and synchronous, so the setup dialog can answer "what does intense buy
 * me?" as the reader presses the button rather than after a round trip that
 * has already overwritten their plan. It shares `planStudyDays`,
 * `phaseForDay`, `dayBudget` and `placeRehearsals` with the generator, so the
 * two cannot disagree about the horizon, the load or the rehearsal days.
 */
export function planPreview(opts: {
  startDate: string;
  examDate: string | null;
  includeWeekends: boolean;
  studyWeekdays?: number[] | null;
  intensity: Intensity;
  dailyMinutes?: number;
  /** Band gaps, when the caller has them — the skill split depends on them. */
  gaps?: Record<Skill, number>;
}): PlanPreview {
  const weeks = weeksUntilExam(opts.startDate, opts.examDate);
  const study = planStudyDays(opts.startDate, weeks, opts);
  const shares = skillShares(
    opts.gaps ?? ({ reading: 1, listening: 1, writing: 1, speaking: 1 } as Record<Skill, number>),
  );
  const shaped = shapeDays(study, opts.startDate, opts.intensity, opts.dailyMinutes, shares);
  const byKey = new Map(shaped.map((d) => [d.key, d]));

  const start = DateTime.fromISO(opts.startDate).startOf("day");
  const days: PlanPreviewDay[] = [];
  if (start.isValid) {
    for (let i = 0; i < weeks * 7; i++) {
      const d = start.plus({ days: i });
      const key = d.toISODate() as string;
      const hit = byKey.get(key);
      days.push({
        key,
        weekday: d.weekday,
        study: Boolean(hit),
        phase: hit?.phase ?? null,
        rehearsal: Boolean(hit?.rehearsal),
        minutes: hit ? (hit.rehearsal?.full ? PAPER_MINUTES[hit.rehearsal.skill] + 10 : hit.budget) : 0,
      });
    }
  }

  const totalMinutes = shaped.reduce(
    (a, d) => a + (d.rehearsal?.full ? PAPER_MINUTES[d.rehearsal.skill] + 10 : d.budget),
    0,
  );
  return {
    weeks,
    studyDays: study.length,
    tasksPerDay: dailyTaskTarget(opts.intensity),
    dailyMinutes: dailyMinuteBudget(opts.intensity, opts.dailyMinutes),
    totalTasks: shaped.reduce((a, d) => a + (d.rehearsal?.full ? 2 : Math.max(2, Math.round(d.budget / 15))), 0),
    totalMinutes,
    minutesPerWeek: weeks > 0 ? Math.round(totalMinutes / weeks) : totalMinutes,
    rehearsals: shaped.filter((d) => d.rehearsal).length,
    shares,
    days,
    endDate: days.length > 0 ? days[days.length - 1].key : null,
  };
}

/** Study days → the shaped calendar both the preview and the generator use. */
function shapeDays(
  studyDays: DateTime[],
  startDate: string,
  intensity: Intensity,
  dailyMinutes: number | undefined,
  shares: Record<Skill, number>,
): ShapedDay[] {
  const start = DateTime.fromISO(startDate).startOf("day");
  const base = studyDays.map((d, idx) => {
    const phase = phaseForDay(idx, studyDays.length);
    return {
      key: d.toISODate() as string,
      weekday: d.weekday,
      idx,
      week: Math.max(0, Math.floor(d.diff(start, "days").days / 7)),
      phase,
      budget: dayBudget(intensity, dailyMinutes, phase),
    };
  });
  const weeksCount = new Set(base.map((d) => d.week)).size || 1;
  const weeklyBudget = base.reduce((a, d) => a + d.budget, 0) / weeksCount;
  return placeRehearsals(base, shares, weeklyBudget);
}

// ── Coach lines ─────────────────────────────────────────────────────────────

const SKILL_LABEL: Record<Skill, string> = {
  reading: "Reading",
  listening: "Listening",
  writing: "Writing",
  speaking: "Speaking",
};

/**
 * Why this task is on this day, in one line the reader can argue with.
 *
 * A plan nobody believes is a plan nobody follows, and "Reading maintenance —
 * stay above target" on a task chosen by list order was not a reason, it was
 * filler. Every branch here names the actual evidence: the measured accuracy
 * on that question type, the graded criterion, the band gap, or the phase.
 */
function reasonFor(
  item: PlanItem,
  phase: Phase,
  gaps: Record<Skill, number>,
  targetBand: number | null,
  lib: PlanLibrary,
): string {
  if (item.type === "vocab") {
    return item.key === "vocab:new"
      ? "New words go into the box today; review brings them back."
      : "Spaced review — the words due before they fade.";
  }

  const skill = item.type as Skill;
  const label = SKILL_LABEL[skill];
  const target = targetBand != null ? targetBand.toFixed(1) : "target";

  if (item.rung === "paper") {
    return `Full ${label} paper, exam clock. The rehearsal, not the practice.`;
  }

  if (item.questionType && (skill === "reading" || skill === "listening")) {
    const need = lib.needForType(skill, item.questionType);
    if (need >= 0.5) {
      return `${questionTypeLabel(skill, item.questionType)} is your weakest ${label.toLowerCase()} type — this is the repeat.`;
    }
    if (need > 0) {
      return `${questionTypeLabel(skill, item.questionType)} is costing you marks. Interleaved on purpose.`;
    }
  }

  if (item.criterion) {
    const weakest = lib.weakestCriterion();
    if (weakest && weakest === item.criterion) {
      return `${item.criterion} is your lowest graded criterion — this is the drill for it.`;
    }
    if (item.rung === "produce") {
      return `A whole answer, graded on all four criteria. Nothing else moves ${label}.`;
    }
    return `Trains ${item.criterion} — one move at a time, checked instantly.`;
  }

  if (item.rung === "study") {
    return `The rule before the reps — ${label.toLowerCase()} foundations you are still paying for.`;
  }

  if (item.rung === "section") {
    return phase === "taper"
      ? `One timed ${skill === "reading" ? "passage" : "section"} — sharp, not exhausted.`
      : `One ${skill === "reading" ? "passage" : "section"} on the exam clock.`;
  }

  if (gaps[skill] >= 1) return `Closes the ${label} gap toward Band ${target}.`;
  if (phase === "diagnose") return `Baseline — so the plan knows where ${label} actually stands.`;
  if (phase === "taper") return "Keep sharp without burning out.";
  return `${label} upkeep — a skill left alone for a week goes backwards.`;
}

/** "20m" / "1h 30m" from minutes. */
function timeEstimate(minutes: number): string {
  if (minutes < 60) return `${minutes}m`;
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return m ? `${h}h ${m}m` : `${h}h`;
}

/**
 * When a pool is empty, what to ask for instead.
 *
 * Every skill can be reached by more than one rung, so a corpus that has not
 * been authored yet (or a book with no Speaking) degrades to the nearest real
 * thing instead of minting a task whose link 404s — which is how the old
 * generator produced "Reading: Gold 1 Test 37" for 45 listening-only tests.
 */
const RUNG_FALLBACK: Record<Rung, Rung[]> = {
  study: ["study", "drill", "section"],
  drill: ["drill", "section", "produce", "paper"],
  section: ["section", "drill", "paper", "produce"],
  paper: ["paper", "section", "drill"],
  produce: ["produce", "drill", "section"],
  vocab: ["vocab"],
};

// ── The generator ───────────────────────────────────────────────────────────

/**
 * Build a personalised study plan as a date→tasks map.
 *
 * The day's story is **learn → apply → perform → review**: a lesson where one
 * is owed, a drill on the question type the reader is measurably worst at, a
 * timed passage or a graded answer, and ten minutes of vocabulary that no day
 * is ever too short for. Rehearsals — whole papers under the exam clock — land
 * at the end of a study week, once a week through the build and twice through
 * the peak, and only when the week has the minutes to absorb one.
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

  const studyDays = planStudyDays(config.startDate, weeks, config);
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

  const lib = new PlanLibrary({
    catalog: ctx.catalog,
    weakTypes: ctx.weakTypes,
    criteria: ctx.criteria,
    completed: ctx.completed,
    seed: ctx.seed,
  });
  if (lib.available.size === 0) return {};

  const shares = skillShares(gaps);
  const dailyMinutes = ctx.dailyMinutes ?? config.dailyMinutes;
  const shaped = shapeDays(studyDays, config.startDate, config.intensity, dailyMinutes, shares);

  const spent: Record<Skill, number> = { reading: 0, listening: 0, writing: 0, speaking: 0 };
  const map: TaskMap = {};
  let uid = 0;
  const mkId = () => `pt-${start.toMillis()}-${uid++}`;
  // The diagnose sweep: each of the first days takes a skill nothing has
  // measured yet, so a baseline covers all four rather than three helpings of
  // whichever one the weighting happened to favour.
  const diagnosed = new Set<Skill>();
  // The last study day each skill was touched on, so none of them can go
  // quiet for a fortnight while the weighting pours everything into the
  // biggest gap. A skill left alone does not hold still; it decays.
  const lastTouched: Record<Skill, number> = {
    reading: -99,
    listening: -99,
    writing: -99,
    speaking: -99,
  };
  // The last day each productive skill handed in a graded answer, so the type
  // decks and the speaking drills get the days in between.
  const lastProduced: Record<Skill, number> = {
    reading: -99,
    listening: -99,
    writing: -99,
    speaking: -99,
  };

  for (const day of shaped) {
    const tasks = fillDay(day, {
      lib,
      shares,
      spent,
      diagnosed,
      lastTouched,
      lastProduced,
      gaps,
      targetBand: config.targetBand,
      mkId,
    });
    if (tasks.length > 0) map[day.key] = tasks;
  }

  return map;
}

/** Below this, a slot is not worth a row on the plan. */
const MIN_SLOT = 8;
/** Above this a day reads as a list, not a plan. */
const MAX_TASKS_PER_DAY = 6;
/** Study days a skill may go untouched before it jumps the queue. */
const STALE_DAYS = 5;
/**
 * Slots of one skill a single day may carry.
 *
 * Two. Three was tried and it is the number at which a day stops being a mix:
 * Speaking has five drills in total, so three of them today and three
 * tomorrow cannot avoid overlapping, and the plan produced `rapid-fire` on
 * two consecutive days purely because the day had run out of anything else
 * speaking-shaped to offer.
 */
const SKILL_SLOTS_PER_DAY = 2;

/**
 * Which rung a skill should be climbed on today, given what is left of the day.
 *
 * Writing and Speaking prefer the graded rung whenever the day can afford it,
 * because no answer key moves either — the type decks are the warm-up, and a
 * plan made only of warm-ups is why someone can drill for six weeks and sit
 * the same Writing band. Reading and Listening go the other way: drills while
 * there is still technique to fix, real passages on the clock once there is not.
 */
function rungFor(
  skill: Skill,
  phase: Phase,
  left: number,
  opts: { dayIdx: number; lastProduced: Record<Skill, number> },
): Rung {
  if (skill === "writing" || skill === "speaking") {
    // 16, not 22: Task 1 is a twenty-minute answer, and a plan that can only
    // ever afford Task 2 is one where a Light reader never writes anything.
    const affordable = left >= (skill === "writing" ? 16 : 14);
    // …but not *every* time. On a real 45-minute account this branch was
    // always affordable, so Writing was 26 graded Cambridge tasks and **zero**
    // of the twelve type decks, and Speaking used two of its five drills. The
    // decks are the warm-up the graded answer is supposed to follow: one
    // whole answer, then a couple of days sharpening one move at a time.
    const rested = opts.dayIdx - (opts.lastProduced[skill] ?? -99) >= 3;
    return affordable && rested ? "produce" : "drill";
  }
  if ((phase === "peak" || phase === "taper") && left >= 14) return "section";
  return "drill";
}

/** How long a slot for this skill on this rung should aim to be. */
function slotMinutes(skill: Skill, rung: Rung, left: number): number {
  if (rung === "produce") return skill === "writing" ? (left >= 34 ? 40 : 20) : 12;
  if (rung === "section") return skill === "reading" ? 20 : 12;
  if (rung === "study") return 9;
  return Math.min(Math.max(MIN_SLOT, left), skill === "reading" ? 22 : 18);
}

/**
 * One day, packed to its budget from real items.
 *
 * The important word is *real*: the slot says "about eighteen minutes of
 * Reading" and the library answers with a drill that is fifteen, so the day
 * has to be filled by asking and counting, not by dividing a budget into
 * equal shares up front. The previous attempt at this file did the latter and
 * produced 11-minute days against a 23-minute budget, because a six-minute
 * Writing deck was charged to the plan as eighteen.
 *
 * Order is the day's story: **learn → apply → perform → review**.
 */
function fillDay(
  day: ShapedDay,
  ctx: {
    lib: PlanLibrary;
    shares: Record<Skill, number>;
    spent: Record<Skill, number>;
    diagnosed: Set<Skill>;
    lastTouched: Record<Skill, number>;
    lastProduced: Record<Skill, number>;
    gaps: Record<Skill, number>;
    targetBand: number | null;
    mkId: () => string;
  },
): PlanTask[] {
  const { lib, shares, spent, diagnosed, lastTouched, lastProduced, gaps, targetBand, mkId } = ctx;
  const tasks: PlanTask[] = [];
  const available = lib.available;
  if (available.size === 0) return tasks;

  const vocabMinutes = Math.min(12, Math.max(5, Math.round(day.budget * 0.16)));
  let left = day.budget - vocabMinutes;

  const push = (item: PlanItem) => {
    tasks.push(toTask(item, day.phase, gaps, targetBand, lib, mkId()));
    if (item.type !== "vocab") {
      spent[item.type] += item.minutes;
      lastTouched[item.type] = day.idx;
      if (item.rung === "produce") lastProduced[item.type] = day.idx;
    }
    left -= item.minutes;
  };

  const closeWithVocab = () => {
    const item = lib.pickVocab(day.idx, vocabMinutes);
    if (item) tasks.push(toTask(item, day.phase, gaps, targetBand, lib, mkId()));
    return tasks;
  };

  // ── The rehearsal owns its day ────────────────────────────────────────────
  const rehearsal = day.rehearsal && available.has(day.rehearsal.skill) ? day.rehearsal : null;
  if (rehearsal) {
    const rung = lib.resolveRung(
      rehearsal.skill,
      rehearsal.full ? ["paper", "section"] : ["section", "drill", "paper"],
    );
    const item = rung
      ? lib.pick({
          rung,
          skill: rehearsal.skill,
          minutes: rehearsal.full ? PAPER_MINUTES[rehearsal.skill] : 20,
          phase: day.phase,
          dayIdx: day.idx,
        })
      : null;
    if (item) {
      push(item);
      // A whole paper plus its cool-down is the day. Anything stacked on top is
      // what made the old Mondays two hours long.
      if (item.rung === "paper") return closeWithVocab();
    }
  }

  // ── Learn: the rule before the reps ───────────────────────────────────────
  if ((day.phase === "diagnose" || day.phase === "build") && day.idx % 2 === 0 && left >= 12) {
    const skill = neediestSkill(shares, spent, { only: available, minutes: 9 });
    if (skill && lib.has(skill, "study")) {
      const item = lib.pick({ rung: "study", skill, minutes: 9, phase: day.phase, dayIdx: day.idx });
      if (item) push(item);
    }
  }

  // ── Apply and perform ─────────────────────────────────────────────────────
  const exhausted = new Set<Skill>();
  // Every study day carries at least one piece of skill work. A day whose
  // budget the week's rehearsal has borrowed down to twelve minutes is still a
  // study day, and "review 20 words" alone is not one.
  let forced = tasks.every((t) => t.type === "vocab");
  while ((left >= MIN_SLOT || forced) && tasks.length < MAX_TASKS_PER_DAY - 1) {
    const full = new Set(
      SKILLS.filter((s) => tasks.filter((t) => t.type === s).length >= SKILL_SLOTS_PER_DAY),
    );
    // During the baseline sweep, prefer a skill nothing has measured yet.
    const unmeasured =
      day.phase === "diagnose" && diagnosed.size < available.size
        ? new Set([...available].filter((s) => !diagnosed.has(s)))
        : null;
    // A skill nobody has touched for a working week takes the slot outright,
    // whatever the weighting says.
    const stale = new Set(
      [...available].filter(
        (s) => day.idx - lastTouched[s] >= STALE_DAYS && !full.has(s) && !exhausted.has(s),
      ),
    );
    const skill = neediestSkill(shares, spent, {
      only:
        stale.size > 0
          ? stale
          : unmeasured && unmeasured.size > 0
            ? unmeasured
            : available,
      exclude: new Set([...full, ...exhausted]),
      minutes: Math.min(Math.max(left, MIN_SLOT), 20),
    });
    if (!skill) break;

    const want = rungFor(skill, day.phase, Math.max(left, forced ? MIN_SLOT : 0), {
      dayIdx: day.idx,
      lastProduced,
    });
    const rung = lib.resolveRung(skill, RUNG_FALLBACK[want]);
    const item = rung
      ? lib.pick({
          rung,
          skill,
          minutes: slotMinutes(skill, rung, Math.max(left, forced ? MIN_SLOT : 0)),
          phase: day.phase,
          dayIdx: day.idx,
        })
      : null;
    if (!item) {
      exhausted.add(skill);
      if (exhausted.size >= available.size) break;
      continue;
    }
    push(item);
    diagnosed.add(skill);
    forced = false;
  }

  return closeWithVocab();
}

function toTask(
  item: PlanItem,
  phase: Phase,
  gaps: Record<Skill, number>,
  targetBand: number | null,
  lib: PlanLibrary,
  id: string,
): PlanTask {
  return {
    id,
    title: item.title,
    type: item.type,
    href: item.href,
    minutes: item.minutes,
    timeEstimate: timeEstimate(item.minutes),
    phase,
    rung: item.rung,
    reason: reasonFor(item, phase, gaps, targetBand, lib),
    ...(item.count != null ? { count: item.count } : {}),
    ...(item.unit ? { unit: item.unit } : {}),
    ...(item.isMock ? { isMock: true } : {}),
    ...(item.section != null ? { section: item.section } : {}),
    ...(item.questionType ? { questionType: item.questionType } : {}),
    ...(item.criterion ? { criterion: item.criterion } : {}),
  };
}

// ── Regenerating without losing anything ────────────────────────────────────

/**
 * Every task id in the plan made unique, the same way every time.
 *
 * Plans written before `mergePlans` minted unique ids can hold two tasks with
 * one id — a re-plan's fresh `wk-<day>-0` beside the ticked `wk-<day>-0` it
 * kept. A tick, a drag and a React key all find a task by id, so every reader
 * and every writer of the plan runs it through this: the first task to carry
 * an id keeps it, each later one takes the next free `-2`, `-3`. Days are
 * walked in date order and tasks in list order, so a read and a write of the
 * same stored plan agree on every id without either telling the other — and
 * the first write after a read stores the repaired ids for good.
 *
 * Returns the map it was given, untouched, when nothing repeats.
 */
export function uniqueTaskIds(tasks: TaskMap): TaskMap {
  const all = new Set<string>();
  let repeated = false;
  for (const list of Object.values(tasks)) {
    if (!Array.isArray(list)) continue;
    for (const t of list) {
      if (!t || typeof t.id !== "string") continue;
      if (all.has(t.id)) repeated = true;
      all.add(t.id);
    }
  }
  if (!repeated) return tasks;

  const seen = new Set<string>();
  const out: TaskMap = {};
  for (const day of Object.keys(tasks).sort()) {
    const list = tasks[day];
    if (!Array.isArray(list)) {
      out[day] = list;
      continue;
    }
    out[day] = list.map((t) => {
      if (!t || typeof t.id !== "string") return t;
      if (!seen.has(t.id)) {
        seen.add(t.id);
        return t;
      }
      let n = 2;
      while (all.has(`${t.id}-${n}`) || seen.has(`${t.id}-${n}`)) n++;
      const id = `${t.id}-${n}`;
      seen.add(id);
      return { ...t, id };
    });
  }
  return out;
}

/**
 * Fold a freshly generated plan into the one the reader already has.
 *
 * "Regenerate" used to overwrite `tasks` wholesale: every tick, every
 * hand-added task and every drag-and-drop went, and the progress chip on the
 * setup screen reset to 0%. That is a destructive action behind a button
 * labelled like a refresh, and it is the reason a reader who wanted a slightly
 * different schedule could not have one.
 *
 * Three rules, in order:
 *   1. **The past is history.** Days before `fromDate` are kept exactly.
 *   2. **Finished work is a record, not a suggestion.** A task marked done on
 *      or after `fromDate` stays on its day.
 *   3. **What the reader wrote is theirs.** Hand-added tasks stay.
 * Everything else is replaced, and a fresh task that duplicates a kept one is
 * dropped rather than shown twice.
 */
export function mergePlans(
  existing: TaskMap | null | undefined,
  fresh: TaskMap,
  fromDate: string,
): TaskMap {
  const out: TaskMap = {};
  const keptHrefs = new Map<string, Set<string>>();

  for (const [day, list] of Object.entries(uniqueTaskIds(existing ?? {}))) {
    if (!Array.isArray(list) || list.length === 0) continue;
    if (day < fromDate) {
      out[day] = list;
      continue;
    }
    const keep = list.filter((t) => t && (t.done === true || t.custom === true));
    if (keep.length > 0) {
      out[day] = keep;
      keptHrefs.set(day, new Set(keep.map((t) => t.href)));
    }
  }

  // Ids must stay unique across the whole plan: a tick, a move on the day
  // planner and a React key all find a task by id. Generated ids are
  // positional (`wk-<day>-<i>`), so a re-plan mints exactly the ids of the
  // tasks it is keeping, and before this a ticked task and its fresh
  // replacement shared one — ticking either flipped both.
  const taken = new Set<string>();
  for (const list of Object.values(out)) for (const t of list) taken.add(t.id);
  const unique = (t: PlanTask): PlanTask => {
    if (!taken.has(t.id)) {
      taken.add(t.id);
      return t;
    }
    let n = 2;
    while (taken.has(`${t.id}-${n}`)) n++;
    const id = `${t.id}-${n}`;
    taken.add(id);
    return { ...t, id };
  };

  for (const [day, raw] of Object.entries(fresh)) {
    if (!Array.isArray(raw) || raw.length === 0) continue;
    const list = raw.map(unique);
    const kept = out[day];
    if (!kept) {
      out[day] = list;
      continue;
    }
    const seen = keptHrefs.get(day) ?? new Set<string>();
    // A day already holding finished work gets the rest of its fresh tasks,
    // minus anything it has already done.
    out[day] = [...kept, ...list.filter((t) => !seen.has(t.href))];
  }

  return out;
}

export const INTENSITY_LABELS: Record<Intensity, { label: string; sub: string }> = {
  light: { label: "Light", sub: "~20m/day" },
  standard: { label: "Standard", sub: "~30m/day" },
  intense: { label: "Intense", sub: "~40m+/day" },
};

export const PHASE_LABELS: Record<Phase, string> = {
  diagnose: "Diagnose",
  build: "Build",
  peak: "Peak",
  taper: "Taper",
};

export const RUNG_LABELS: Record<Rung, string> = {
  study: "Lesson",
  drill: "Drill",
  section: "Timed section",
  paper: "Full paper",
  produce: "Graded answer",
  vocab: "Vocabulary",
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
    parts.push(`${SKILL_LABEL[topSkill]} is the lever`);
  }
  if (daysToExam != null && daysToExam >= 0) {
    parts.push(daysToExam === 0 ? "Exam today" : `${daysToExam} days left`);
  }
  return parts.join(" · ") || "Your personalised study path";
}

/** Re-exported for callers that used to import it from here. */
export { neediestSkill, SKILLS };
