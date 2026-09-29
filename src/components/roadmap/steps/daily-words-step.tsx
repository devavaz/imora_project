"use client";

import { useEffect, useState } from "react";
import { BookmarkSimple, Check } from "@phosphor-icons/react";

import { speakWord } from "@/hooks/useVocabProgress";
import { useSavedWords } from "@/hooks/useSavedWords";
import type { VocabWord } from "@/lib/vocab/wire";
import { FlashcardView, useFlashcardQueue } from "../flashcard-queue";
import StepShell, { StepDone } from "../step-shell";
import type { StepResult } from "./types";

type DayWords = { day: number; deckId: string; topic: string; words: VocabWord[] };

/**
 * The daily Challenge's Words step: the day's ten cards from one topic deck
 * (`lib/roadmap/daily-words.ts`), dealt by the same queue and card as the
 * vocabulary review. Fetched on open — the day is picked on the client.
 */
export default function DailyWordsStep({
  day,
  onComplete,
  onBack,
}: {
  day: number;
  onComplete: (result: StepResult) => void;
  onBack: () => void;
}) {
  const [data, setData] = useState<DayWords | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let cancelled = false;
    fetch(`/api/roadmap/daily-words?day=${day}`)
      .then((r) => (r.ok ? (r.json() as Promise<DayWords>) : Promise.reject(new Error(String(r.status)))))
      .then((d) => !cancelled && setData(d))
      .catch(() => !cancelled && setFailed(true));
    return () => {
      cancelled = true;
    };
  }, [day]);

  if (!data) {
    return (
      <StepShell slug="flashcards" title="Words" current={0} total={0} onBack={onBack}>
        <div className="flex flex-1 items-center justify-center px-6 text-sm font-medium text-muted">
          {failed ? "Could not load today's words. Try again in a moment." : "Loading…"}
        </div>
      </StepShell>
    );
  }
  return <Deck key={data.day} data={data} onComplete={onComplete} onBack={onBack} />;
}

function Deck({
  data,
  onComplete,
  onBack,
}: {
  data: DayWords;
  onComplete: (result: StepResult) => void;
  onBack: () => void;
}) {
  const { words, deckId } = data;
  const { isSaved, saveWord, unsaveWord } = useSavedWords();
  const q = useFlashcardQueue(words.length, (missed) =>
    onComplete({ score: (words.length - missed.size) / words.length, label: `${words.length} words` }),
  );
  const shell = { slug: "flashcards" as const, title: "Words", total: words.length, onBack };

  if (q.finished) {
    const allSaved = words.every((w) => isSaved(w.word));
    return (
      <StepShell {...shell} current={words.length}>
        <StepDone
          title={q.missed.size === 0 ? "You knew every word" : "Every word, claimed"}
          stats={[
            { label: "Words", value: String(words.length) },
            { label: "Known first time", value: `${words.length - q.missed.size}/${words.length}` },
          ]}
          onContinue={onBack}
          continueLabel="Back to today"
        >
          <button
            type="button"
            disabled={allSaved}
            onClick={() => {
              for (const w of words) if (!isSaved(w.word)) void saveWord({ ...w, sourceDeckId: deckId });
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

  const word = q.current !== undefined ? words[q.current] : undefined;
  if (!word || q.current === undefined) return null;

  return (
    <StepShell {...shell} current={q.done}>
      <FlashcardView
        card={word}
        again={q.missed.has(q.current)}
        flipped={q.flipped}
        onFlip={() => q.setFlipped((f) => !f)}
        onRate={q.rate}
        saved={isSaved(word.word)}
        onToggleSave={() => (isSaved(word.word) ? void unsaveWord(word.word) : void saveWord({ ...word, sourceDeckId: deckId }))}
        onSpeak={speakWord}
      />
    </StepShell>
  );
}
