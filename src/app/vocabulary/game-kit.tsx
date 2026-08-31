"use client";

import { useCallback } from "react";
import Link from "next/link";
import { RotateCcw, Sparkles } from "lucide-react";

import { useVocabProgress } from "@/hooks/useVocabProgress";
import { wordKey } from "@/lib/vocab/srs";
import {
  BTN_AMBER,
  BTN_QUIET,
  Overlay,
  OverlayActions,
  OverlayHead,
  ProLine,
  StatRow,
} from "./session-chrome";

/**
 * The two things every game needs from the SRS, and the round-over overlay
 * they all end on.
 */

/**
 * Progress, plus the one write a game is allowed to make.
 *
 * A game never advances a schedule: recognising a word in a matching grid is
 * not the same evidence as recalling it cold two weeks later, and letting a
 * game push intervals out would mean anyone could drill their whole deck into
 * next month in an afternoon (see `applyPracticeRating`). A *miss* is evidence
 * though — the word comes back into the queue.
 *
 * The guard matters: a word the learner has never met is left alone entirely.
 * Games deal from the whole accessible corpus, so failing a word you were
 * never taught must not enter it into the schedule, inflate the "learned"
 * count on the hub, or spend a day's allowance you never used.
 */
export function useGameProgress() {
  const { entries, loading, rateWord, flushProgress } = useVocabProgress();

  const penalise = useCallback(
    (word: string) => {
      const e = entries[wordKey(word)];
      if (!e || e.box <= 0) return;
      rateWord(word, "again", { reschedule: false });
    },
    [entries, rateWord],
  );

  return { entries, loading, penalise, flushProgress };
}

export function GameResults({
  title,
  blurb,
  stats,
  replayLabel,
  onReplay,
  isPro,
}: {
  title: string;
  blurb: string;
  stats: ReadonlyArray<{ value: string; label: string }>;
  replayLabel: string;
  onReplay: () => void;
  isPro: boolean;
}) {
  return (
    <Overlay titleId="vocab-game-title">
      <OverlayHead
        titleId="vocab-game-title"
        tone="amber"
        icon={<Sparkles className="h-8 w-8" strokeWidth={2.25} />}
        eyebrow="Round over"
        title={title}
        blurb={blurb}
      />
      <StatRow stats={stats} />
      <OverlayActions>
        <button type="button" onClick={onReplay} className={BTN_AMBER}>
          <RotateCcw className="h-4 w-4" />
          {replayLabel}
        </button>
        <Link href="/vocabulary" className={BTN_QUIET}>
          Back to vocabulary
        </Link>
        <ProLine isPro={isPro} />
      </OverlayActions>
    </Overlay>
  );
}

/** Round accuracy as a whole percent; an untouched round reads 100%. */
export function accuracyOf(correct: number, asked: number): number {
  return asked ? Math.round((correct / asked) * 100) : 100;
}
