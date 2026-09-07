"use client";

import { matchingRights } from "@/lib/exercises/check";
import type { MatchingExercise } from "@/lib/exercises/types";

/**
 * Connect — rung 4. Two columns of cards; tap one on the left, then its partner
 * on the right.
 *
 * This is the rung where a contrast stops being one decision. A gap hands the
 * reader a sentence that is already doing half the work; here three to five
 * cues sit on screen with no context at all, and every pairing has to be found.
 * A wrong pair is wrong twice over — it also strands the card it stole.
 *
 * **Solved pairs stay where they are, numbered.** Collapsing them would leave
 * the reader with a shrinking board and no record of what they built; keeping
 * them in place turns the finished exercise into a table they can read back,
 * and the small shared number is what says *which* left went with *which*
 * right once both are green and three rows apart.
 *
 * **A wrong pairing stays marked until the next tap**, rather than flashing and
 * clearing on a timer. Same reasoning as the standing wrong pick on gap: the
 * mark costs no extra state, it survives a reader who looked away, and it says
 * what has already been ruled out. Timers make a wrong answer something you can
 * miss by blinking.
 *
 * Presentational, like every other kind — the board's state lives in
 * `PracticeDeck` beside the rest of the set's.
 */

/** Shared shell for both columns, so a left card and a right card are peers. */
const CARD =
  "flex min-h-[3.5rem] w-full items-center justify-center rounded-xl border px-4 py-3 text-center font-bold leading-snug transition-all";

export default function Matching({
  exercise,
  matched,
  held,
  missed,
  settled,
  revealed,
  size = "md",
  onLeft,
  onRight,
}: {
  exercise: MatchingExercise;
  /** Pair indices already solved, in the order the reader solved them. */
  matched: number[];
  /** The left card waiting for a partner, as a pair index. */
  held: number | null;
  /** The pairing that was just refused, as `[left, right]` pair indices. */
  missed: [number, number] | null;
  settled: boolean;
  revealed: boolean;
  size?: "md" | "lg";
  onLeft: (pair: number) => void;
  onRight: (pair: number) => void;
}) {
  const show = settled || revealed;
  const text = size === "lg" ? "text-[15px]" : "text-[13.5px]";
  const rights = matchingRights(exercise);

  /** The badge number a solved pair wears on both of its halves. */
  const numberOf = (pair: number) => matched.indexOf(pair) + 1;

  const tone = (pair: number, side: 0 | 1) => {
    if (matched.includes(pair)) return "border-primary/35 bg-primary/[0.08] text-primary";
    if (missed?.[side] === pair) return "border-coral/50 bg-coral/[0.08] text-coral";
    if (side === 0 && held === pair) {
      return "border-primary bg-primary/[0.06] text-foreground ring-2 ring-primary/20";
    }
    return "border-border bg-background text-foreground/85";
  };

  const column = (side: 0 | 1, order: number[], onTap: (pair: number) => void) => (
    <div className="flex-1 space-y-2.5">
      {order.map((pair) => {
        const done = matched.includes(pair);
        // Nothing on the right is tappable until a left card is waiting: a tap
        // with no partner has no meaning, and letting it register would give
        // the reader a selection they then have to undo.
        const idle = show || done || (side === 1 && held === null);
        return (
          <button
            key={pair}
            type="button"
            disabled={idle}
            onClick={() => onTap(pair)}
            className={`${CARD} ${text} ${tone(pair, side)} ${
              idle ? "cursor-default" : "cursor-pointer hover:border-primary/45 active:scale-[0.98]"
            } ${done ? "practice-pop" : ""}`}
          >
            {done && (
              <span className="mr-2 grid h-5 w-5 shrink-0 place-items-center rounded-full bg-primary text-[10px] font-black text-white">
                {numberOf(pair)}
              </span>
            )}
            {side === 0 ? exercise.pairs[pair].left : exercise.pairs[pair].right}
          </button>
        );
      })}
    </div>
  );

  return (
    <div className="flex gap-3 max-md:gap-2">
      {column(
        0,
        exercise.pairs.map((_, i) => i),
        onLeft,
      )}
      {column(1, rights, onRight)}
    </div>
  );
}
