"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  Check,
  List,
  RotateCcw,
  Sparkles,
  Volume2,
  X,
} from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { ProPaywall } from "@/components/ProPaywall";
import { usePro } from "@/hooks/usePro";
import { useSavedWords } from "@/hooks/useSavedWords";
import { speakWord, useVocabProgress } from "@/hooks/useVocabProgress";
import { FREE_VOCAB_CARDS, canAccess } from "@/lib/pro/access";
import { cn } from "@/lib/utils";
import { MY_WORDS_DECK_ID } from "@/lib/vocab/saved";
import {
  intervalLabelForBox,
  isDue,
  type VocabRating,
} from "@/lib/vocab/srs";
import {
  DECKS,
  DUE_REVIEW_ID,
  FREE_VOCAB_DECK_ID,
  TINTS,
  getDeck,
  getDeckWords,
  type Deck,
  type Word,
} from "../../data";

type Rating = VocabRating;
/** A card in a review session. `deckId` is per-card so the cross-deck "Due
 *  today" queue can mix words from many decks and still rate against the right
 *  progress key. */
type SessionCard = { w: Word; deckId: string; box: number; lapses: number };

/** Synthetic deck used to theme the cross-deck "Due today" review. */
const DUE_REVIEW_DECK: Deck = {
  id: DUE_REVIEW_ID,
  title: "Due today",
  blurb: "Every word spaced repetition scheduled for now, across all decks.",
  icon: Sparkles,
  tint: TINTS.green,
  total: 0,
  mastered: 0,
  learning: 0,
};

const RATINGS: Array<{
  id: Rating;
  label: string;
  key: string;
  sub: (box: number) => string;
  cls: string;
}> = [
  {
    id: "again",
    label: "Again",
    key: "1",
    sub: () => "<1 min",
    cls: "border-coral/30 text-coral hover:bg-coral/10",
  },
  {
    id: "hard",
    label: "Hard",
    key: "2",
    sub: (b) => intervalLabelForBox(Math.max(1, b)),
    cls: "border-amber-400/40 text-amber-600 hover:bg-amber-400/10",
  },
  {
    id: "good",
    label: "Good",
    key: "3",
    sub: (b) => intervalLabelForBox(Math.min(5, Math.max(1, b) + 1)),
    cls: "border-emerald-500/40 text-emerald-600 hover:bg-emerald-500/10",
  },
  {
    id: "easy",
    label: "Easy",
    key: "4",
    sub: (b) => intervalLabelForBox(Math.min(5, Math.max(1, b) + 2)),
    cls: "border-blue/40 text-blue hover:bg-blue/10",
  },
];

