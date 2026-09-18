"use client";

import { useMemo, useState } from "react";
import { ArrowRight, Check, X } from "@phosphor-icons/react";
import { AnimatePresence, MotionConfig, motion } from "motion/react";

import PracticeDeck from "@/components/lesson/practice/PracticeDeck";
import type { ReorderSet } from "@/data/drills/productive/content";
import type { ProductiveKind } from "@/data/drills/productive/kinds";
import { seedFrom, seededShuffle } from "@/lib/exercises/check";
import type { Exercise, ExerciseResult } from "@/lib/exercises/types";
import { playCorrect, playWrong } from "@/lib/sound";
import { cn } from "@/lib/utils";
import { ACTION, Band, Brief, Receipt, Stat } from "./shell";
import { TaskCard } from "./deck-drill";

/**
 * Cohesion: rebuild a shuffled body paragraph, then choose the linking words.
 *
 * Tap-to-place, never drag, for the same reason the sentence builder is:
 * drag needs a pointer polyfill on iOS and is dead to a keyboard. A sentence
 * tapped in the bank moves to the next free slot; a placed sentence tapped
 * again goes back. Check compares against the authored order and, on a miss,
 * marks each slot rather than the whole answer — the reader learns *which*
 * sentence is out of place, which is the lesson.
 *
 * The shuffle is seeded from the set id so a re-render never reorders the
 * bank under a finger.
 *
 * **Placing a sentence is a move, not a snap.** A tapped sentence drops down
 * into its slot from above (the slot sits above the bank on screen, so that
 * reads as travelling toward where it was tapped) while the bank below it
 * closes the gap on a `layout` animation instead of jumping; sending one back
 * reverses both. `AnimatePresence mode="popLayout"` is what lets the exiting
 * tile animate out while its siblings reflow on the same frame rather than
 * waiting for it to finish. `MotionConfig reducedMotion="user"` collapses all
 * of it to instant, motionless swaps under `prefers-reduced-motion`.
 */

/** Snappy but soft — a sentence should feel dropped into place, not fired at it. */
const SPRING = { type: "spring", stiffness: 480, damping: 32 } as const;

/** What a cohesion round proved, for the run that owns it. */
export interface CohesionSummary {
  /** Tries taken to get the paragraph in order — 1 is a clean rebuild. */
  orderAttempts: number;
  /** Linking words chosen right first time, out of the round's gaps. */
  linkingFirstTry: number;
  linkingTotal: number;
}

