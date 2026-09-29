"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  ArrowRight,
  ChartBar,
  Bookmark,
  BookmarkSimple,
  CaretDown,
  MagnifyingGlass,
  SpeakerHigh,
} from "@phosphor-icons/react";

import { PageShell } from "@/components/PageShell";
import { Badge } from "@/components/ui/badge";
import { useSavedWords } from "@/hooks/useSavedWords";
import { speakWord, useVocabProgress } from "@/hooks/useVocabProgress";
import { canAccess, isFreeVocabDeck } from "@/lib/pro/access";
import { useUrlParam } from "@/hooks/useUrlParam";
import { cn } from "@/lib/utils";
import { MY_WORDS_DECK_ID } from "@/lib/vocab/saved";
import { mergeWordProgress, type VocabWordState } from "@/lib/vocab/srs";
import { FREE_VOCAB_DECK_ID, getDeck, type Word } from "../data";
import { asCard } from "../word-pool";
import { ProPaywall } from "@/components/ProPaywall";
import { usePro } from "@/hooks/usePro";
import { useVocabCorpus } from "@/hooks/useVocabCorpus";
import { deckWords } from "@/lib/vocab/wire";

function Ring({
  percent,
  color,
  size = 56,
  stroke = 5,
  children,
}: {
  percent: number;
  color: string;
  size?: number;
  stroke?: number;
  children?: React.ReactNode;
}) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const offset = c - (Math.min(100, Math.max(0, percent)) / 100) * c;
  return (
    <div className="relative shrink-0" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90">
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke="currentColor"
          strokeWidth={stroke}
          className="text-border/70"
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={color}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={offset}
          style={{ transition: "stroke-dashoffset 600ms ease" }}
        />
      </svg>
      <div className="absolute inset-0 flex items-center justify-center">{children}</div>
    </div>
  );
}

// SRS state as text colour only — no fill. See the `.tag` token in globals.css.
const STATE_STYLE: Record<VocabWordState, { label: string; cls: string }> = {
  mastered: { label: "Mastered", cls: "text-emerald-600" },
  learning: { label: "Learning", cls: "text-amber-600" },
  new: { label: "New", cls: "text-muted" },
};

type FilterId = "all" | "due" | "learning" | "mastered" | "new";
const FILTER_IDS: readonly FilterId[] = ["all", "due", "learning", "mastered", "new"];