export function ReviewClient({ deckId }: { deckId: string }) {
  const isDueMode = deckId === DUE_REVIEW_ID;
  const deck = isDueMode ? DUE_REVIEW_DECK : getDeck(deckId)!;
  const { isPro, loading: proLoading } = usePro();
  const { entries, loading: progressLoading, rateWord, flushProgress, getEntry } =
    useVocabProgress();
  const { asFlashcards, loading: savedLoading } = useSavedWords();

  const isMine = deckId === MY_WORDS_DECK_ID;
  const isFreeDeck = deckId === FREE_VOCAB_DECK_ID;
  // My words + free sample deck are open; single locked decks and the
  // cross-deck "Due today" queue need Pro.
  const deckAllowed = isDueMode ? isPro : canAccess(isPro, isFreeDeck || isMine);

  const baseWords = useMemo(() => {
    if (isMine) return asFlashcards as Word[];
    if (isDueMode) return [];
    return getDeckWords(deckId);
  }, [deckId, isMine, isDueMode, asFlashcards]);

  // Candidate cards tagged with their source deck. For "Due today" this spans
  // every deck (Pro-gated); otherwise it's just the current deck.
  const sourceCards = useMemo<Array<{ deckId: string; w: Word }>>(() => {
    if (isMine) return (asFlashcards as Word[]).map((w) => ({ deckId, w }));
    if (isDueMode) {
      const out: Array<{ deckId: string; w: Word }> = [];
      for (const d of DECKS) {
        const words =
          d.id === MY_WORDS_DECK_ID ? (asFlashcards as Word[]) : getDeckWords(d.id);
        for (const w of words) out.push({ deckId: d.id, w });
      }
      return out;
    }
    return baseWords.map((w) => ({ deckId, w }));
  }, [deckId, isMine, isDueMode, asFlashcards, baseWords]);

  const initial = useMemo<SessionCard[]>(() => {
    const now = Date.now();
    let cards = sourceCards.map(({ deckId: dId, w }) => {
      const e = getEntry(dId, w.word);
      return {
        w,
        deckId: dId,
        box: e?.box ?? 0,
        lapses: e?.lapses ?? 0,
        due: isDue(e, now),
      };
    });
    // "Due today" only surfaces cards that are actually due right now.
    if (isDueMode) cards = cards.filter((c) => c.due);
    // Free limit only on the Essential sample deck — not on My words.
    else if (!isPro && isFreeDeck) cards = cards.slice(0, FREE_VOCAB_CARDS);

    cards.sort((a, b) => Number(b.due) - Number(a.due));
    return cards.map(({ w, deckId: dId, box, lapses }) => ({ w, deckId: dId, box, lapses }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sourceCards, isDueMode, isPro, isFreeDeck, progressLoading, entries]);

  const total = initial.length;
  const freeSampleSession = !isPro && isFreeDeck;
  const emptyMine = isMine && baseWords.length === 0;

  const [queue, setQueue] = useState<SessionCard[]>(initial);
  const [flipped, setFlipped] = useState(false);
  const [graduated, setGraduated] = useState(0);
  const [reviews, setReviews] = useState(0);
  const [lapses, setLapses] = useState(0);
  const [showFreeUpsell, setShowFreeUpsell] = useState(false);
  const [sessionReady, setSessionReady] = useState(false);

  // Seed queue once progress has loaded so boxes are real.
  useEffect(() => {
    if (proLoading || progressLoading) return;
    setQueue(initial);
    setFlipped(false);
    setGraduated(0);
    setReviews(0);
    setLapses(0);
    setShowFreeUpsell(false);
    setSessionReady(true);
  }, [initial, proLoading, progressLoading]);

  const current = queue[0];
  const done = sessionReady && queue.length === 0 && !showFreeUpsell;
  // Nothing scheduled → show an "all caught up" screen instead of a 0-card
  // completion modal with confetti.
  const emptyDue = isDueMode && sessionReady && total === 0;
  // The word's source deck themes the card (title + accent) in the mixed queue.
  const currentDeck = current ? getDeck(current.deckId) ?? deck : deck;

  const restart = useCallback(() => {
    setQueue(initial);
    setFlipped(false);
    setGraduated(0);
    setReviews(0);
    setLapses(0);
    setShowFreeUpsell(false);
  }, [initial]);

  const flip = useCallback(() => setFlipped(true), []);
  const toggleFlip = useCallback(() => setFlipped((f) => !f), []);

  const rate = useCallback(
    (rating: Rating) => {
      if (!current) return;
      setFlipped(false);
      setReviews((r) => r + 1);

      // Local-first + batched server flush (not 1 Firebase write per click).
      // Rate against the card's own deck so the cross-deck queue writes the
      // right progress key. Reuse the returned SRS entry for the in-session
      // requeue so the box/lapse math lives only in applyRating.
      const nextEntry = rateWord(current.deckId, current.w.word, rating);

      if (freeSampleSession) {
        if (rating === "good" || rating === "easy") setGraduated((g) => g + 1);
        else if (rating === "again") setLapses((l) => l + 1);
        setQueue([]);
        setShowFreeUpsell(true);
        void flushProgress();
        return;
      }

      setQueue((q) => {
        if (q.length === 0) return q;
        const [card, ...rest] = q;
        if (rating === "good" || rating === "easy") {
          setGraduated((g) => g + 1);
          // Session emptied after this rating → flush soon
          if (rest.length === 0) void flushProgress();
          return rest;
        }
        if (rating === "again") setLapses((l) => l + 1);
        const updated: SessionCard = {
          ...card,
          box: nextEntry.box,
          lapses: nextEntry.lapses,
        };
        const offset = Math.min(rating === "again" ? 2 : 4, rest.length);
        return [...rest.slice(0, offset), updated, ...rest.slice(offset)];
      });
    },
    [current, freeSampleSession, rateWord, flushProgress],
  );

  // Flush when session completes (completion modal)
  useEffect(() => {
    if (done) void flushProgress();
  }, [done, flushProgress]);

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (done || !sessionReady) return;
      if (!flipped && (e.code === "Space" || e.key === "Enter")) {
        e.preventDefault();
        flip();
        return;
      }
      if (flipped) {
        const r = RATINGS.find((x) => x.key === e.key);
        if (r) {
          e.preventDefault();
          rate(r.id);
        }
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [flipped, done, flip, rate, sessionReady]);

  useEffect(() => {
    if (!done || total === 0) return;
    if (typeof window === "undefined") return;
    import("canvas-confetti")
      .then(({ default: confetti }) =>
        confetti({
          particleCount: 110,
          spread: 70,
          origin: { x: 0.5, y: 0.7 },
          colors: ["#2ECC71", "#FBBF24", "#F97316", "#3B82F6", "#A855F7"],
          startVelocity: 32,
          zIndex: 9999,
        }),
      )
      .catch(() => {});
  }, [done, total]);

  const progress = total ? Math.round((graduated / total) * 100) : 0;

  if (proLoading || progressLoading || savedLoading || !sessionReady) {
    return (
      <div className="min-h-screen w-full bg-background flex items-center justify-center min-[901px]:-ml-[180px] min-[901px]:w-screen">
        <div className="h-8 w-8 rounded-full border-2 border-primary/30 border-t-primary animate-spin" />
      </div>
    );
  }

  if (emptyMine) {
    return (
      <div className="min-h-screen w-full bg-background text-foreground flex flex-col items-center justify-center px-6 min-[901px]:-ml-[180px] min-[901px]:w-screen">
        <div className="max-w-sm text-center space-y-4">
          <h1 className="text-xl font-black tracking-tight">My words is empty</h1>
          <p className="text-sm text-muted-foreground">
            Open any deck and tap the bookmark on a word to save it here for personal review.
          </p>
          <Link
            href="/vocabulary"
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-primary px-5 py-3 text-sm font-bold text-white hover:bg-primary-hover"
          >
            Browse decks
            <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
      </div>
    );
  }

  if (emptyDue && deckAllowed) {
    return (
      <div className="min-h-screen w-full bg-background text-foreground flex flex-col items-center justify-center px-6 min-[901px]:-ml-[180px] min-[901px]:w-screen">
        <div className="max-w-sm text-center space-y-4">
          <div className="mx-auto h-16 w-16 rounded-2xl bg-primary/10 text-primary flex items-center justify-center">
            <Check className="h-8 w-8" strokeWidth={2.5} />
          </div>
          <h1 className="text-xl font-black tracking-tight">All caught up</h1>
          <p className="text-sm text-muted-foreground">
            Nothing is due for review right now. Learn new words from any deck, or check back later.
          </p>
          <Link
            href="/vocabulary"
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-primary px-5 py-3 text-sm font-bold text-white hover:bg-primary-hover"
          >
            Browse decks
            <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
      </div>
    );
  }

  if (!deckAllowed) {
    return (
      <div className="min-h-screen w-full bg-background text-foreground flex flex-col min-[901px]:-ml-[180px] min-[901px]:w-screen">
        <div className="flex items-center gap-3 px-4 sm:px-6 h-14 border-b border-border/50">
          <Link
            href="/vocabulary"
            className="inline-flex items-center justify-center h-8 w-8 rounded-lg text-muted-foreground hover:text-foreground hover:bg-secondary/50 transition-colors"
            aria-label="Close review"
          >
            <X className="h-4.5 w-4.5" />
          </Link>
        </div>
        <ProPaywall
          variant="page"
          title="Unlock full vocabulary"
          description="Free includes one sample flashcard. Pro unlocks every deck and spaced-repetition review that remembers what you know."
          freeHint="Free: 1 vocab card · Pro: all decks + progress"
        />
      </div>
    );
  }

  if (showFreeUpsell) {
    return (
      <div className="min-h-screen w-full bg-background text-foreground flex flex-col min-[901px]:-ml-[180px] min-[901px]:w-screen">
        <div className="flex items-center gap-3 px-4 sm:px-6 h-14 border-b border-border/50">
          <Link
            href="/vocabulary"
            className="inline-flex items-center justify-center h-8 w-8 rounded-lg text-muted-foreground hover:text-foreground hover:bg-secondary/50 transition-colors"
            aria-label="Close review"
          >
            <X className="h-4.5 w-4.5" />
          </Link>
        </div>
        <ProPaywall
          variant="page"
          title="Nice work — that's your free card"
          description="Upgrade to Pro for every deck, saved progress, and due-today reviews that stick."
          freeHint="Free: 1 vocab card · Pro: unlimited cards & decks"
        />
      </div>
    );
  }

  return (
    <div className="min-h-screen w-full bg-background text-foreground flex flex-col min-[901px]:-ml-[180px] min-[901px]:w-screen">
      <div className="flex items-center gap-3 px-4 sm:px-6 h-14 border-b border-border/50 shrink-0">
        <Link
          href="/vocabulary"
          className="inline-flex items-center justify-center h-8 w-8 rounded-lg text-muted-foreground hover:text-foreground hover:bg-secondary/50 transition-colors"
          aria-label="Close review"
        >
          <X className="h-4.5 w-4.5" />
        </Link>

        <div className="flex-1 max-w-md mx-auto">
          <div className="h-1.5 rounded-full bg-secondary/60 overflow-hidden">
            <div
              className="h-full rounded-full bg-primary transition-all duration-500"
              style={{ width: `${progress}%` }}
            />
          </div>
        </div>

        <div className="flex items-center gap-2">
          <span className="text-xs font-mono text-muted-foreground/70 tabular-nums">
            {graduated}/{total}
          </span>
          <Link
            href={isDueMode ? "/vocabulary" : `/vocabulary/${deckId}`}
            className="hidden sm:inline-flex items-center justify-center h-8 w-8 rounded-lg text-muted-foreground hover:text-foreground hover:bg-secondary/50 transition-colors"
            aria-label="Browse all words"
          >
            <List className="h-4 w-4" />
          </Link>
        </div>
      </div>

      <div className="flex-1 flex flex-col items-center justify-center px-4 py-6">
        {current && (
          <div className="w-full max-w-lg">
            <div className="flex items-center justify-center gap-2 mb-4">
              <span
                className="text-[11px] font-semibold uppercase tracking-wider"
                style={{ color: currentDeck.tint.accent }}
              >
                {currentDeck.title}
              </span>
            </div>

            <div
              role="button"
              tabIndex={0}
              onClick={toggleFlip}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.code === "Space") {
                  e.preventDefault();
                  toggleFlip();
                }
              }}
              className="group/card w-full cursor-pointer outline-none [perspective:1600px]"
              aria-label={flipped ? "Show word" : "Reveal answer"}
            >
              <div
                className="relative w-full min-h-[340px] transition-transform duration-500 ease-out [transform-style:preserve-3d]"
                style={{ transform: flipped ? "rotateY(180deg)" : "rotateY(0deg)" }}
              >
                <div className="absolute inset-0 rounded-2xl bg-white ring-1 ring-border shadow-sm p-6 sm:p-8 flex flex-col [backface-visibility:hidden] [-webkit-backface-visibility:hidden] transition-shadow group-hover/card:shadow-md">
                  <FrontFace word={current.w} />
                </div>
                <div className="absolute inset-0 rounded-2xl bg-white ring-1 ring-border shadow-sm p-6 sm:p-8 flex flex-col overflow-y-auto [backface-visibility:hidden] [-webkit-backface-visibility:hidden] [transform:rotateY(180deg)]">
                  <BackFace word={current.w} accent={currentDeck.tint.accent} />
                </div>
              </div>
            </div>

            <div className="mt-5">
              {!flipped ? (
                <button
                  type="button"
                  onClick={flip}
                  className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-primary px-5 py-3.5 text-sm font-semibold text-white shadow-sm transition-all hover:bg-primary-hover active:scale-[0.99] cursor-pointer"
                >
                  Show answer
                  <span className="text-[11px] font-normal text-white/60">Space</span>
                </button>
              ) : (
                <div className="grid grid-cols-4 gap-2">
                  {RATINGS.map((r) => (
                    <button
                      key={r.id}
                      type="button"
                      onClick={() => rate(r.id)}
                      className={cn(
                        "flex flex-col items-center justify-center gap-0.5 rounded-xl border bg-white py-2.5 transition-all active:scale-[0.97] cursor-pointer",
                        r.cls,
                      )}
                    >
                      <span className="text-sm font-semibold">{r.label}</span>
                      <span className="text-[10px] font-mono opacity-70">
                        {r.sub(current.box)}
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </div>

            <p className="text-center text-[11px] text-muted-foreground/55 mt-4">
              {flipped
                ? "How well did you recall it? Be honest — it schedules your next review."
                : "Recall the meaning, then reveal."}
            </p>
          </div>
        )}
      </div>

      {done && (
        <CompletionModal
          deckTitle={deck.title}
          reviews={reviews}
          lapses={lapses}
          total={total}
          onRestart={restart}
        />
      )}
    </div>
  );
}

function FrontFace({ word }: { word: Word }) {
  return (
    <div className="flex-1 flex flex-col items-center justify-center text-center gap-3">
      <div className="flex items-center gap-2.5">
        <h2 className="text-3xl sm:text-4xl font-semibold tracking-tight text-foreground">
          {word.word}
        </h2>
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            speakWord(word.word);
          }}
          className="inline-flex items-center justify-center h-8 w-8 rounded-full text-muted-foreground hover:text-primary hover:bg-primary/10 transition-colors"
          aria-label="Play pronunciation"
        >
          <Volume2 className="h-4.5 w-4.5" />
        </button>
      </div>
      <div className="flex items-center gap-2 text-sm text-muted-foreground/70">
        <span className="font-mono">{word.ipa}</span>
        <span className="italic">{word.pos}</span>
      </div>
    </div>
  );
}

function BackFace({ word, accent }: { word: Word; accent: string }) {
  return (
    <div className="flex-1 flex flex-col gap-4">
      <div className="flex items-center gap-2 flex-wrap">
        <h3 className="text-lg font-semibold tracking-tight text-foreground">{word.word}</h3>
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            speakWord(word.word);
          }}
          className="inline-flex items-center justify-center h-7 w-7 rounded-full text-muted-foreground hover:text-primary hover:bg-primary/10 transition-colors"
          aria-label="Play pronunciation"
        >
          <Volume2 className="h-4 w-4" />
        </button>
        <span className="text-[11px] text-muted-foreground/60 font-mono">{word.ipa}</span>
        <span className="text-[11px] italic text-muted-foreground/55">{word.pos}</span>
        <Badge variant="outline" className="border-border/70 ml-auto">
          {word.band}
        </Badge>
      </div>

      <p className="text-base text-foreground/90 leading-snug">{word.definition}</p>

      <p
        className="text-sm text-muted-foreground leading-relaxed border-l-2 pl-3"
        style={{ borderColor: accent }}
      >
        {word.example}
      </p>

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

function CompletionModal({
  deckTitle,
  reviews,
  lapses,
  total,
  onRestart,
}: {
  deckTitle: string;
  reviews: number;
  lapses: number;
  total: number;
  onRestart: () => void;
}) {
  const recalled = Math.max(0, reviews - lapses);
  const accuracy = reviews ? Math.round((recalled / reviews) * 100) : 100;

  return (
    <div role="dialog" aria-modal="true" className="fixed inset-0 z-50 flex items-center justify-center px-4">
      <div className="absolute inset-0 bg-foreground/40 backdrop-blur-sm animate-in fade-in duration-200" />
      <div className="relative max-w-sm w-full text-center rounded-2xl bg-white ring-1 ring-border shadow-xl p-6 sm:p-7 animate-in fade-in-50 zoom-in-95 duration-300">
        <div className="mx-auto h-16 w-16 rounded-2xl bg-primary/10 text-primary flex items-center justify-center mb-5">
          <Check className="h-8 w-8" strokeWidth={2.5} />
        </div>

        <div className="flex items-center justify-center gap-1.5 text-primary mb-1">
          <Sparkles className="h-3.5 w-3.5" />
          <span className="text-[10px] uppercase tracking-widest font-semibold">
            Session complete
          </span>
        </div>
        <h1 className="text-2xl font-semibold tracking-tight">{deckTitle} cleared</h1>
        <p className="text-xs text-muted-foreground mt-1">
          Progress saved. Cards are scheduled for when you&apos;re most likely to forget them.
        </p>

        <div className="grid grid-cols-3 gap-2.5 mt-6">
          <Stat value={String(reviews)} label="Reviews" />
          <Stat value={`${accuracy}%`} label="Recall" />
          <Stat value={String(total)} label="Cards" />
        </div>

        <div className="flex flex-col gap-2.5 mt-7">
          <Link
            href="/vocabulary"
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-primary px-5 py-3 text-sm font-semibold text-white shadow-sm transition-all hover:bg-primary-hover cursor-pointer"
          >
            Back to vocabulary
            <ArrowRight className="h-4 w-4" />
          </Link>
          <button
            type="button"
            onClick={onRestart}
            className="inline-flex items-center justify-center gap-2 rounded-xl border border-border bg-white px-5 py-3 text-sm font-semibold text-foreground transition-colors hover:border-primary/30 hover:text-primary cursor-pointer"
          >
            <RotateCcw className="h-4 w-4" />
            Review again
          </button>
        </div>
      </div>
    </div>
  );
}

function Stat({ value, label }: { value: string; label: string }) {
  return (
    <div className="rounded-xl bg-white ring-1 ring-border shadow-sm py-3">
      <div className="text-lg font-bold font-mono text-foreground leading-none">{value}</div>
      <div className="text-[11px] text-muted-foreground/70 mt-1">{label}</div>
    </div>
  );
}
