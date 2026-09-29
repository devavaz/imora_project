"use client";

import { useEffect, useState, type ReactNode } from "react";
import { ArrowsClockwise } from "@phosphor-icons/react";

import { WordBack, WordFront, type CardWord } from "@/components/vocab/word-card";

const ACCENT = "#237302";

/**
 * A deck dealt as a queue that only empties when every card has been claimed:
 * "Again" sends a card to the back, "Got it" retires it.
 *
 * Shared by the unit road's Word Bank and the daily Challenge's Words step, so
 * both deal the vocabulary review's card the same way. The hook owns the queue;
 * `FlashcardView` draws the card and the two ratings. `missed` counts cards
 * sent back at least once — the first-time count is `total - missed.size`.
 */
export function useFlashcardQueue(total: number, onFinish: (missed: ReadonlySet<number>) => void) {
  const [queue, setQueue] = useState<number[]>(() => Array.from({ length: total }, (_, i) => i));
  const [flipped, setFlipped] = useState(false);
  const [missed, setMissed] = useState<ReadonlySet<number>>(() => new Set());
  const [finished, setFinished] = useState(false);
  const current = queue[0];

  const rate = (knew: boolean) => {
    if (current === undefined) return;
    const nextMissed = knew ? missed : new Set(missed).add(current);
    if (!knew) setMissed(nextMissed);
    setFlipped(false);
    const rest = queue.slice(1);
    const next = knew ? rest : [...rest, current];
    // The flip back takes 500ms; swapping the word mid-turn shows the next answer.
    window.setTimeout(() => {
      setQueue(next);
      if (next.length === 0) {
        setFinished(true);
        onFinish(nextMissed);
      }
    }, 180);
  };

  // Space flips, 1/2 rate — the deck review's keys.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (finished || (e.target as HTMLElement)?.tagName === "TEXTAREA") return;
      if (e.code === "Space") {
        e.preventDefault();
        setFlipped((f) => !f);
      } else if (flipped && e.key === "1") rate(false);
      else if (flipped && e.key === "2") rate(true);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  return { current, flipped, setFlipped, missed, finished, rate, done: total - queue.length };
}

export function FlashcardView({
  card,
  again,
  flipped,
  onFlip,
  onRate,
  saved,
  onToggleSave,
  onSpeak,
  children,
}: {
  card: CardWord;
  /** This card has been sent back once already. */
  again: boolean;
  flipped: boolean;
  onFlip: () => void;
  onRate: (knew: boolean) => void;
  saved: boolean;
  onToggleSave: () => void;
  onSpeak: (word: string) => void;
  /** Extra lines on the back, under the meaning. */
  children?: ReactNode;
}) {
  return (
    <div className="flex flex-1 flex-col items-center justify-center px-4 py-6">
      <div className="w-full max-w-2xl">
        {again && (
          <p className="mb-3 flex items-center justify-center gap-1.5 text-[11px] font-bold uppercase tracking-widest text-amber-700">
            <ArrowsClockwise size={12} weight="bold" /> Again
          </p>
        )}
        <div
          role="button"
          tabIndex={0}
          onClick={onFlip}
          onKeyDown={(e) => {
            if (e.key === "Enter") onFlip();
          }}
          className="group/card w-full cursor-pointer outline-none [perspective:1600px]"
          aria-label={flipped ? "Show word" : "Reveal meaning"}
        >
          <div
            className="relative min-h-[460px] w-full transition-transform max-md:min-h-[380px] duration-500 ease-out [transform-style:preserve-3d]"
            style={{ transform: flipped ? "rotateY(180deg)" : "rotateY(0deg)" }}
          >
            <div className="absolute inset-0 flex flex-col rounded-2xl bg-white p-6 ring-1 ring-border transition-shadow [backface-visibility:hidden] [-webkit-backface-visibility:hidden] group-hover/card:shadow-md sm:p-8">
              <WordFront word={card} onSpeak={onSpeak} />
            </div>
            <div className="absolute inset-0 flex flex-col overflow-y-auto rounded-2xl bg-white p-6 ring-1 ring-border [backface-visibility:hidden] [-webkit-backface-visibility:hidden] [transform:rotateY(180deg)] sm:p-8">
              <WordBack word={card} accent={ACCENT} saved={saved} onToggleSave={onToggleSave} onSpeak={onSpeak}>
                {children}
              </WordBack>
            </div>
          </div>
        </div>

        <div className="mt-5">
          {!flipped ? (
            <button
              type="button"
              onClick={onFlip}
              className="btn-solid inline-flex w-full items-center justify-center gap-2 px-5 text-sm font-bold"
            >
              Show meaning
              <span className="text-[11px] font-normal text-white/60">Space</span>
            </button>
          ) : (
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => onRate(false)}
                className="rounded-lg border border-coral/30 bg-white py-2.5 text-sm font-semibold text-coral transition-all hover:bg-coral/5 active:scale-[0.97]"
              >
                Again
              </button>
              <button
                type="button"
                onClick={() => onRate(true)}
                className="rounded-lg border border-primary/30 bg-white py-2.5 text-sm font-semibold text-primary transition-all hover:bg-primary/5 active:scale-[0.97]"
              >
                Got it
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
