"use client";

import type { ReactNode } from "react";
import { Bookmark, BookmarkSimple, SpeakerHigh } from "@phosphor-icons/react";

import { speakWord } from "@/hooks/useVocabProgress";
import { cn } from "@/lib/utils";

/**
 * The two faces of a vocabulary card — word on the front, meaning on the back.
 *
 * Lifted out of the deck review so the Roadmap's flashcard step draws the same
 * card: one card in the product, whichever door the reader came in by. The
 * flip, the ratings and the queue stay with each caller; these are only the
 * faces.
 */
export interface CardWord {
  word: string;
  ipa: string;
  pos: string;
  band: string;
  definition: string;
  example: string;
  collocations: string[];
}

/** Plays the word. The deck review uses the browser voice; the Roadmap hands in a rendered clip. */
type Speak = (word: string) => void;

function SpeakButton({ word, onSpeak, size }: { word: string; onSpeak: Speak; size: "lg" | "sm" }) {
  return (
    <button
      type="button"
      onClick={(e) => {
        e.stopPropagation();
        onSpeak(word);
      }}
      className={cn(
        "inline-flex items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-primary/10 hover:text-primary",
        size === "lg" ? "h-8 w-8" : "h-7 w-7",
      )}
      aria-label="Play pronunciation"
    >
      <SpeakerHigh className={size === "lg" ? "h-4.5 w-4.5" : "h-4 w-4"} />
    </button>
  );
}

export function WordFront({ word, onSpeak = speakWord }: { word: CardWord; onSpeak?: Speak }) {
  return (
    <div className="flex-1 flex flex-col items-center justify-center text-center gap-3">
      <div className="flex items-center gap-2.5">
        <h2 className="text-3xl sm:text-4xl font-semibold tracking-tight text-foreground">
          {word.word}
        </h2>
        <SpeakButton word={word.word} onSpeak={onSpeak} size="lg" />
      </div>
      <div className="flex items-center gap-2 text-sm text-muted-foreground/70">
        <span className="font-mono">{word.ipa}</span>
        <span className="italic">{word.pos}</span>
      </div>
    </div>
  );
}

export function WordBack({
  word,
  accent,
  saved,
  onToggleSave,
  onSpeak = speakWord,
  children,
}: {
  word: CardWord;
  accent: string;
  saved: boolean;
  onToggleSave: () => void;
  onSpeak?: Speak;
  /** Drawn under the example — the Roadmap's "instead of" line. */
  children?: ReactNode;
}) {
  return (
    <div className="flex-1 flex flex-col gap-4">
      <div className="flex items-center gap-2 flex-wrap">
        <h3 className="text-lg font-semibold tracking-tight text-foreground">{word.word}</h3>
        <SpeakButton word={word.word} onSpeak={onSpeak} size="sm" />
        <span className="text-[11px] text-muted-foreground/60 font-mono">{word.ipa}</span>
        <span className="text-[11px] italic text-muted-foreground/55">{word.pos}</span>
        <span className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground/70 rounded-full bg-secondary/60 px-2 py-0.5">
          {word.band}
        </span>
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onToggleSave();
          }}
          className={cn(
            "ml-auto inline-flex items-center justify-center h-7 w-7 rounded-full transition-colors",
            saved
              ? "text-primary bg-primary/10"
              : "text-muted-foreground hover:text-primary hover:bg-primary/10",
          )}
          aria-label={saved ? "Remove from My words" : "Save to My words"}
        >
          {saved ? (
            <BookmarkSimple className="h-4 w-4" />
          ) : (
            <Bookmark className="h-4 w-4" />
          )}
        </button>
      </div>

      <p className="text-base text-foreground/90 leading-snug">{word.definition}</p>

      <p
        className="text-sm text-muted-foreground leading-relaxed border-l-2 pl-3"
        style={{ borderColor: accent }}
      >
        {word.example}
      </p>

      {children}

      <div className="flex items-center gap-1.5 flex-wrap mt-auto pt-2">
        {word.collocations.map((c) => (
          <span
            key={c}
            className="text-[11px] font-medium text-foreground/70 bg-secondary/50 rounded-full px-2.5 py-1"
          >
            {c}
          </span>
        ))}
      </div>
    </div>
  );
}
