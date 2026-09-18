/**
 * The shape of the plan before any content is chosen.
 *
 * This module answers three questions and nothing else: **how long** each day
 * is, **which skill** each slot on it belongs to, and **which days are
 * rehearsals**. `library.ts` then finds the real item for each slot.
 *
 * The split exists because the previous generator answered all three with one
 * constant — `MOCK_WEEKDAYS = {Mon, Wed, Fri}` — and that single line is what
 * made a "Light, ~15–25m/day" plan schedule 87 minutes a day, put three full
 * Cambridge Reading papers *and* three Listening papers into every week, and
 * ignore the band gaps it claimed to be weighted by. Time is the thing a
 * learner actually has and the thing a plan actually spends, so the plan is
 * built in minutes.
 *
 * Pure: no dates beyond what it is handed, no I/O, no randomness.
 */

import type { Intensity, Phase, Skill } from "./types";

export const SKILLS: Skill[] = ["reading", "listening", "writing", "speaking"];

/** Multiplier on the reader's own daily goal. */
const INTENSITY_MIN_MULT: Record<Intensity, number> = {
  light: 0.75,
  standard: 1,
  intense: 1.35,
};

const DEFAULT_DAILY_MIN = 30;

/**
 * How hard each phase leans on the budget.
 *
 * Diagnose is short and deliberately easy — its job is to produce four numbers,
 * not to exhaust someone on day one. Peak is the only phase allowed to ask for
 * more than the reader signed up for, and only by 15%. Taper is 55%, because a
 * taper that still fills the day is not a taper.
 */
const PHASE_BUDGET: Record<Phase, number> = {
  diagnose: 0.85,
  build: 1,
  peak: 1.15,
  taper: 0.55,
};

/** Tasks a study day carries: standard 4, intense up to 5, light 3.
 *  Retained because the preview and old stored configs speak in task counts;
 *  the generator itself now packs by minutes. */
export function dailyTaskTarget(intensity: Intensity): number {
  return intensity === "intense" ? 5 : intensity === "light" ? 3 : 4;
}

export function dailyMinuteBudget(intensity: Intensity, dailyMinutes?: number): number {
  const base = dailyMinutes && dailyMinutes > 0 ? dailyMinutes : DEFAULT_DAILY_MIN;
  return Math.max(15, Math.round(base * INTENSITY_MIN_MULT[intensity]));
}

/** The minutes one study day in this phase is allowed to spend. */
export function dayBudget(
  intensity: Intensity,
  dailyMinutes: number | undefined,
  phase: Phase,
): number {
  return Math.max(12, Math.round(dailyMinuteBudget(intensity, dailyMinutes) * PHASE_BUDGET[phase]));
}

/**
 * Phase for a study day (0-based index among study days only).
 *
 * Diagnose is at most the first three days *and* at most a tenth of the plan:
 * on a one-week plan a 10% diagnose is half a day and on a twelve-week plan it
 * is six, and neither is a baseline — it is either no measurement or a week of
 * measuring instead of practising.
 */
export function phaseForDay(dayIdx: number, totalStudyDays: number): Phase {
  if (totalStudyDays <= 0) return "build";
  const diagnoseDays = Math.min(3, Math.max(1, Math.ceil(totalStudyDays * 0.1)));
  if (dayIdx < diagnoseDays) return "diagnose";
  const t = dayIdx / totalStudyDays;
  if (t < 0.55) return "build";
  if (t < 0.85) return "peak";
  return "taper";
}

/**
 * The share of the plan's minutes each skill should get.
 *
 * `gap ** 1.4` rather than `gap`: a skill a band and a half below target needs
 * more than 1.5× the time of one half a band below, because the work is not
 * linear in the gap — but `gap ** 2` starves the other three, and a plan that
 * spends nine tenths of itself on Writing fails the exam on Listening.
 *
 * The clamp is the other half of that argument. No skill drops under 12% (all
 * four are sat on the same day and an untouched one decays) and none passes
 * 40% (the reader came for IELTS, not for one paper of it).
 */
