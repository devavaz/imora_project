"use client";

import { useMemo } from "react";
import { ArrowUUpLeft, Eraser } from "@phosphor-icons/react";

import { sentenceTerminator, shuffledBank } from "@/lib/exercises/check";
import type { BuilderExercise } from "@/lib/exercises/types";

/** The opening capital the answer line draws on whichever tile is placed first. */
function capitalise(token: string): string {
  return token ? token[0].toUpperCase() + token.slice(1) : token;
}

/**
 * Production. Assemble the sentence from tiles.
 *
 * Recognising a comma splice and being able to write the complex sentence that
 * avoids one are different skills, and only the second one moves Band 6 to
 * Band 7 — so the reader has to put the words in order themselves rather than
 * pick an order someone else wrote.
 *
 * Tiles move by tap, not by drag: drag-and-drop is a mouse gesture wearing a
 * touch costume, it needs a pointer-events polyfill on iOS Safari, and it is
 * unusable by keyboard. Tap-to-place is one `<button>` per tile, which is
 * keyboard- and screen-reader-native for free.
 *
 * The bank order comes from a seeded shuffle keyed on the exercise id, so the
 * server and the client render the same order (no hydration mismatch) and a
 * re-render never reshuffles the tiles out from under a reader's finger.
 *
 * **The sentence frame is drawn here, not carried by the tiles.** Tiles used to
 * arrive capitalised and full-stopped, which meant exactly one of them could go
 * first and exactly one could go last — 59 of 73 banks handed over both
 * endpoints that way, and an inversion exercise could be half-solved by
 * typography before the grammar was read. So the line owns the frame: whichever
 * tile is placed first is drawn with a capital, and the terminator follows
 * whichever is placed last. Neither is information about position, because both
 * follow the reader rather than waiting for them.
 *
 * It is a rendering, not an edit: `bank[i]` is still the authored tile and is
 * what gets reported to `checkBuilder`, which forgives the frame and nothing
 * else. An answer that is a phrase rather than a sentence
 * (`complex-noun-phrases`) has no terminator, so none is drawn.
 */
export default function SentenceBuilder({
  exercise,
  placed,
  settled,
  wrong,
  size = "md",
  onPlace,
  onRemove,
  onClear,
}: {
  exercise: BuilderExercise;
  /** Indices into the shuffled bank, in the order the reader placed them. */
  placed: number[];
  settled: boolean;
  /** The last check came back wrong — the line is marked until they change it. */
  wrong: boolean;
  /** `"lg"` when the exercise is the whole screen rather than a section of one. */
  size?: "md" | "lg";
  onPlace: (bankIndex: number) => void;
  onRemove: (position: number) => void;
  onClear: () => void;
}) {
  const bank = useMemo(() => shuffledBank(exercise), [exercise]);
  const terminator = useMemo(
    () => sentenceTerminator(exercise.accept[0] ?? ""),
    [exercise],
  );
  const used = new Set(placed);
  const tile = size === "lg" ? "px-3.5 py-2 text-[17px]" : "px-3 py-1.5 text-[15px]";

  return (
    <div className="space-y-4">
      {/* The answer line. It holds its height when empty so the bank below
          does not jump every time a tile is taken or given back. */}
      <div
        className={`practice-line flex min-h-[4.5rem] flex-wrap content-start items-start gap-2 rounded-xl border-2 border-dashed p-3 transition-colors ${
          wrong
            ? "practice-shake border-coral/50 bg-coral/[0.04]"
            : settled
              ? "border-primary/40 bg-primary/[0.05]"
              : placed.length
                ? "border-border bg-surface/40"
                : "border-border/70 bg-surface/20"
        }`}
        aria-label="Javob"
      >
        {placed.length === 0 && (
          <span className="select-none py-2 text-sm text-muted/70">
            Tap the words below to build the sentence
          </span>
        )}
        {placed.map((bankIndex, position) => (
          <button
            key={`${bankIndex}-${position}`}
            type="button"
            disabled={settled}
            onClick={() => onRemove(position)}
            title={settled ? undefined : "Qaytarish"}
            className={`practice-tile rounded-lg ${tile} font-semibold shadow-sm transition-all ${
              settled
                ? "cursor-default bg-primary text-white"
                : "cursor-pointer bg-foreground text-white hover:bg-foreground/85 active:scale-[0.96]"
            }`}
          >
            {position === 0 ? capitalise(bank[bankIndex]) : bank[bankIndex]}
          </button>
        ))}

        {/* The closing mark. Not a tile: it cannot be picked up, moved or
            counted, and it appears only once there is a sentence to end. */}
        {terminator && placed.length > 0 && (
          <span
            aria-hidden
            className={`select-none self-center font-semibold text-muted ${
              size === "lg" ? "text-[17px]" : "text-[15px]"
            }`}
          >
            {terminator}
          </span>
        )}
      </div>

      {/* The bank. A placed tile leaves its slot behind rather than closing the
          gap — the layout stays still, so the reader's next target does not
          move while they are reaching for it. */}
      <div className="flex flex-wrap gap-2">
        {bank.map((token, i) => {
          const taken = used.has(i);
          return (
            <button
              key={`${token}-${i}`}
              type="button"
              disabled={taken || settled}
              onClick={() => onPlace(i)}
              className={`rounded-lg border ${tile} font-semibold transition-all ${
                taken
                  ? "border-dashed border-border/70 bg-transparent text-transparent"
                  : settled
                    ? "cursor-default border-border bg-background text-muted"
                    : "cursor-pointer border-border bg-background text-foreground/85 hover:border-primary/45 hover:bg-primary/[0.06] active:scale-[0.96]"
              }`}
            >
              {token}
            </button>
          );
        })}
      </div>

      {!settled && placed.length > 0 && (
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => onRemove(placed.length - 1)}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-muted transition-colors hover:text-foreground"
          >
            <ArrowUUpLeft size={13} weight="bold" />
            Undo
          </button>
          <button
            type="button"
            onClick={onClear}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-muted transition-colors hover:text-foreground"
          >
            <Eraser size={13} weight="bold" />
            Clear
          </button>
        </div>
      )}
    </div>
  );
}
