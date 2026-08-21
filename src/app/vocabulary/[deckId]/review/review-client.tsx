"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  Bookmark,
  BookmarkCheck,
  Check,
  List,
  RotateCcw,
  Sparkles,
  Volume2,
  X,
} from "lucide-react";

import { ProPaywall } from "@/components/ProPaywall";
import { usePro } from "@/hooks/usePro";
import { useSavedWords } from "@/hooks/useSavedWords";
import { speakWord, useVocabProgress } from "@/hooks/useVocabProgress";
import { canAccess } from "@/lib/pro/access";
import { cn } from "@/lib/utils";
import { MY_WORDS_DECK_ID } from "@/lib/vocab/saved";
import {
  bumpDaily,
  dailyGoal,
  readDailyLog,
  remainingToday,
} from "@/lib/vocab/daily";
import {
  buildStudyQueue,
  intervalLabelForBox,
  wordKey,
  type StudyCard,
  type VocabRating,
} from "@/lib/vocab/srs";
import {
  DECKS,
  DUE_REVIEW_ID,
  FREE_VOCAB_DECK_ID,
  TINTS,
  getDeck,
  type Deck,
  type Word,
} from "../../data";
import { getDeckWords } from "../../pools";

type Rating = VocabRating;
type SessionCard = StudyCard<Word>;

/** Synthetic deck used to theme the cross-deck "Today" session. */
const DUE_REVIEW_DECK: Deck = {
  id: DUE_REVIEW_ID,
  title: "Today's session",
  blurb: "Reviews that came round, plus a measured batch of new words.",
  icon: Sparkles,
  tint: TINTS.green,
  total: 0,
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
    cls: "border-coral/40 text-coral hover:bg-coral/10 hover:border-coral",
  },
  {
    id: "hard",
    label: "Hard",
    key: "2",
    sub: (b) => intervalLabelForBox(Math.max(1, b)),
    cls: "border-amber-400/50 text-amber-600 hover:bg-amber-50 hover:border-amber-400",
  },
  {
    id: "good",
    label: "Good",
    key: "3",
    sub: (b) => intervalLabelForBox(Math.min(5, Math.max(1, b) + 1)),
    cls: "border-emerald-500/50 text-emerald-600 hover:bg-emerald-50 hover:border-emerald-500",
  },
  {
    id: "easy",
    label: "Easy",
    key: "4",
    sub: (b) => intervalLabelForBox(Math.min(5, Math.max(1, b) + 2)),
    cls: "border-blue/50 text-blue hover:bg-blue/10 hover:border-blue",
  },
];

