"use client";

import { useState } from "react";
import { ArrowLeft, ArrowRight, CheckCircle, XCircle, ArrowsClockwise } from "@phosphor-icons/react";
import type { FlashcardItem } from "@/lib/english-course/types";
import ActivityShell from "./activity-shell";

export default function FlashcardsActivity({
  cards,
  onBack,
  onDone,
}: {
  cards: FlashcardItem[];
  onBack: () => void;
  onDone: () => void;
}) {
  const [index, setIndex] = useState(0);
  const [flipped, setFlipped] = useState(false);

  const card = cards[index];
  const total = cards.length;

  const advance = () => {
    setFlipped(false);
    if (index < total - 1) {
      setTimeout(() => setIndex(index + 1), 200);
    } else {
      onDone();
    }
  };

  const prev = () => {
    if (index > 0) {
      setFlipped(false);
      setIndex(index - 1);
    }
  };

  const next = () => {
    if (index < total - 1) {
      setFlipped(false);
      setIndex(index + 1);
    }
  };

  return (
    <ActivityShell title="Flashcards" current={index + 1} total={total} onBack={onBack}>
      <div className="flex flex-1 flex-col items-center justify-center px-6 py-8">
        <div
          role="button"
          tabIndex={0}
          aria-label={flipped ? card.definition : "Flip to see the answer"}
          onClick={() => !flipped && setFlipped(true)}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.code === "Space") {
              e.preventDefault();
              if (!flipped) setFlipped(true);
            }
          }}
          className="group/card w-full max-w-[28rem] cursor-pointer outline-none [perspective:1600px]"
        >
          <div
            className="relative w-full transition-transform duration-500 ease-out [transform-style:preserve-3d]"
            style={{ transform: flipped ? "rotateY(180deg)" : "rotateY(0deg)" }}
          >
            {/* Invisible sizer */}
            <div className="invisible grid px-6 py-10" aria-hidden>
              <div className="[grid-area:1/1]">
                <p className="text-center text-[28px] font-bold leading-snug">{card.word}</p>
              </div>
              <div className="[grid-area:1/1]">
                <p className="text-center text-[20px] font-bold leading-snug">{card.definition}</p>
                {card.example && <p className="mt-3 text-center text-[16px] leading-relaxed">{card.example}</p>}
              </div>
            </div>

            {/* Front */}
            <div className="absolute inset-0 flex flex-col items-center justify-center rounded-2xl bg-background px-6 py-10 ring-1 ring-border transition-shadow [backface-visibility:hidden] [-webkit-backface-visibility:hidden] group-hover/card:shadow-md">
              <p className="text-center text-[28px] font-bold leading-snug text-foreground">
                {card.word}
              </p>
            </div>

            {/* Back */}
            <div className="absolute inset-0 flex flex-col items-center justify-center overflow-y-auto rounded-2xl bg-primary/[0.05] px-6 py-10 ring-1 ring-primary/20 [backface-visibility:hidden] [-webkit-backface-visibility:hidden] [transform:rotateY(180deg)]">
              <p className="text-center text-[20px] font-bold leading-snug text-primary">
                {card.definition}
              </p>
              {card.example && (
                <p className="mt-4 border-l-2 border-primary/25 pl-3 text-left text-[15px] leading-relaxed text-foreground/70">
                  {card.example}
                </p>
              )}
            </div>
          </div>
        </div>

        {!flipped ? (
          <div className="mt-6 w-full max-w-[28rem] space-y-2.5">
            <button
              type="button"
              onClick={() => setFlipped(true)}
              className="btn-solid inline-flex w-full items-center justify-center gap-2 px-5 text-sm font-bold"
            >
              <ArrowsClockwise size={16} weight="bold" />
              Show answer
            </button>
            <p className="text-center text-[12px] text-muted">
              Answer it in your head first, then flip the card.
            </p>
          </div>
        ) : (
          <div className="mt-6 w-full max-w-[28rem] space-y-2.5">
            <div className="flex flex-wrap gap-3">
              <button
                type="button"
                onClick={advance}
                className="btn-ghost inline-flex flex-1 items-center justify-center gap-2 text-sm font-bold"
              >
                <CheckCircle size={18} weight="fill" />
                I knew it
              </button>
              <button
                type="button"
                onClick={advance}
                className="btn-ghost inline-flex flex-1 items-center justify-center gap-2 text-sm font-bold"
              >
                <XCircle size={18} weight="fill" />
                Not yet
              </button>
            </div>
            <p className="text-center text-[12px] text-muted">
              Be honest — nothing here is worth fooling yourself for.
            </p>
          </div>
        )}

        {/* Prev / Next navigation */}
        <div className="mt-6 flex items-center gap-6">
          <button
            type="button"
            disabled={index === 0}
            onClick={prev}
            className="grid h-10 w-10 place-items-center rounded-full text-muted transition-colors hover:bg-surface hover:text-foreground disabled:opacity-30"
          >
            <ArrowLeft size={18} weight="bold" />
          </button>
          <button
            type="button"
            disabled={index >= total - 1}
            onClick={next}
            className="grid h-10 w-10 place-items-center rounded-full text-muted transition-colors hover:bg-surface hover:text-foreground disabled:opacity-30"
          >
            <ArrowRight size={18} weight="bold" />
          </button>
        </div>
      </div>
    </ActivityShell>
  );
}
