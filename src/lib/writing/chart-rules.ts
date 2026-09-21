/**
 * What makes a Task 1 chart well-formed, and what stops the corpus from
 * collapsing back into three drawings.
 *
 * Kept apart from `chart-svg.tsx` for the reason `process-rules.ts` is kept
 * apart from `process-svg.tsx`: three things need these rules and only one of
 * them can render JSX — the drawing itself, `chart-forms.test.ts` in CI, and
 * `npm run writing:forms` at the terminal. A rule that exists in two copies is
 * a rule the page and the CLI eventually disagree about.
 *
 * Pure: no React, no fs.
 */

import type { ChartForm, ChartSpec } from "@/data/drills/productive/content";
import type { Visual } from "./visuals";

export const CHART_FORMS: readonly ChartForm[] = [
  "bar",
  "hbar",
  "stacked",
  "stacked100",
  "line",
  "area",
  "combo",
  "pie",
  "donut",
  "pyramid",
] as const;

/**
 * Which Task 1 question type each form belongs to.
 *
 * The seven types in `task-types.ts` are what a candidate navigates by — "I'm
 * bad at pie charts" — and they are not the same axis as the drawing. A
 * stacked column and a population pyramid are both *bar chart* questions; a
 * donut is a *pie chart* question; a column-and-line pair is a *mixed* one,
 * because its whole difficulty is writing one overview that covers two
 * measures. The map is the thing that stops a form being filed under a type
 * whose language it does not teach, and `chart-forms.test.ts` checks it.
 */
export const FORM_TYPE: Readonly<Record<ChartForm, string>> = {
  bar: "bar-chart",
  hbar: "bar-chart",
  stacked: "bar-chart",
  stacked100: "bar-chart",
  pyramid: "bar-chart",
  line: "line-graph",
  area: "line-graph",
  pie: "pie-chart",
  donut: "pie-chart",
  combo: "mixed",
};

/** Forms whose segments are parts of one whole, so a negative is meaningless. */
const PARTS_OF_A_WHOLE: readonly ChartForm[] = ["stacked", "stacked100", "area", "pie", "donut", "pyramid"];

/** Forms that need two or more series to mean anything at all. */
const NEEDS_TWO_SERIES: readonly ChartForm[] = ["stacked", "stacked100", "area", "combo", "pyramid"];

/**
 * The most of the chart corpus any one form may take.
 *
 * Looser than the 35% the process diagrams get, and deliberately: grouped
 * columns, lines and pies are what the paper prints most, and a cap tight
 * enough to force a pyramid where a column chart is the honest drawing would
 * be teaching the corpus's variety rather than the exam's. What it refuses is
 * the state the corpus was actually in — three forms and nothing else.
 */
export const FORM_SHARE_CAP = 0.3;

/** Below this many charts the cap is arithmetic rather than a judgement. */
export const FORM_CAP_FLOOR = 12;

/** How close to 100 a set of shares has to add up before it is one whole. */
const HUNDRED_TOLERANCE = 1;

const sum = (values: readonly number[]) => values.reduce((a, b) => a + b, 0);

/**
 * Why this chart cannot be drawn, or null when it can.
 *
 * The ceilings are legibility rather than taste, and each one is the point at
 * which the drawing stops answering the question the candidate is being asked.
 * Five grouped series in one slot is five 6px bars; nine horizontal rows in a
 * 220-unit frame is a 14-unit row with a 7.5px label in it. A chart whose
 * values cannot be read off it is not a harder chart, it is an unanswerable
 * one — the same argument the map drills reached about a missing picture.
 */
