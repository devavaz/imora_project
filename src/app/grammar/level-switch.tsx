"use client";

import { CaretDown } from "@phosphor-icons/react";

import { LEVELS, LEVEL_ORDER, type CurriculumLevel } from "./nodes";

/**
 * Where the reader says which roadmap is theirs.
 *
 * It sits in the rail header, above the road it changes, because that is the
 * thing it changes — a level picker parked next to the lesson would look like
 * it graded the lesson.
 *
 * A native `<select>`, not a custom popover: it is one choice from three, the
 * platform already draws it correctly on every phone, and it costs no focus
 * trap, no outside-click handler and no escape key of our own. The chevron is
 * ours; everything else is the browser's.
 *
 * **The band range rides in the option label** rather than on a line under the
 * control. "Intermediate" is a word every candidate reads as *me*; "Band 6.5–7"
 * is the number they can check against their last mock — so it belongs where
 * the choice is being made, not printed permanently above a road the reader has
 * already chosen.
 */
export default function LevelSwitch({
  level,
  onChange,
}: {
  level: CurriculumLevel;
  onChange: (level: CurriculumLevel) => void;
}) {
  return (
    <div className="relative mt-3">
      <select
        aria-label="Your level"
        value={level}
        onChange={(e) => onChange(e.target.value as CurriculumLevel)}
        className="w-full cursor-pointer appearance-none rounded-lg bg-surface py-2 pl-3 pr-9 text-xs font-bold text-foreground ring-1 ring-black/[0.06] transition-colors hover:bg-white focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
      >
        {LEVEL_ORDER.map((id) => (
          <option key={id} value={id}>
            {LEVELS[id].label} · {LEVELS[id].band}
          </option>
        ))}
      </select>
      <CaretDown
        size={12}
        weight="bold"
        aria-hidden
        className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-muted"
      />
    </div>
  );
}