export default function ReorderDrill({
  kind,
  sets,
  autoStart,
  onSessionComplete,
}: {
  kind: ProductiveKind;
  sets: { reorder: ReorderSet; exercises: Exercise[] }[];
  /** Skip the brief and open straight on the paragraph — arriving mid-run, not fresh. */
  autoStart?: boolean;
  /**
   * Called instead of showing this drill's own receipt — the run continues
   * straight into another activity. See `DeckDrill`'s prop of the same name.
   * What this round proved travels with it, because the run's session is
   * written at the far end and this screen is gone by then.
   */
  onSessionComplete?: (summary: CohesionSummary) => void;
}) {
  const [screen, setScreen] = useState<"brief" | "order" | "gaps" | "done">(autoStart ? "order" : "brief");
  const [round, setRound] = useState(0);
  const set = sets[round % sets.length]!;

  const [placed, setPlaced] = useState<number[]>([]);
  const [attempts, setAttempts] = useState(0);
  const [settled, setSettled] = useState(false);
  const [marks, setMarks] = useState<boolean[] | null>(null);
  const [deckResults, setDeckResults] = useState<ExerciseResult[]>([]);

  const bank = useMemo(
    () => seededShuffle(set.reorder.sentences.map((_, i) => i), seedFrom(`${set.reorder.id}-${round}`)),
    [set.reorder, round],
  );

  const reset = () => {
    setPlaced([]);
    setAttempts(0);
    setSettled(false);
    setMarks(null);
    setDeckResults([]);
  };

  const check = () => {
    const m = placed.map((p, i) => p === i);
    const ok = m.every(Boolean);
    setMarks(m);
    if (ok) {
      playCorrect();
      setSettled(true);
    } else {
      playWrong();
      setAttempts((a) => a + 1);
    }
  };

  if (screen === "brief") return <Brief kind={kind} onStart={() => setScreen("order")} />;

  if (screen === "done") {
    const first = deckResults.filter((r) => r.firstTry).length;
    return (
      <Receipt
        kind={kind}
        title={attempts === 0 ? "Paragraph rebuilt first time" : `Rebuilt after ${attempts + 1} tries`}
        record={{
          score: { correct: first, outOf: deckResults.length, unit: "linking words" },
          worked: true,
          details: {
            round: "cohesion",
            paragraph: set.reorder.id,
            orderAttempts: attempts + 1,
            linkingFirstTry: first,
            linkingTotal: deckResults.length,
          },
        }}
        note="Claim, support, example, link. If the order felt obvious, that is the shape to write in."
        stats={
          <>
            <Stat label="Order attempts" value={attempts + 1} tone={attempts === 0 ? "good" : "plain"} />
            <Stat label="Linking words" value={`${first}/${deckResults.length}`} tone={first === deckResults.length ? "good" : "plain"} />
          </>
        }
        onAgain={() => {
          setRound((r) => r + 1);
          reset();
          setScreen("order");
        }}
      />
    );
  }

  if (screen === "gaps") {
    return (
      <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
        <PracticeDeck
          key={`${set.reorder.id}-${round}`}
          exercises={set.exercises}
          onDone={(r) => {
            setDeckResults(r);
            if (onSessionComplete) {
              // `r`, not `deckResults` — the state set on the line above is
              // still the previous render's value inside this closure, and a
              // run reported from it would file zero linking words every time.
              onSessionComplete({
                orderAttempts: attempts + 1,
                linkingFirstTry: r.filter((x) => x.firstTry).length,
                linkingTotal: r.length,
              });
              return;
            }
            setScreen("done");
          }}
        />
      </div>
    );
  }

  const full = placed.length === set.reorder.sentences.length;
  const wrongSlots = marks ? marks.filter((m) => !m).length : 0;

  return (
    <MotionConfig reducedMotion="user">
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="min-h-0 flex-1 overflow-y-auto px-4 py-4">
        <div className="mx-auto max-w-2xl space-y-5">
          <TaskCard eyebrow="The question this paragraph answers" text={set.reorder.task} />

          <div className="space-y-2">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-muted">Your paragraph</p>
            <ol className="space-y-2">
              {set.reorder.sentences.map((_, slot) => {
                const idx = placed[slot];
                const has = idx !== undefined;
                const mark = marks?.[slot];
                return (
                  <motion.li key={slot} layout transition={SPRING}>
                    <button
                      type="button"
                      disabled={!has || settled}
                      onClick={() => setPlaced((p) => p.filter((_, i) => i !== slot))}
                      className={cn(
                        "flex w-full items-start gap-3 rounded-xl border px-3.5 py-3 text-left text-[15px] leading-relaxed transition-colors",
                        !has && "border-dashed border-border bg-background/40 text-muted",
                        has && mark === undefined && "border-border bg-surface hover:bg-secondary/40",
                        has && mark === true && "border-primary/40 bg-primary/[0.06]",
                        has && mark === false && "border-coral/40 bg-coral/[0.06]",
                      )}
                    >
                      <span className="mt-0.5 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-secondary text-[11px] font-bold text-muted">
                        {mark === true ? <Check size={12} weight="bold" className="text-primary" /> : mark === false ? <X size={12} weight="bold" className="text-coral" /> : slot + 1}
                      </span>
                      {/* The slot's own content drops in from above rather than appearing —
                          the sentence just tapped below is what is arriving. `mode="wait"`
                          keeps the outgoing placeholder and the incoming sentence from ever
                          being on screen (and so stacked) at once. */}
                      <span className="min-w-0 flex-1">
                        <AnimatePresence mode="wait" initial={false}>
                          {has ? (
                            <motion.span
                              key={idx}
                              initial={{ opacity: 0, y: -14 }}
                              animate={{ opacity: 1, y: 0 }}
                              exit={{ opacity: 0, y: -10 }}
                              transition={SPRING}
                              className="block"
                            >
                              {set.reorder.sentences[idx]}
                            </motion.span>
                          ) : (
                            <motion.span
                              key="empty"
                              initial={{ opacity: 0 }}
                              animate={{ opacity: 1 }}
                              exit={{ opacity: 0 }}
                              className="block"
                            >
                              Tap a sentence below to place it here
                            </motion.span>
                          )}
                        </AnimatePresence>
                      </span>
                      {settled && (
                        <motion.span
                          initial={{ opacity: 0 }}
                          animate={{ opacity: 1 }}
                          className="shrink-0 text-[11px] font-semibold uppercase tracking-wider text-primary"
                        >
                          {set.reorder.roles[slot]}
                        </motion.span>
                      )}
                    </button>
                  </motion.li>
                );
              })}
            </ol>
          </div>

          {!settled && (
            <div className="space-y-2">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-muted">Sentences</p>
              {/* `popLayout` pulls a tapped sentence out of the flow the instant it
                  exits, so the ones below it slide up to close the gap on the same
                  frame instead of waiting for its fade to finish. */}
              <motion.ul layout className="space-y-2">
                <AnimatePresence mode="popLayout" initial={false}>
                  {bank
                    .filter((i) => !placed.includes(i))
                    .map((i) => (
                      <motion.li
                        key={i}
                        layout
                        initial={{ opacity: 0, y: 10 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: -14, scale: 0.97 }}
                        transition={SPRING}
                      >
                        <motion.button
                          type="button"
                          whileTap={{ scale: 0.97 }}
                          onClick={() => {
                            setMarks(null);
                            // Guarded, because a tapped tile is not gone yet:
                            // `AnimatePresence` keeps it mounted and tappable
                            // while it animates out, and `popLayout` leaves it
                            // sitting where the finger already is. A second tap
                            // inside that window placed the same sentence in two
                            // slots — which also cost some other sentence its
                            // slot, emptied the bank, and left a paragraph that
                            // could not be made right without undoing it.
                            setPlaced((p) =>
                              p.includes(i) || p.length >= set.reorder.sentences.length ? p : [...p, i],
                            );
                          }}
                          className="w-full rounded-xl border border-border bg-background px-3.5 py-3 text-left text-[15px] leading-relaxed transition-colors hover:border-primary/40 hover:bg-primary/[0.04]"
                        >
                          {set.reorder.sentences[i]}
                        </motion.button>
                      </motion.li>
                    ))}
                </AnimatePresence>
              </motion.ul>
            </div>
          )}
        </div>
      </div>

      {settled ? (
        <Band
          tone="right"
          title="That is the order"
          body={set.reorder.why}
          action={
            <button type="button" className={ACTION} onClick={() => setScreen("gaps")}>
              Linking words <ArrowRight size={16} weight="bold" />
            </button>
          }
        />
      ) : marks ? (
        <Band
          tone="wrong"
          title={`${wrongSlots} sentence${wrongSlots === 1 ? " is" : "s are"} out of place`}
          body={attempts >= 2 ? "Hint: the claim comes first, and the example needs something to be an example of." : "Tap a marked sentence to send it back, then try again."}
          action={
            <button type="button" className={ACTION} disabled={!full} onClick={check}>
              Check
            </button>
          }
        />
      ) : full ? (
        <Band
          tone="plain"
          body="Check it when the paragraph reads right."
          action={
            <button type="button" className={ACTION} onClick={check}>
              Check
            </button>
          }
        />
      ) : null}
    </div>
    </MotionConfig>
  );
}