export function DeckClient({ deckId }: { deckId: string }) {
  const deck = getDeck(deckId)!;
  const { isPro, loading: proLoading } = usePro();
  const { entries, loading: progressLoading } = useVocabProgress();
  const {
    asFlashcards,
    isSaved,
    saveWord,
    unsaveWord,
    loading: savedLoading,
  } = useSavedWords();
  const { corpus, loading: corpusLoading } = useVocabCorpus();
  const isMine = deckId === MY_WORDS_DECK_ID;
  const loading =
    progressLoading || proLoading || (isMine ? savedLoading : corpusLoading);
  const allowed = canAccess(isPro, isFreeVocabDeck(deckId));

  const words = useMemo(() => {
    const base = isMine
      ? (asFlashcards as Word[])
      : deckWords(corpus, deckId).map(asCard);
    return mergeWordProgress(base, entries);
  }, [deckId, entries, isMine, asFlashcards, corpus]);

  /* All three live in the address (`?filter=due&q=…&progress=1`) so a review
     session, or any other page, and the way back lands on the same view. */
  const [filterParam, setFilter] = useUrlParam("filter", "all");
  const filter: FilterId = FILTER_IDS.includes(filterParam as FilterId) ? (filterParam as FilterId) : "all";
  const [query, setQuery] = useUrlParam("q", "");
  const [progressParam, setProgressParam] = useUrlParam("progress", "");
  const progressOnly = progressParam === "1";

  const mastered = words.filter((w) => w.state === "mastered").length;
  const learning = words.filter((w) => w.state === "learning").length;
  const newCount = words.filter((w) => w.state === "new").length;
  const percent = words.length ? Math.round((mastered / words.length) * 100) : 0;
  // "Due" means a learned word whose review has come round. New words are
  // their own bucket — lumping them in is what made every fresh deck claim
  // sixty cards were "due".
  const strictlyDue = words.filter((w) => w.due === "Due today").length;

  const FILTERS: Array<{ id: FilterId; label: string; n: number }> = [
    { id: "all", label: "All", n: words.length },
    { id: "due", label: "Due", n: strictlyDue },
    { id: "learning", label: "Learning", n: learning },
    { id: "mastered", label: "Mastered", n: mastered },
    { id: "new", label: "New", n: newCount },
  ];

  const visible = words.filter((w) => {
    const matchesFilter =
      filter === "all" ||
      (filter === "due" && w.due === "Due today") ||
      filter === w.state;
    const matchesQuery =
      !query || w.word.toLowerCase().includes(query.trim().toLowerCase());
    return matchesFilter && matchesQuery;
  });

  if (!allowed) {
    return (
      <PageShell narrow className="space-y-5">
        <ProPaywall
          variant="page"
          title="Unlock this deck"
          description="This vocabulary deck is included with Imora Pro. Free accounts get the Essential deck and the words they save."
          freeHint="Free: Essential deck · Pro: all 22 decks"
          secondaryHref="/vocabulary"
          secondaryLabel="Back to Vocabulary"
        />
      </PageShell>
    );
  }

  return (
    <PageShell narrow className="space-y-5">
      <Link
        href="/vocabulary"
        className="inline-flex items-center gap-1.5 text-xs font-semibold text-muted-foreground hover:text-primary transition-colors"
      >
        <ArrowLeft className="h-3.5 w-3.5" />
        Vocabulary
      </Link>

      <div className="pane p-5 sm:p-6">
        <div className="flex items-start gap-4">
          <div
            className="h-12 w-12 rounded-lg flex items-center justify-center shrink-0"
            style={{ backgroundColor: deck.tint.surface, color: deck.tint.accent }}
          >
            <deck.icon className="h-5 w-5" strokeWidth={1.85} />
          </div>

          <div className="flex-1 min-w-0">
            <h1 className="text-xl font-semibold tracking-tight text-foreground">
              {deck.title}
            </h1>
            <p className="text-xs text-muted-foreground mt-1 leading-relaxed max-w-md">
              {isMine && words.length === 0
                ? "Nothing saved yet. Open any deck and tap the bookmark on a word to add it here."
                : deck.blurb}
            </p>
          </div>

          <Ring percent={loading ? 0 : percent} color={deck.tint.ring} size={56} stroke={5}>
            <span className="text-[11px] font-bold font-mono text-foreground">
              {loading ? "…" : `${percent}%`}
            </span>
          </Ring>
        </div>

        <div className="mt-5">
          <div className="flex h-2 rounded-full overflow-hidden bg-secondary/50">
            <div
              className="bg-emerald-500 transition-all"
              style={{
                width: `${words.length ? (mastered / words.length) * 100 : 0}%`,
              }}
            />
            <div
              className="bg-amber-400 transition-all"
              style={{
                width: `${words.length ? (learning / words.length) * 100 : 0}%`,
              }}
            />
          </div>
          <div className="flex items-center gap-4 mt-2 text-[11px] text-muted-foreground/80">
            <Legend color="bg-emerald-500" label={`${mastered} mastered`} />
            <Legend color="bg-amber-400" label={`${learning} learning`} />
            <Legend color="bg-secondary" label={`${newCount} new`} />
          </div>
        </div>

        <div className="mt-5 flex items-center gap-3 flex-wrap">
          {words.length > 0 ? (
            <Link
              href={`/vocabulary/${deck.id}/review`}
              className="btn-solid inline-flex items-center justify-center gap-2 px-4 text-sm font-bold"
            >
              {strictlyDue > 0
                ? `Review ${strictlyDue} due`
                : newCount > 0
                  ? "Learn new words"
                  : "Practice with flashcards"}
              <ArrowRight className="h-4 w-4" />
            </Link>
          ) : isMine ? (
            <Link
              href={`/vocabulary/${FREE_VOCAB_DECK_ID}`}
              className="btn-ghost inline-flex items-center justify-center gap-2 px-4 text-sm font-bold"
            >
              Find words to save
              <ArrowRight className="h-4 w-4" />
            </Link>
          ) : null}
        </div>
      </div>

      {words.length > 0 && (
        <>
          <div className="flex items-center justify-between gap-3 flex-wrap">
            <div className="flex flex-wrap gap-1 bg-secondary/40 p-0.5 rounded-lg border border-border/45 w-fit">
              {FILTERS.map((f) => {
                const active = filter === f.id;
                return (
                  <button
                    key={f.id}
                    onClick={() => setFilter(f.id)}
                    className={cn(
                      "text-xs font-semibold tracking-tight transition-all px-2.5 py-1.5 rounded-lg cursor-pointer outline-none flex items-center gap-1.5",
                      active
                        ? "bg-white text-primary ring-1 ring-black/[0.03]"
                        : "text-muted-foreground/60 hover:text-foreground hover:bg-secondary/20",
                    )}
                  >
                    {f.label}
                    <span className="text-[10px] font-mono text-muted-foreground/55">
                      {f.n}
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="flex items-center gap-2 ml-auto">
            <button
              type="button"
              onClick={() => setProgressParam(progressOnly ? "" : "1")}
              aria-pressed={progressOnly}
              title="Show each word's progress only"
              className={cn(
                "inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition-colors cursor-pointer",
                progressOnly
                  ? "border-primary/25 bg-primary/5 text-primary"
                  : "border-border/80 bg-white text-muted-foreground hover:text-foreground",
              )}
            >
              <ChartBar className="h-3.5 w-3.5" />
              Progress
            </button>

            <div className="relative">
              <MagnifyingGlass className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground/55" />
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search words"
                className="bg-white border border-border/80 rounded-lg pl-8 pr-3 py-1.5 text-xs text-foreground placeholder:text-muted-foreground/55 outline-none focus:ring-1 focus:ring-primary/30 focus:border-primary/25 w-40"
              />
            </div>
            </div>
          </div>

          <div className={progressOnly ? "space-y-1.5" : "space-y-2.5"}>
            {progressOnly
              ? visible.map((w) => (
                  <ProgressRow key={w.word} word={w} accent={deck.tint.accent} />
                ))
              : visible.map((w) => (
              <WordRow
                key={w.word}
                word={w}
                accent={deck.tint.accent}
                isMine={isMine}
                saved={isMine || isSaved(w.word)}
                onToggleSave={async () => {
                  if (isMine || isSaved(w.word)) {
                    await unsaveWord(w.word);
                  } else {
                    await saveWord({
                      word: w.word,
                      ipa: w.ipa,
                      pos: w.pos,
                      band: w.band,
                      definition: w.definition,
                      example: w.example,
                      collocations: w.collocations,
                      sourceDeckId: deckId,
                    });
                  }
                }}
              />
                ))}
            {visible.length === 0 && (
              <div className="py-14 text-center text-xs text-muted-foreground">
                No words match this filter.
              </div>
            )}
          </div>
        </>
      )}
    </PageShell>
  );
}

function Legend({ color, label }: { color: string; label: string }) {
  return (
    <span className="inline-flex items-center gap-1.5">
      <span className={cn("h-2 w-2 rounded-full", color)} />
      {label}
    </span>
  );
}

function ProgressRow({ word, accent }: { word: Word; accent: string }) {
  const state = STATE_STYLE[word.state];
  return (
    <div className="pane px-4 py-2.5 flex items-center gap-3">
      <span className="text-sm font-bold text-foreground flex-1 min-w-0 truncate">
        {word.word}
      </span>
      {word.state !== "new" && (
        <span className="text-[11px] text-muted-foreground/60 shrink-0">
          {word.due}
        </span>
      )}
      <span className="flex items-center gap-1 shrink-0" title={`Leitner box ${word.box}/5`}>
        {[1, 2, 3, 4, 5].map((i) => (
          <span
            key={i}
            className="h-1.5 w-1.5 rounded-full"
            style={{
              backgroundColor: i <= word.box ? accent : "var(--color-border)",
            }}
          />
        ))}
      </span>
      <span className={cn("tag uppercase tracking-wide shrink-0 w-16 text-right", state.cls)}>
        {state.label}
      </span>
    </div>
  );
}

function WordRow({
  word,
  accent,
  isMine,
  saved,
  onToggleSave,
}: {
  word: Word;
  accent: string;
  isMine: boolean;
  saved: boolean;
  onToggleSave: () => void;
}) {
  const [open, setOpen] = useState(false);
  const state = STATE_STYLE[word.state];

  return (
    <div className="pane pane-interactive overflow-hidden">
      <div className="flex items-stretch">
        <button
          type="button"
          onClick={() => setOpen((o) => !o)}
          className="flex-1 text-left px-4 py-3 flex items-center gap-3 cursor-pointer min-w-0"
        >
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-sm font-bold text-foreground">{word.word}</span>
              <span className="text-[11px] text-muted-foreground/60 font-mono">
                {word.ipa}
              </span>
              <span className="text-[11px] italic text-muted-foreground/55">
                {word.pos}
              </span>
            </div>
            <p className="text-xs text-muted-foreground/85 mt-0.5 truncate">
              {word.definition}
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <BoxDots box={word.box} accent={accent} />
            <span
              className={cn("tag uppercase tracking-wide", state.cls)}
            >
              {state.label}
            </span>
            <CaretDown
              className={cn(
                "h-4 w-4 text-muted-foreground/50 transition-transform",
                open && "rotate-180",
              )}
            />
          </div>
        </button>

        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onToggleSave();
          }}
          className={cn(
            "shrink-0 px-3 border-l border-border/50 flex items-center justify-center transition-colors",
            saved
              ? "text-primary bg-primary/5 hover:bg-primary/10"
              : "text-muted-foreground hover:text-primary hover:bg-primary/5",
          )}
          title={saved ? (isMine ? "Remove from My words" : "Saved") : "Save to My words"}
          aria-label={saved ? "Unsave word" : "Save word"}
        >
          {saved ? (
            <BookmarkSimple className="h-4 w-4" />
          ) : (
            <Bookmark className="h-4 w-4" />
          )}
        </button>
      </div>

      {open && (
        <div className="px-4 pb-4 pt-0 space-y-3 border-t border-border/40">
          <div className="flex items-center gap-2 pt-3">
            <button
              type="button"
              onClick={() => speakWord(word.word)}
              className="inline-flex items-center justify-center h-7 w-7 rounded-full text-muted-foreground hover:text-primary hover:bg-primary/10 transition-colors cursor-pointer"
              aria-label="Play pronunciation"
            >
              <SpeakerHigh className="h-4 w-4" />
            </button>
            <Badge variant="outline" className="border-border/70">
              {word.band}
            </Badge>
            <span className="text-[11px] text-muted-foreground/60 ml-auto">
              {word.due}
            </span>
          </div>

          <p
            className="text-sm text-muted-foreground leading-relaxed border-l-2 pl-3"
            style={{ borderColor: accent }}
          >
            {word.example}
          </p>

          <div className="flex items-center gap-1.5 flex-wrap">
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
      )}
    </div>
  );
}

function BoxDots({ box, accent }: { box: number; accent: string }) {
  return (
    <span className="hidden sm:flex items-center gap-1" title={`Leitner box ${box}/5`}>
      {[1, 2, 3, 4, 5].map((i) => (
        <span
          key={i}
          className="h-1.5 w-1.5 rounded-full"
          style={{ backgroundColor: i <= box ? accent : "var(--color-border)" }}
        />
      ))}
    </span>
  );
}
