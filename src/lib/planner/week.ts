/**
 * "Plan my week": seven days built from a handful of counts.
 *
 * The exam-horizon generator in `plan.ts` decides everything for the reader —
 * phases, minute budgets, band-gap shares, when a rehearsal falls. That is a
 * lot of machinery to put behind a first visit, and it answered questions a
 * student had not asked while hiding the ones they had: how many drills, and
 * which Listening section or Reading passage to work on. This
 * module answers exactly those, and still lets `PlanLibrary` choose *which*
 * drill and *which* test, so weak question types, interleaving and "never
 * what you already finished" keep working.
 *
 * Seven days only. A week is a promise a reader can keep and re-plan; twelve
 * weeks drawn on day one is a promise the product makes for them.
 */

import { DateTime } from "luxon";
import type { PlanItem, PlanLibrary } from "./library";
import type { PlanTask, TaskMap, WeekSetup } from "./types";

export const WEEK_LENGTH = 7;
/** The last two days of the week are mock days. */
export const MOCK_DAYS = 2;
export const PRACTICE_DAYS = WEEK_LENGTH - MOCK_DAYS;
export const MAX_DRILLS_PER_DAY = 3;
export const LISTENING_SECTIONS = [1, 2, 3, 4];
export const READING_PASSAGES = [1, 2, 3];

/**
 * One drill of each, and the hardest part of each paper — Listening Section 4
 * (the monologue with no break) and Reading Passage 3 (the longest text) are
 * where most students lose their marks.
 */
export const DEFAULT_WEEK_SETUP: WeekSetup = {
  listeningDrills: 1,
  readingDrills: 1,
  listeningSections: [4],
  readingPassages: [3],
  vocab: true,
  startTime: "19:00",
};

/** The start times the dialog offers in one tap; any other is typed. */
export const START_TIME_PRESETS = [
  { time: "07:00", label: "Morning" },
  { time: "13:00", label: "Afternoon" },
  { time: "19:00", label: "Evening" },
  { time: "21:00", label: "Night" },
] as const;

/** Break between two tasks on the same day, so the times read as a plan. */
export const BREAK_MINUTES = 5;

/** `HH:mm` → minutes after midnight, or null when it is not a clock time. */
export function clockMinutes(hhmm: unknown): number | null {
  if (typeof hhmm !== "string") return null;
  const m = /^(\d{2}):(\d{2})$/.exec(hhmm);
  if (!m) return null;
  const h = Number(m[1]);
  const min = Number(m[2]);
  return h < 24 && min < 60 ? h * 60 + min : null;
}