export function skillShares(gaps: Record<Skill, number>): Record<Skill, number> {
  const MIN = 0.12;
  const MAX = 0.4;
  const raw = {} as Record<Skill, number>;
  let total = 0;
  for (const s of SKILLS) {
    const v = Math.pow(Math.max(0.15, gaps[s] ?? 0.15), 1.4);
    raw[s] = v;
    total += v;
  }
  const out = {} as Record<Skill, number>;
  for (const s of SKILLS) out[s] = total > 0 ? raw[s] / total : 1 / SKILLS.length;

  // Water-fill: clamp, then push the leftover onto whichever skills can still
  // take it. The subtlety that matters is the case where *every* skill clamps
  // at once — one skill five bands off target and three at the floor — because
  // then there is no unclamped skill to hand the slack to. An earlier version
  // gave up there and returned shares summing to 0.76, which is not a split at
  // all: it silently under-allocated the whole plan, and it only showed up on
  // a real account, because every gap shape a test had invented left at least
  // one skill in the middle.
  for (let pass = 0; pass < 8; pass++) {
    for (const s of SKILLS) out[s] = Math.min(MAX, Math.max(MIN, out[s]));
    const sum = SKILLS.reduce((a, s) => a + out[s], 0);
    const slack = 1 - sum;
    if (Math.abs(slack) < 1e-9) break;
    // Room to grow when we are short, room to shrink when we have overspent.
    const movable = SKILLS.filter((s) => (slack > 0 ? out[s] < MAX : out[s] > MIN));
    if (movable.length === 0) break;
    const weight = movable.reduce((a, s) => a + out[s], 0);
    for (const s of movable) {
      out[s] += weight > 0 ? (slack * out[s]) / weight : slack / movable.length;
    }
  }
  return out;
}

/**
 * The skill whose running minutes are furthest behind its share.
 *
 * A largest-deficit walk rather than a shuffled ring: over a plan it makes the
 * realised split converge on `skillShares`, which is the whole claim the setup
 * screen makes ("weighted to close your biggest skill gaps"). `exclude` is how
 * a day avoids spending itself on one paper.
 *
 * `minutes` is the size of the slot about to be filled, and it is what makes
 * the very first call answerable: with nothing spent yet every deficit is
 * zero, and without it the walk would open every plan ever generated on
 * Reading because Reading is first in the array.
 */
export function neediestSkill(
  shares: Record<Skill, number>,
  spent: Record<Skill, number>,
  opts: {
    minutes?: number;
    exclude?: ReadonlySet<Skill>;
    only?: ReadonlySet<Skill>;
  } = {},
): Skill | null {
  const total = SKILLS.reduce((a, s) => a + (spent[s] ?? 0), 0) + (opts.minutes ?? 15);
  let best: Skill | null = null;
  let bestDeficit = -Infinity;
  for (const s of SKILLS) {
    if (opts.only && !opts.only.has(s)) continue;
    if (opts.exclude?.has(s)) continue;
    const deficit = shares[s] * total - (spent[s] ?? 0);
    if (deficit > bestDeficit) {
      bestDeficit = deficit;
      best = s;
    }
  }
  return best;
}

// ── Rehearsals ──────────────────────────────────────────────────────────────

/** A full paper, in minutes, as the exam times it. */
export const PAPER_MINUTES: Record<Skill, number> = {
  reading: 60,
  listening: 40,
  writing: 60,
  speaking: 14,
};

/**
 * How many rehearsals a week of this phase wants.
 *
 * Nothing in diagnose: a baseline is four short measurements, not three hours
 * of papers before the reader has been taught anything. One a week through
 * build, two through peak, and exactly one early in the taper — the last days
 * before an exam are for keeping sharp, and a full paper two days out buys a
 * bad mood rather than a band.
 */
export function mocksPerWeek(phase: Phase): number {
  switch (phase) {
    case "diagnose":
      return 0;
    case "build":
      return 1;
    case "peak":
      return 2;
    case "taper":
      return 0;
  }
}

/**
 * Can a week of this size absorb a whole paper?
 *
 * A 60-minute Reading paper inside a 115-minute week is not a rehearsal, it is
 * the reason the reader stops opening the app — so under the bar it downgrades
 * to one timed passage or section, the same skill at a size the week holds.
 *
 * Peak is the one place the bar drops, because the trade changes. Sitting a
 * whole paper at least once before the exam is not a nice-to-have, and a reader
 * three weeks out who has never done 40 questions in 60 minutes will find that
 * out on the day. So a peak week will spend three fifths of itself on one
 * sitting where a build week would not.
 */
export function weekCanHoldPaper(
  weeklyBudget: number,
  paperMinutes: number,
  phase: Phase = "build",
): boolean {
  return weeklyBudget >= paperMinutes * (phase === "peak" ? 1.5 : 2.2);
}

/**
 * Give a week back the minutes its rehearsal took.
 *
 * A full paper is three ordinary days of a light plan, and bolting it on top
 * of an unchanged week is how the old generator turned "~15–25m/day" into 87.
 * A rehearsal **borrows from its own week** instead: the other days in it
 * shrink so the week still costs roughly what the reader signed up for, with a
 * floor so no day collapses to nothing.
 */
