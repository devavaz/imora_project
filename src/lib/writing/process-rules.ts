/**
 * What makes a process diagram well-formed, and what stops the corpus from
 * collapsing back into one shape.
 *
 * Kept apart from `process-svg.tsx` because three things need these rules and
 * only one of them can render JSX: the drawing itself, `process-layouts.test.ts`
 * in CI, and `npm run writing:layouts` at the terminal. The drills' visual
 * validator learned the same lesson — a rule that exists in two copies is a
 * rule the page and the CLI will eventually disagree about.
 *
 * Pure: no React, no fs.
 */

import type { ProcessLayout, ProcessSpec } from "./visuals";

export const PROCESS_LAYOUTS: readonly ProcessLayout[] = [
  "linear",
  "snake",
  "vertical",
  "cycle",
  "branch",
  "merge",
  "panels",
] as const;

/**
 * The most of the process corpus any one shape may take.
 *
 * Every process drill in the library once came out as the same eight-box
 * snake — six sets, six identical pictures — which is what this number exists
 * to prevent recurring. It is a *share*, not a count, so it keeps meaning the
 * same thing as the corpus grows; and it is deliberately loose enough that
 * `snake` can stay the honest default for a long process without a rule
 * forcing an author to draw a ring around something that is not a cycle.
 */
export const LAYOUT_SHARE_CAP = 0.35;

/**
 * Below this many sets the cap is meaningless — with four sets, two of a kind
 * is already 50% and there is nothing an author could do about it.
 */
export const LAYOUT_CAP_FLOOR = 8;

/** The layout a spec asks for, with the two back-compatible defaults. */
export function processLayout(spec: ProcessSpec): ProcessLayout {
  if (spec.layout) return spec.layout;
  return spec.cycle ? "cycle" : "snake";
}

/**
 * Why this diagram cannot be drawn, or null when it can.
 *
 * The caps are legibility, not taste. A `linear` row of eight boxes is 1,270
 * units wide in a frame that is 768 across, so each label lands in 90px and
 * wraps to four lines; a `vertical` column of eight is taller than any phone
 * screen and the reader scrolls a diagram they are supposed to take in at a
 * glance. `snake` is the layout that exists for a long process.
 */
export function validateProcess(spec: ProcessSpec): string | null {
  const layout = processLayout(spec);
  if (spec.steps.length < 2) return "a process needs at least two stages";
  if (spec.layout && spec.cycle && spec.layout !== "cycle") {
    return `layout "${spec.layout}" contradicts cycle: true`;
  }

  switch (layout) {
    case "linear":
      if (spec.steps.length > 5) return `linear fits 5 stages, not ${spec.steps.length} — use snake`;
      return null;
    case "vertical":
      if (spec.steps.length > 6) return `vertical fits 6 stages, not ${spec.steps.length} — use snake`;
      return null;
    case "cycle":
      // Under four boxes a ring reads as a triangle of arrows, and over eight
      // the circumference pushes the drawing past the width of the frame.
      if (spec.steps.length < 4 || spec.steps.length > 8) {
        return `a ring wants 4-8 stages, not ${spec.steps.length}`;
      }
      return null;
    case "branch":
      if (!spec.arms || spec.arms.length < 2) return "a branch needs two arms — one arm is a chain";
      if (spec.arms.length > 3) return "more than three arms stops being readable";
      for (const arm of spec.arms) {
        if (!arm.label.trim()) return "every arm needs a label saying what went that way";
        if (arm.steps.length < 1) return `arm "${arm.label}" has no stages`;
      }
      return null;
    case "merge":
      if (!spec.inputs || spec.inputs.length < 2) return "a merge needs at least two inputs";
      if (spec.inputs.length > 4) return "more than four inputs will not fit the column";
      return null;
    case "panels":
      if (!spec.second || spec.second.length < 2) return "a two-panel diagram needs a second panel";
      if (!spec.panelLabels) return "each panel needs a heading — the overview has to name both";
      return null;
    default:
      return null;
  }
}

/** How many sets use each layout, most-used first. Powers `writing:layouts`. */
export function layoutInventory(specs: readonly ProcessSpec[]): { layout: ProcessLayout; count: number; share: number }[] {
  const counts = new Map<ProcessLayout, number>(PROCESS_LAYOUTS.map((l) => [l, 0]));
  for (const spec of specs) counts.set(processLayout(spec), (counts.get(processLayout(spec)) ?? 0) + 1);
  return [...counts.entries()]
    .map(([layout, count]) => ({ layout, count, share: specs.length ? count / specs.length : 0 }))
    .sort((a, b) => b.count - a.count || PROCESS_LAYOUTS.indexOf(a.layout) - PROCESS_LAYOUTS.indexOf(b.layout));
}

/** The layouts a new set should reach for: the least used, rarest first. */
export function underusedLayouts(specs: readonly ProcessSpec[]): ProcessLayout[] {
  return layoutInventory(specs)
    .slice()
    .reverse()
    .map((r) => r.layout);
}