export function validateChart(spec: ChartSpec): string | null {
  if (!CHART_FORMS.includes(spec.kind)) return `unknown chart form "${spec.kind}"`;
  if (!spec.title?.trim()) return "a chart needs the caption a paper prints";
  if (!spec.unit?.trim()) return "a chart needs a unit";
  if (spec.categories.length < 2) return "a chart needs at least two categories";
  if (!spec.series.length) return "a chart needs a series";

  for (const s of spec.series) {
    if (!s.name?.trim()) return "every series needs a name — the legend prints it";
    if (s.values.length !== spec.categories.length) {
      return `series "${s.name}" has ${s.values.length} values for ${spec.categories.length} categories`;
    }
    if (s.values.some((v) => typeof v !== "number" || !Number.isFinite(v))) {
      return `series "${s.name}" has a non-numeric value`;
    }
    if (PARTS_OF_A_WHOLE.includes(spec.kind) && s.values.some((v) => v < 0)) {
      return `"${spec.kind}" draws parts of a whole, so "${s.name}" cannot go negative`;
    }
  }

  if (NEEDS_TWO_SERIES.includes(spec.kind) && spec.series.length < 2) {
    return `"${spec.kind}" needs two or more series — with one it is a plain ${spec.kind === "pyramid" ? "bar chart" : "column chart"}`;
  }

  switch (spec.kind) {
    case "bar":
      // Four series is eight bars a slot at five categories; past that the
      // group merges into one block and the reader measures nothing.
      if (spec.series.length > 4) return `${spec.series.length} grouped series will not separate — stack them or split the chart`;
      return null;
    case "hbar":
      if (spec.categories.length > 9) return `${spec.categories.length} rows will not fit the frame`;
      if (spec.series.length > 3) return "more than three bars per row stops being readable sideways";
      return null;
    case "stacked":
      if (spec.series.length > 6) return "six segments is the most a column can be cut into";
      return null;
    case "stacked100":
      if (spec.series.length > 6) return "six segments is the most a column can be cut into";
      for (const [i, c] of spec.categories.entries()) {
        const total = sum(spec.series.map((s) => s.values[i]!));
        if (Math.abs(total - 100) > HUNDRED_TOLERANCE) {
          return `"${c}" totals ${Math.round(total * 10) / 10}%, not 100 — a 100% stacked column has no room for a remainder`;
        }
      }
      return null;
    case "line":
      // Two points is a pair of readings joined by a line, which teaches the
      // language of a bar chart while looking like a trend.
      if (spec.categories.length < 3) return "a line graph needs at least three time points";
      if (spec.series.length > 4) return "more than four lines cannot be told apart";
      return null;
    case "area":
      if (spec.categories.length < 3) return "a stacked area needs at least three time points";
      if (spec.series.length > 5) return "five bands is the most a stacked area can hold";
      return null;
    case "combo":
      if (!spec.secondaryUnit?.trim()) return "a combo chart needs secondaryUnit — the line has an axis of its own";
      if (spec.series.length > 3) return "a combo chart is columns plus one or two lines";
      return null;
    case "pie":
    case "donut": {
      if (spec.series.length !== 1) return `a ${spec.kind} has exactly one series`;
      const total = sum(spec.series[0]!.values);
      if (Math.abs(total - 100) > HUNDRED_TOLERANCE) return `the slices total ${Math.round(total * 10) / 10}, not 100`;
      if (spec.categories.length > 6) return "past six slices the small ones cannot be labelled";
      return null;
    }
    case "pyramid":
      if (spec.series.length !== 2) return "a pyramid is exactly two series, one each side";
      if (spec.categories.length < 4) return "a pyramid wants at least four bands to have a shape";
      if (spec.categories.length > 10) return `${spec.categories.length} bands will not fit the frame`;
      return null;
    default:
      return null;
  }
}

/** Every chart a visual draws — one for a chart, two or more for a mixed pair. */
export function chartsOf(visual: Visual): ChartSpec[] {
  if (visual.kind === "chart") return [visual.chart];
  if (visual.kind === "mixed") return visual.charts;
  return [];
}

/** How many charts use each form, most-used first. Powers `writing:forms`. */
export function formInventory(
  specs: readonly ChartSpec[],
): { form: ChartForm; count: number; share: number }[] {
  const counts = new Map<ChartForm, number>(CHART_FORMS.map((f) => [f, 0]));
  for (const spec of specs) counts.set(spec.kind, (counts.get(spec.kind) ?? 0) + 1);
  return [...counts.entries()]
    .map(([form, count]) => ({ form, count, share: specs.length ? count / specs.length : 0 }))
    .sort((a, b) => b.count - a.count || CHART_FORMS.indexOf(a.form) - CHART_FORMS.indexOf(b.form));
}

/** The forms a new chart should reach for: the least used, rarest first. */
export function underusedForms(specs: readonly ChartSpec[]): ChartForm[] {
  return formInventory(specs)
    .slice()
    .reverse()
    .map((r) => r.form);
}