function rebalanceWeeks(days: ShapedDay[]): ShapedDay[] {
  const FLOOR = 15;
  const byWeek = new Map<number, ShapedDay[]>();
  for (const d of days) {
    const list = byWeek.get(d.week) ?? [];
    list.push(d);
    byWeek.set(d.week, list);
  }
  for (const week of byWeek.values()) {
    const heavy = week.filter((d) => d.rehearsal?.full);
    if (heavy.length === 0) continue;
    const weekTarget = week.reduce((a, d) => a + d.budget, 0);
    const cost = heavy.reduce((a, d) => a + PAPER_MINUTES[d.rehearsal!.skill] + 10, 0);
    const others = week.filter((d) => !d.rehearsal?.full);
    const othersTotal = others.reduce((a, d) => a + d.budget, 0);
    if (others.length === 0 || othersTotal <= 0) continue;
    const left = Math.max(FLOOR * others.length, weekTarget - cost);
    const scale = left / othersTotal;
    for (const d of others) d.budget = Math.max(FLOOR, Math.round(d.budget * scale));
  }
  return days;
}

export interface ShapedDay {
  /** ISO date. */
  key: string;
  /** Luxon weekday, 1 = Monday. */
  weekday: number;
  /** 0-based index among study days. */
  idx: number;
  /** 0-based week within the plan. */
  week: number;
  phase: Phase;
  /** Minutes this day is allowed to spend, before a rehearsal overrides it. */
  budget: number;
  /** Set when this day is a rehearsal: the paper, and whether it is the whole one. */
  rehearsal: { skill: Skill; full: boolean } | null;
}

/**
 * Where the rehearsals go.
 *
 * On the **last study day of the week**, and for a two-a-week phase also the
 * middle one. A full paper wants an unbroken hour, and the end of someone's
 * study week is the likeliest place they have one — which is a better answer
 * than "Monday, Wednesday and Friday because those are 1, 3 and 5".
 *
 * Which paper alternates by deficit between Reading and Listening, the two
 * that have a whole objective paper to sit. Writing and Speaking rehearse
 * through the `produce` rung, which is graded, shorter, and can happen on an
 * ordinary day.
 */
export function placeRehearsals(
  days: Omit<ShapedDay, "rehearsal">[],
  shares: Record<Skill, number>,
  weeklyBudget: number,
): ShapedDay[] {
  const byWeek = new Map<number, Omit<ShapedDay, "rehearsal">[]>();
  for (const d of days) {
    const list = byWeek.get(d.week) ?? [];
    list.push(d);
    byWeek.set(d.week, list);
  }

  const rehearsalAt = new Map<string, { skill: Skill; full: boolean }>();
  // Deficit counters for the two paper skills, so the alternation tracks the
  // gap instead of flipping blindly.
  const sat: Record<"reading" | "listening", number> = { reading: 0, listening: 0 };

  for (const [, week] of [...byWeek.entries()].sort((a, b) => a[0] - b[0])) {
    // A rehearsal never lands on a diagnose or a taper day, so the candidates
    // are the rest of the week — and the count comes from the candidates' own
    // phases, not the week's last day. Reading it off the last day is how the
    // final week of a short plan got no rehearsal at all: its last day is a
    // taper day, taper wants none, and the two peak days before it were never
    // considered.
    const open = week.filter((d) => d.phase === "build" || d.phase === "peak");
    if (open.length === 0) continue;
    const want = Math.max(...open.map((d) => mocksPerWeek(d.phase)));
    if (want <= 0) continue;

    const picks: number[] = [open.length - 1];
    if (want >= 2 && open.length >= 3) picks.push(Math.floor((open.length - 1) / 2));

    for (const at of picks.slice(0, want)) {
      const day = open[at];
      if (!day) continue;
      // Renormalised across the two paper skills, or the split is measured
      // against a total the other two skills own most of: Reading on 12% and
      // Listening on 36% is one rehearsal in four, not two.
      const pair = (shares.reading ?? 0.25) + (shares.listening ?? 0.25) || 1;
      const rShare = (shares.reading ?? 0.25) / pair;
      const lShare = (shares.listening ?? 0.25) / pair;
      const n = sat.reading + sat.listening + 1;
      const skill: "reading" | "listening" =
        rShare * n - sat.reading > lShare * n - sat.listening ? "reading" : "listening";
      sat[skill] += 1;
      rehearsalAt.set(day.key, {
        skill,
        full: weekCanHoldPaper(weeklyBudget, PAPER_MINUTES[skill], day.phase),
      });
    }
  }

  // One taper check: the first taper day, always a section rather than a paper.
  const taper = days.filter((d) => d.phase === "taper");
  if (taper.length > 2) {
    const first = taper[0];
    const skill: Skill = (shares.reading ?? 0) >= (shares.listening ?? 0) ? "reading" : "listening";
    rehearsalAt.set(first.key, { skill, full: false });
  }

  return rebalanceWeeks(days.map((d) => ({ ...d, rehearsal: rehearsalAt.get(d.key) ?? null })));
}
