"use client";

import { useMemo } from "react";
import { BookmarkSimple, Check } from "@phosphor-icons/react";

import type { CardWord } from "@/components/vocab/word-card";
import { useSavedWords } from "@/hooks/useSavedWords";
import type { RoadmapAudio, RoadmapWord } from "@/lib/roadmap/types";
import { FlashcardView, useFlashcardQueue } from "../flashcard-queue";
import StepShell, { StepDone } from "../step-shell";
import { useClip } from "../use-clip";
import type { StepProps } from "./types";

/**
 * Flashcards: meet the unit's words.
 *
 * The deck review's card, dealt by the shared queue (`flashcard-queue.tsx`).
 * The first-time count is the score, because a word recalled on the second
 * pass was learned here, not known already — the number is for the reader to
 * see that difference, not a grade.
 */
export default function FlashcardsStep({
  unit,
  audio,
  onComplete,
  onBack,
}: StepProps & { audio: RoadmapAudio | null }) {
  const words = unit.words;
  const clip = useClip();
  const { isSaved, saveWord, unsaveWord } = useSavedWords();
  const q = useFlashcardQueue(words.length, (missed) =>
    onComplete({ score: (words.length - missed.size) / words.length, label: `${words.length} words` }),
  );

  const word = q.current !== undefined ? words[q.current] : undefined;
  const card = useMemo(() => (word ? asCard(word) : null), [word]);
  const speak = (w: string) => clip.play(audio?.words[w]?.word);

  if (q.finished) {
    const allSaved = words.every((w) => isSaved(w.word));
    return (
      <StepShell slug="flashcards" title="Word Bank" current={words.length} total={words.length} onBack={onBack}>
        <StepDone
          title={q.missed.size === 0 ? "You knew every word" : "Every word, claimed"}
          stats={[
            { label: "Words", value: String(words.length) },
            { label: "Known first time", value: `${words.length - q.missed.size}/${words.length}` },
          ]}
          onContinue={onBack}
        >
          <button
            type="button"
            disabled={allSaved}
            onClick={() => {
              for (const w of words) if (!isSaved(w.word)) void saveWord({ ...asCard(w), sourceDeckId: `roadmap-${unit.id}` });
            }}
            className="btn-ghost inline-flex w-full items-center justify-center gap-2 px-5 text-sm font-bold disabled:opacity-60"
          >
            {allSaved ? <Check size={16} weight="bold" /> : <BookmarkSimple size={16} weight="bold" />}
            {allSaved ? "In your vocabulary review" : `Add all ${words.length} to my review`}
          </button>
        </StepDone>
      </StepShell>
    );
  }

  if (!word || !card || q.current === undefined) return null;

  return (
    <StepShell slug="flashcards" title="Word Bank" current={q.done} total={words.length} onBack={onBack}>
      <FlashcardView
        card={card}
        again={q.missed.has(q.current)}
        flipped={q.flipped}
        onFlip={() => q.setFlipped((f) => !f)}
        onRate={q.rate}
        saved={isSaved(word.word)}
        onToggleSave={() =>
          isSaved(word.word) ? void unsaveWord(word.word) : void saveWord({ ...card, sourceDeckId: `roadmap-${unit.id}` })
        }
        onSpeak={speak}
      >
        {word.upgrade && (
          <p className="text-[13px] text-foreground/80">
            <span className="font-semibold text-primary">Band upgrade:</span> say{" "}
            <span className="font-semibold">{word.word}</span> instead of{" "}
            <span className="text-muted line-through decoration-coral/60">{word.upgrade}</span>
          </p>
        )}
      </FlashcardView>
    </StepShell>
  );
}

function asCard(w: RoadmapWord): CardWord {
  return {
    word: w.word,
    ipa: w.ipa,
    pos: w.pos,
    band: "Band 6",
    definition: w.definition,
    example: w.example,
    collocations: w.collocations,
  };
}