/** Minutes after midnight → `HH:mm`, clamped to the day. */
export function clockString(minutes: number): string {
  const m = Math.max(0, Math.min(24 * 60 - 1, Math.round(minutes)));
  return `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
}

function clampInt(v: unknown, lo: number, hi: number, fallback: number): number {
  const n = Number(v);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(hi, Math.max(lo, Math.round(n)));
}

function parts(raw: unknown, allowed: number[], fallback: number[]): number[] {
  if (!Array.isArray(raw)) return fallback;
  return allowed.filter((n) => raw.map(Number).includes(n));
}

/**
 * Coerce anything — a request body, a stored config — into a valid setup. An
 * answer from the older five-question dialog has none of these keys and comes
 * back as the defaults.
 */
export function normalizeWeekSetup(raw: unknown): WeekSetup {
  const v = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const d = DEFAULT_WEEK_SETUP;
  return {
    listeningDrills: clampInt(v.listeningDrills, 0, MAX_DRILLS_PER_DAY, d.listeningDrills),
    readingDrills: clampInt(v.readingDrills, 0, MAX_DRILLS_PER_DAY, d.readingDrills),
    listeningSections: parts(v.listeningSections, LISTENING_SECTIONS, d.listeningSections),
    readingPassages: parts(v.readingPassages, READING_PASSAGES, d.readingPassages),
    vocab: typeof v.vocab === "boolean" ? v.vocab : d.vocab,
    // Snapped to five minutes — what the timeline drags in.
    startTime: (() => {
      const m = clockMinutes(v.startTime);
      return m == null ? d.startTime : clockString(Math.round(m / 5) * 5);
    })(),
  };
}

/** The seven dates starting at `startDate`; the last two are mock days. */
export function weekDates(startDate: string): { key: string; mock: boolean }[] {
  const start = DateTime.fromISO(startDate);
  return Array.from({ length: WEEK_LENGTH }, (_, i) => ({
    key: start.plus({ days: i }).toISODate() as string,
    mock: i >= PRACTICE_DAYS,
  }));
}

type Part = { skill: "listening" | "reading"; n: number };

/**
 * The chosen sections and passages, interleaved — L4, R3, L4, R3 … — so two
 * days running never ask for the same paper.
 */
function partQueue(setup: WeekSetup): Part[] {
  const l = setup.listeningSections.map((n) => ({ skill: "listening" as const, n }));
  const r = setup.readingPassages.map((n) => ({ skill: "reading" as const, n }));
  const out: Part[] = [];
  for (let i = 0; i < Math.max(l.length, r.length); i++) {
    if (l[i]) out.push(l[i]);
    if (r[i]) out.push(r[i]);
  }
  return out;
}

/** Enough parts a day that every one chosen comes up at least once. */
function partsPerDay(setup: WeekSetup): number {
  return Math.ceil(partQueue(setup).length / PRACTICE_DAYS);
}

const DRILL_MINUTES = 15;
const VOCAB_MINUTES = 10;
const PART_MINUTES = { listening: 12, reading: 20 } as const;
/** A full Listening paper (40) and a full Reading paper (60), one sitting. */
const MOCK_MINUTES = 100;

/** The numbers the dialog shows under its questions, before anything is built. */
export function weekSummary(setup: WeekSetup) {
  const q = partQueue(setup);
  const perDay = partsPerDay(setup);
  let partMinutes = 0;
  for (let i = 0; i < perDay * PRACTICE_DAYS && q.length > 0; i++) {
    partMinutes += PART_MINUTES[q[i % q.length].skill];
  }
  const drills = (setup.listeningDrills + setup.readingDrills) * PRACTICE_DAYS;
  const vocab = setup.vocab ? VOCAB_MINUTES : 0;
  const practiceTotal = drills * DRILL_MINUTES + partMinutes + vocab * PRACTICE_DAYS;
  return {
    drills,
    parts: q.length > 0 ? perDay * PRACTICE_DAYS : 0,
    mocks: MOCK_DAYS,
    minutesPerPracticeDay: Math.round(practiceTotal / PRACTICE_DAYS / 5) * 5,
    minutesPerMockDay: MOCK_MINUTES + vocab,
  };
}

function timeEstimate(minutes: number): string {
  if (minutes < 60) return `${minutes}m`;
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return m ? `${h}h ${m}m` : `${h}h`;
}

function toTask(item: PlanItem, id: string, at: string): PlanTask {
  return {
    id,
    at,
    title: item.title,
    type: item.type,
    href: item.href,
    minutes: item.minutes,
    timeEstimate: timeEstimate(item.minutes),
    rung: item.rung,
    ...(item.count != null ? { count: item.count } : {}),
    ...(item.unit ? { unit: item.unit } : {}),
    ...(item.isMock ? { isMock: true } : {}),
    ...(item.section != null ? { section: item.section } : {}),
    ...(item.questionType ? { questionType: item.questionType } : {}),
    ...(item.criterion ? { criterion: item.criterion } : {}),
  };
}

/** `/tests/reading/<book>/<n>` → `<book>/<n>`, the test both papers share. */
function testOf(href: string): string {
  return href.split("?")[0].split("/").slice(3).join("/");
}

/**
 * One mock: the Listening and the Reading paper of the **same** test, in the
 * order the exam sits them. Two papers from different books is two practice
 * sessions, not a mock.
 */
function pickMock(lib: PlanLibrary, dayIdx: number): PlanItem[] {
  const base = { rung: "paper" as const, phase: "peak" as const, dayIdx };
  const reading = lib.pick({ ...base, skill: "reading", minutes: 60 });
  const listening =
    (reading &&
      lib.pick({ ...base, skill: "listening", minutes: 40, accept: (it) => testOf(it.href) === testOf(reading.href) })) ??
    lib.pick({ ...base, skill: "listening", minutes: 40 });
  return [listening, reading].filter((x): x is PlanItem => x != null);
}

/**
 * Build the seven days. Deterministic for the same library and setup.
 *
 * Days 1–5: the Listening drills, the Reading drills, the chosen sections and
 * passages (one or more a day, taking turns), and vocabulary. Days 6–7: a full
 * mock each and vocabulary — nothing else, because a 100-minute sitting is the
 * day's work.
 */
export function buildWeek(setup: WeekSetup, lib: PlanLibrary, startDate: string): TaskMap {
  const out: TaskMap = {};
  const queue = partQueue(setup);
  const perDay = partsPerDay(setup);
  let turn = 0;

  weekDates(startDate).forEach((day, dayIdx) => {
    const items: PlanItem[] = [];
    const add = (it: PlanItem | null) => {
      if (it) items.push(it);
    };

    if (day.mock) {
      items.push(...pickMock(lib, dayIdx));
    } else {
      for (const skill of ["listening", "reading"] as const) {
        const n = skill === "listening" ? setup.listeningDrills : setup.readingDrills;
        for (let i = 0; i < n; i++) {
          add(lib.pick({ rung: "drill", skill, minutes: DRILL_MINUTES, phase: "build", dayIdx }));
        }
      }
      for (let i = 0; i < perDay && queue.length > 0; i++, turn++) {
        const part = queue[turn % queue.length];
        add(
          lib.pick({
            rung: "section",
            skill: part.skill,
            minutes: PART_MINUTES[part.skill],
            phase: "build",
            dayIdx,
            accept: (it) => it.section === part.n,
          }),
        );
      }
    }

    if (setup.vocab) add(lib.pickVocab(dayIdx, VOCAB_MINUTES));

    if (items.length > 0) {
      // End to end from the start time, a short break between. A day that
      // would run past midnight stops at 23:59 rather than wrapping into the
      // next one; the reader moves it on the timeline.
      let clock = clockMinutes(setup.startTime) ?? clockMinutes(DEFAULT_WEEK_SETUP.startTime)!;
      out[day.key] = items.map((it, i) => {
        const task = toTask(it, `wk-${day.key}-${i}`, clockString(clock));
        clock += it.minutes + BREAK_MINUTES;
        return task;
      });
    }
  });

  return out;
}