export function ReviewClient({ deckId }: { deckId: string }) {
  const isDueMode = deckId === DUE_REVIEW_ID;
  const deck = isDueMode ? DUE_REVIEW_DECK : getDeck(deckId)!;
  const { isPro, loading: proLoading } = usePro();
  const {
    entries,
    loading: progressLoading,
    rateWord,
    restoreWord,
    flushProgress,
  } = useVocabProgress();
  const {
    asFlashcards,
    isSaved,
    saveWord,
    unsaveWord,
    loading: savedLoading,
  } = useSavedWords();

  const isMine = deckId === MY_WORDS_DECK_ID;
  const isFreeDeck = deckId === FREE_VOCAB_DECK_ID;
  // My words + the free sample deck are open; other single decks need Pro.
  // The mixed session is open to everyone — it simply draws from whatever
  // decks the learner can actually open, so a free account still gets a real
  // daily loop out of the Essential deck and their saved words.
  const deckAllowed = isDueMode || canAccess(isPro, isFreeDeck || isMine);
  const dataLoading = proLoading || progressLoading || savedLoading;

  // Candidate cards tagged with their source deck. For "Today" this spans
  // every deck; otherwise it's just this deck.
  const candidates = useMemo<Array<{ deckId: string; w: Word }>>(() => {
    if (isMine) return (asFlashcards as Word[]).map((w) => ({ deckId, w }));
    if (isDueMode) {
      const out: Array<{ deckId: string; w: Word }> = [];
      for (const d of DECKS) {
        const free = d.id === FREE_VOCAB_DECK_ID || d.id === MY_WORDS_DECK_ID;
        if (!canAccess(isPro, free)) continue;
        const words =
          d.id === MY_WORDS_DECK_ID ? (asFlashcards as Word[]) : getDeckWords(d.id);
        for (const w of words) out.push({ deckId: d.id, w });
      }
      return out;
    }
    return getDeckWords(deckId).map((w) => ({ deckId, w }));
  }, [deckId, isMine, isDueMode, asFlashcards, isPro]);

  /* ── Session state ───────────────────────────────────────────────────────
   * Seeded exactly once, from a ref-guarded effect. The queue used to be a
   * useMemo over `entries`, and the seeding effect depended on it — so every
   * rating rebuilt the queue and reset the counters to zero. The session could
   * never finish. Session state is now owned by this component and only the
   * rating handler moves it. */
  const [queue, setQueue] = useState<SessionCard[]>([]);
  const [total, setTotal] = useState(0);
  const [newTotal, setNewTotal] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const [graduated, setGraduated] = useState(0);
  const [reviews, setReviews] = useState(0);
  const [lapses, setLapses] = useState(0);
  const [sessionReady, setSessionReady] = useState(false);
  const seeded = useRef(false);
  /** Words already counted against today's allowance this session. */
  const counted = useRef<Set<string>>(new Set());
  const [undo, setUndo] = useState<{
    card: SessionCard;
    prevEntry: ReturnType<typeof rateWord> | null;
    queue: SessionCard[];
    graduated: number;
    reviews: number;
    lapses: number;
  } | null>(null);

  const seedSession = useCallback(() => {
    const goal = dailyGoal(isPro);
    const left = remainingToday(goal, readDailyLog());
    const cards = buildStudyQueue(candidates, entries, left);
    counted.current = new Set();
    setQueue(cards);
    setTotal(cards.length);
    setNewTotal(cards.filter((c) => c.kind === "new").length);
    setFlipped(false);
    setGraduated(0);
    setReviews(0);
    setLapses(0);
    setUndo(null);
    setSessionReady(true);
    // `entries` is read at seed time on purpose — later ratings must not
    // rebuild the queue.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [candidates, isPro]);

  useEffect(() => {
    if (dataLoading || seeded.current) return;
    seeded.current = true;
    seedSession();
  }, [dataLoading, seedSession]);

  const restart = useCallback(() => seedSession(), [seedSession]);

  const current = queue[0];
  const done = sessionReady && queue.length === 0;
  const emptySession = sessionReady && total === 0;
  const currentDeck = current ? getDeck(current.deckId) ?? deck : deck;
  const currentSaved = current ? isSaved(current.w.word) : false;

  const flip = useCallback(() => setFlipped(true), []);
  const toggleFlip = useCallback(() => setFlipped((f) => !f), []);

  const rate = useCallback(
    (rating: Rating) => {
      if (!current) return;

      setUndo({
        card: current,
        prevEntry: entries[wordKey(current.w.word)] ?? null,
        queue,
        graduated,
        reviews,
        lapses,
      });
      setFlipped(false);
      setReviews((r) => r + 1);

      // Local-first + batched server flush (not one write per click).
      const nextEntry = rateWord(current.w.word, rating);

      // Today's allowance counts each word once, however many times it comes
      // back round inside the session.
      const key = wordKey(current.w.word);
      if (!counted.current.has(key)) {
        counted.current.add(key);
        bumpDaily(current.kind);
      }

      // Counters are bumped here, not inside a setQueue updater: an updater
      // must be pure, and StrictMode double-invokes it — which counted every
      // graduation twice.
      const [card, ...rest] = queue;
      if (rating === "good" || rating === "easy") {
        setGraduated((g) => g + 1);
        setQueue(rest);
        if (rest.length === 0) void flushProgress();
        return;
      }
      if (rating === "again") setLapses((l) => l + 1);
      const updated: SessionCard = {
        ...card,
        box: nextEntry.box,
        lapses: nextEntry.lapses,
      };
      // Requeue: "again" comes back almost immediately, "hard" a little later.
      const offset = Math.min(rating === "again" ? 2 : 5, rest.length);
      setQueue([...rest.slice(0, offset), updated, ...rest.slice(offset)]);
    },
    [current, entries, queue, graduated, reviews, lapses, rateWord, flushProgress],
  );

  const undoLast = useCallback(() => {
    if (!undo) return;
    restoreWord(undo.card.w.word, undo.prevEntry ?? null);
    setQueue(undo.queue);
    setGraduated(undo.graduated);
    setReviews(undo.reviews);
    setLapses(undo.lapses);
    setFlipped(false);
    setUndo(null);
  }, [undo, restoreWord]);

  useEffect(() => {
    if (!undo) return;
    const t = window.setTimeout(() => setUndo(null), 4000);
    return () => window.clearTimeout(t);
  }, [undo]);

  useEffect(() => {
    if (done) void flushProgress();
  }, [done, flushProgress]);

  const toggleSave = useCallback(() => {
    if (!current) return;
    const w = current.w;
    if (isSaved(w.word)) void unsaveWord(w.word);
    else
      void saveWord({
        word: w.word,
        ipa: w.ipa,
        pos: w.pos,
        band: w.band,
        definition: w.definition,
        example: w.example,
        collocations: w.collocations,
        sourceDeckId: current.deckId,
      });
  }, [current, isSaved, saveWord, unsaveWord]);

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (done || !sessionReady) return;
      if (e.key === "s" || e.key === "S") {
        e.preventDefault();
        toggleSave();
        return;
      }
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
  }, [flipped, done, flip, rate, sessionReady, toggleSave]);

  useEffect(() => {
    if (!done || total === 0) return;
    if (typeof window === "undefined") return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    import("canvas-confetti")
      .then(({ default: confetti }) =>
        confetti({
          particleCount: 110,
          spread: 70,
          origin: { x: 0.5, y: 0.7 },
          colors: ["#2ECC71", "#FBBF24", "#F97316", "#3B82F6", "#A855F7"],
          startVelocity: 32,
          zIndex: 9999,
          disableForReducedMotion: true,
        }),
      )
      .catch(() => {});
  }, [done, total]);

  const progress = total ? Math.round((graduated / total) * 100) : 0;

  if (dataLoading || !sessionReady) return <FullBleed center><Spinner /></FullBleed>;

  if (!deckAllowed) {
    return (
      <FullBleed>
        <SessionTopBar />
        <ProPaywall
          variant="page"
          title="Unlock full vocabulary"
          description="Free includes the Essential deck and five new words a day. Pro unlocks all 22 decks and one mixed session that schedules everything you have learned."
          freeHint="Free: Essential deck · Pro: all decks + daily mixed session"
          secondaryHref="/vocabulary"
          secondaryLabel="Browse free decks"
        />
      </FullBleed>
    );
  }

  if (isMine && candidates.length === 0) {
    return (
      <FullBleed center>
        <EmptyState
          title="You haven't saved any words yet"
          body="Open any deck and tap the bookmark on a word to keep it here for personal review."
        />
      </FullBleed>
    );
  }

  if (emptySession) {
    const goal = dailyGoal(isPro);
    const log = readDailyLog();
    const spentAllowance = log.newDone >= goal.newPerDay;
    return (
      <FullBleed center>
        <EmptyState
          icon={<Check className="h-8 w-8" strokeWidth={2.5} />}
          title={spentAllowance ? "Today's batch is done" : "All caught up"}
          body={
            spentAllowance
              ? `You have met your ${goal.newPerDay} new words for today. Reviews come back on schedule — the spacing is what makes them stick.`
              : "Nothing is scheduled right now. Check back later, or open a deck to browse."
          }
        />
      </FullBleed>
    );
  }

  return (
    <FullBleed>
      <SessionTopBar>
        <div className="flex-1 max-w-md mx-auto">
          <div className="h-1.5 rounded-full bg-secondary/60 overflow-hidden">
            <div
              className="h-full rounded-full bg-primary transition-all duration-500"
              style={{ width: `${progress}%` }}
            />
          </div>
        </div>
        <div className="flex items-center gap-2 shrink-0">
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
      </SessionTopBar>

      <div className="flex-1 flex flex-col items-center justify-center px-4 py-6">
        {current && (
          <div className="w-full max-w-lg">
            <div className="flex items-center justify-center gap-2 mb-4">
              <span
                className={cn(
                  "text-[10px] font-bold uppercase tracking-widest rounded-full px-2 py-0.5",
                  current.kind === "new"
                    ? "bg-primary/10 text-primary"
                    : "bg-amber-100 text-amber-700",
                )}
              >
                {current.kind === "new" ? "New" : "Review"}
              </span>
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
                <div className="absolute inset-0 rounded-2xl bg-white ring-1 ring-border p-6 sm:p-8 flex flex-col [backface-visibility:hidden] [-webkit-backface-visibility:hidden] transition-shadow group-hover/card:shadow-md">
                  <FrontFace word={current.w} />
                </div>
                <div className="absolute inset-0 rounded-2xl bg-white ring-1 ring-border p-6 sm:p-8 flex flex-col overflow-y-auto [backface-visibility:hidden] [-webkit-backface-visibility:hidden] [transform:rotateY(180deg)]">
                  <BackFace
                    word={current.w}
                    accent={currentDeck.tint.accent}
                    saved={currentSaved}
                    onToggleSave={toggleSave}
                  />
                </div>
              </div>
            </div>

            <div className="mt-5 space-y-2">
              {undo && (
                <button
                  type="button"
                  onClick={undoLast}
                  className="w-full rounded-lg border border-border bg-surface px-3 py-2 text-xs font-semibold text-foreground hover:bg-background transition-colors"
                >
                  <RotateCcw className="inline h-3.5 w-3.5 mr-1.5 -mt-0.5" />
                  Undo “{undo.card.w.word}”
                </button>
              )}
              {!flipped ? (
                <button
                  type="button"
                  onClick={flip}
                  className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-primary px-5 py-3.5 text-sm font-semibold text-white transition-all hover:bg-primary-hover active:scale-[0.99] cursor-pointer"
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
                        "flex flex-col items-center justify-center gap-0.5 rounded-lg border bg-white py-2.5 transition-all active:scale-[0.97] cursor-pointer",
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
                : "Recall the meaning, then reveal. Press S to save this word."}
            </p>
          </div>
        )}
      </div>

      {done && (
        <CompletionModal
          title={isDueMode ? "Session complete" : `${deck.title} cleared`}
          reviews={reviews}
          lapses={lapses}
          newTotal={newTotal}
          total={total}
          isPro={isPro}
          onRestart={restart}
        />
      )}
    </FullBleed>
  );
}

/* ─────────────────────────────── chrome ────────────────────────────────── */

/** Review escapes the app sidebar gutter, like the exam shells do. */
function FullBleed({
  children,
  center,
}: {
  children: React.ReactNode;
  center?: boolean;
}) {
  return (
    <div
      className={cn(
        "min-h-screen w-full bg-background text-foreground flex flex-col min-[901px]:-ml-[180px] min-[901px]:w-screen",
        center && "items-center justify-center px-6",
      )}
    >
      {children}
    </div>
  );
}

function SessionTopBar({ children }: { children?: React.ReactNode }) {
  return (
    <div className="flex items-center gap-3 px-4 sm:px-6 h-14 border-b border-border/50 shrink-0">
      <Link
        href="/vocabulary"
        className="inline-flex items-center justify-center h-8 w-8 rounded-lg text-muted-foreground hover:text-foreground hover:bg-secondary/50 transition-colors shrink-0"
        aria-label="Close review"
      >
        <X className="h-4.5 w-4.5" />
      </Link>
      {children}
    </div>
  );
}

function Spinner() {
  return (
    <div className="h-8 w-8 rounded-full border-2 border-primary/30 border-t-primary animate-spin" />
  );
}

function EmptyState({
  icon,
  title,
  body,
}: {
  icon?: React.ReactNode;
  title: string;
  body: string;
}) {
  return (
    <div className="max-w-sm text-center space-y-4">
      {icon && (
        <div className="mx-auto h-16 w-16 rounded-2xl bg-primary/10 text-primary flex items-center justify-center">
          {icon}
        </div>
      )}
      <h1 className="text-xl font-semibold tracking-tight">{title}</h1>
      <p className="text-sm text-muted-foreground leading-relaxed">{body}</p>
      <Link
        href="/vocabulary"
        className="inline-flex items-center justify-center gap-2 rounded-lg bg-primary px-5 py-3 text-sm font-bold text-white hover:bg-primary-hover transition-colors"
      >
        Browse decks
        <ArrowRight className="h-4 w-4" />
      </Link>
    </div>
  );
}

/* ──────────────────────────────── card ─────────────────────────────────── */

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

function BackFace({
  word,
  accent,
  saved,
  onToggleSave,
}: {
  word: Word;
  accent: string;
  saved: boolean;
  onToggleSave: () => void;
}) {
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
            <BookmarkCheck className="h-4 w-4" />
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
  title,
  reviews,
  lapses,
  newTotal,
  total,
  isPro,
  onRestart,
}: {
  title: string;
  reviews: number;
  lapses: number;
  newTotal: number;
  total: number;
  isPro: boolean;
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
        <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
        <p className="text-xs text-muted-foreground mt-1">
          Progress saved. Each card is scheduled for the day you&apos;re most
          likely to forget it.
        </p>

        <div className="grid grid-cols-3 gap-2.5 mt-6">
          <Stat value={String(newTotal)} label="New" />
          <Stat value={String(total - newTotal)} label="Reviews" />
          <Stat value={`${accuracy}%`} label="Recall" />
        </div>

        <div className="flex flex-col gap-2.5 mt-7">
          <Link
            href="/vocabulary"
            className="inline-flex items-center justify-center gap-2 rounded-lg bg-primary px-5 py-3 text-sm font-semibold text-white transition-all hover:bg-primary-hover cursor-pointer"
          >
            Back to vocabulary
            <ArrowRight className="h-4 w-4" />
          </Link>
          <button
            type="button"
            onClick={onRestart}
            className="inline-flex items-center justify-center gap-2 rounded-lg border border-border bg-white px-5 py-3 text-sm font-semibold text-foreground transition-colors hover:border-primary/30 hover:text-primary cursor-pointer"
          >
            <RotateCcw className="h-4 w-4" />
            Study again
          </button>
          {!isPro && (
            <Link
              href="/pricing"
              className="text-[11px] font-semibold text-muted-foreground hover:text-primary transition-colors"
            >
              Pro: 12 new words a day across all 22 decks →
            </Link>
          )}
        </div>
      </div>
    </div>
  );
}

function Stat({ value, label }: { value: string; label: string }) {
  return (
    <div className="rounded-lg bg-white ring-1 ring-border py-3">
      <div className="text-lg font-bold font-mono text-foreground leading-none">{value}</div>
      <div className="text-[11px] text-muted-foreground/70 mt-1">{label}</div>
    </div>
  );
}
