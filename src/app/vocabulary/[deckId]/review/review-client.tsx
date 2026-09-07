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
  Zap,
} from "lucide-react";

import { ProPaywall } from "@/components/ProPaywall";
import { usePro } from "@/hooks/usePro";
import { useSavedWords } from "@/hooks/useSavedWords";
import { speakWord, useVocabProgress } from "@/hooks/useVocabProgress";
import { canAccess, isFreeVocabDeck } from "@/lib/pro/access";
import { cn } from "@/lib/utils";
import { MY_WORDS_DECK_ID } from "@/lib/vocab/saved";
import {
  bumpDaily,
  dailyGoal,
  readDailyLog,
  remainingToday,
} from "@/lib/vocab/daily";
import { metFrom, noteStudied, practiceSnapshot } from "@/lib/vocab/practice";
import {
  PRACTICE_SESSION_SIZE,
  buildPracticeQueue,
  buildStudyQueue,
  countPracticeable,
  intervalLabelForRating,
  wordKey,
  type StudyCard,
  type VocabRating,
} from "@/lib/vocab/srs";
import {
  BTN_AMBER,
  BTN_PRIMARY,
  BTN_QUIET,
  EmptyState,
  FullBleed,
  Overlay,
  OverlayActions,
  OverlayHead,
  ProLine,
  ProgressRail,
  SessionExit,
  SessionTopBar,
  Spinner,
  StatRow,
} from "../../session-chrome";
import {
  DUE_REVIEW_ID,
  FREE_VOCAB_DECK_ID,
  TINTS,
  getDeck,
  type Deck,
  type Word,
} from "../../data";
import { accessibleWords, asCard } from "../../word-pool";
import { useVocabCorpus } from "@/hooks/useVocabCorpus";
import { deckWords } from "@/lib/vocab/wire";

type Rating = VocabRating;
type SessionCard = StudyCard<Word>;
type SessionMode = "scheduled" | "practice";

/** Synthetic deck used to theme the cross-deck "Today" session. */
const DUE_REVIEW_DECK: Deck = {
  id: DUE_REVIEW_ID,
  title: "Today's session",
  blurb: "Reviews that came round, plus a measured batch of new words.",
  icon: Sparkles,
  tint: TINTS.green,
};

/**
 * Put the words the learner keeps meeting in the games at the front of the
 * *unseen* queue — see the note on `seedSession`.
 */
function orderByMet<T extends { word: string }>(
  candidates: ReadonlyArray<{ deckId: string; w: T }>,
  entries: Readonly<Record<string, unknown>>,
): Array<{ deckId: string; w: T }> {
  const met = metFrom(practiceSnapshot());
  const rank = (c: { w: T }) => {
    const key = wordKey(c.w.word);
    return entries[key] ? 0 : (met[key] ?? 0);
  };
  return [...candidates].sort((a, b) => rank(b) - rank(a));
}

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
    sub: (b) => intervalLabelForRating({ box: b }, "hard"),
    cls: "border-amber-400/50 text-amber-600 hover:bg-amber-50 hover:border-amber-400",
  },
  {
    id: "good",
    label: "Good",
    key: "3",
    sub: (b) => intervalLabelForRating({ box: b }, "good"),
    cls: "border-emerald-500/50 text-emerald-600 hover:bg-emerald-50 hover:border-emerald-500",
  },
  {
    id: "easy",
    label: "Easy",
    key: "4",
    sub: (b) => intervalLabelForRating({ box: b }, "easy"),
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
  const { corpus, loading: corpusLoading } = useVocabCorpus();
  const deckAllowed = isDueMode || canAccess(isPro, isFreeVocabDeck(deckId));
  const dataLoading =
    proLoading || progressLoading || savedLoading || (!isMine && corpusLoading);

  // Candidate cards tagged with their source deck. For "Today" this spans
  // every deck the account can open; otherwise it's just this deck. The
  // corpus arrived already gated, so a locked deck simply has no bodies here.
  const candidates = useMemo<Array<{ deckId: string; w: Word }>>(() => {
    if (isMine) return (asFlashcards as Word[]).map((w) => ({ deckId, w }));
    if (isDueMode) return accessibleWords(corpus, asFlashcards as Word[]);
    return deckWords(corpus, deckId).map((w) => ({ deckId, w: asCard(w) }));
  }, [deckId, isMine, isDueMode, asFlashcards, corpus]);

  /**
   * Put the words the learner keeps meeting in the games at the front of the
   * *unseen* queue.
   *
   * This is the join between the games and the schedule. Without it the two run
   * on parallel tracks: a learner can meet "ubiquitous" in Match on Monday, get
   * it right twice in Speed Round on Tuesday, and still be introduced to it on
   * Thursday as though for the first time, behind two hundred words they have
   * never laid eyes on.
   *
   * It changes only the *order* of the unseen, never their eligibility and
   * never a box — a recognition is a reason to teach a word next, not a claim
   * to have learned it. Words already in a box rank 0 and keep their relative
   * order, so `buildStudyQueue`'s review bucket (sorted by due date, not by
   * candidate order) is untouched, and a headword sitting in two decks keeps
   * the deck it was going to be attributed to: the sort is stable and both
   * copies carry the same rank.
   */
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
  /** Which door the learner came in by — today's rationed batch, or an extra
   *  round they asked for on top of it. See `startPractice`. */
  const [mode, setMode] = useState<SessionMode>("scheduled");
  /** Practice rounds served this visit; rotates the slice so round two is not
   *  round one again. */
  const practiceRound = useRef(0);
  /** Last card dealt, kept after the queue empties — see `shown`. */
  const [lastCard, setLastCard] = useState<SessionCard | null>(null);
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

  /** Put a queue on the table and reset every counter that describes it. */
  const deal = useCallback((cards: SessionCard[], next: SessionMode) => {
    counted.current = new Set();
    setMode(next);
    setQueue(cards);
    setTotal(cards.length);
    setNewTotal(cards.filter((c) => c.kind === "new").length);
    setFlipped(false);
    setGraduated(0);
    setReviews(0);
    setLapses(0);
    setUndo(null);
    setLastCard(null);
    setSessionReady(true);
  }, []);

  const seedSession = useCallback(() => {
    const goal = dailyGoal(isPro);
    const left = remainingToday(goal, readDailyLog());
    deal(buildStudyQueue(orderByMet(candidates, entries), entries, left), "scheduled");
    // `entries` is read at seed time on purpose — later ratings must not
    // rebuild the queue.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [candidates, isPro, deal]);

  /**
   * Deal an extra round on top of today's batch.
   *
   * This is not the scheduler and does not pretend to be: it draws only words
   * already met that are *not* due, so it can never take a card the scheduled
   * session was going to deal, it introduces nothing new, and it spends
   * nothing against the daily allowance. Successes leave the intervals alone
   * (`applyPracticeRating`) — the spacing has to be waited out, not drilled
   * out. Each round rotates onto the next slice of the ranking.
   */
  const startPractice = useCallback(() => {
    const cards = buildPracticeQueue(candidates, entries, {
      size: PRACTICE_SESSION_SIZE,
      offset: practiceRound.current * PRACTICE_SESSION_SIZE,
    });
    practiceRound.current += 1;
    deal(cards, "practice");
  }, [candidates, entries, deal]);

  useEffect(() => {
    if (dataLoading || seeded.current) return;
    seeded.current = true;
    seedSession();
  }, [dataLoading, seedSession]);

  const restart = useCallback(() => seedSession(), [seedSession]);

  /** How many words an extra round could deal right now. */
  const practiceable = useMemo(
    () => countPracticeable(candidates, entries),
    [candidates, entries],
  );
  const canPractice = practiceable > 0;

  const isPractice = mode === "practice";
  const current = queue[0];
  const done = sessionReady && queue.length === 0;
  const emptySession = sessionReady && total === 0;
  /**
   * The card on screen. Once the queue empties the last one stays where it
   * was, frozen and inert, so the completion modal has the session behind it
   * — every other modal in the app dims the page it interrupted, and this one
   * used to open over a blank column.
   */
  const shown = current ?? lastCard;
  const currentDeck = shown ? getDeck(shown.deckId) ?? deck : deck;
  const currentSaved = shown ? isSaved(shown.w.word) : false;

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
      setLastCard(current);

      // Local-first + batched server flush (not one write per click). In an
      // extra round only a failure is written at all — a success there is not
      // evidence the interval can be stretched.
      const nextEntry = rateWord(current.w.word, rating, {
        reschedule: !isPractice,
      });

      // Today's allowance counts each word once, however many times it comes
      // back round inside the session.
      {
        const key = wordKey(current.w.word);
        if (!counted.current.has(key)) {
          counted.current.add(key);
          // The day is recorded either way: an extra round is still work, and
          // without this the streak would count matching games and ignore the
          // very session it exists to encourage (`lib/vocab/practice`). The
          // *allowance* is the part an extra round does not spend — it
          // introduces nothing new — so `bumpDaily` stays behind the guard.
          noteStudied();
          if (!isPractice) bumpDaily(current.kind);
        }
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
    [
      current,
      entries,
      queue,
      graduated,
      reviews,
      lapses,
      isPractice,
      rateWord,
      flushProgress,
    ],
  );

  const undoLast = useCallback(() => {
    if (!undo) return;
    // A success in an extra round wrote nothing, so there is nothing to put
    // back — restoring it would only mark the entry dirty and buy a flush.
    const live = entries[wordKey(undo.card.w.word)] ?? null;
    if (live !== undo.prevEntry) {
      restoreWord(undo.card.w.word, undo.prevEntry ?? null);
    }
    setQueue(undo.queue);
    setGraduated(undo.graduated);
    setReviews(undo.reviews);
    setLapses(undo.lapses);
    setFlipped(false);
    setUndo(null);
  }, [undo, entries, restoreWord]);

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
    // Only the scheduled batch gets the confetti. Finishing the day's work is
    // a milestone; the fourth extra round of the evening is not, and the burst
    // draws over the modal for a couple of seconds either way.
    if (!done || total === 0 || isPractice) return;
    if (typeof window === "undefined") return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    import("canvas-confetti")
      .then(({ default: confetti }) =>
        confetti({
          particleCount: 110,
          spread: 70,
          origin: { x: 0.5, y: 0.7 },
          colors: ["#6DB802", "#FBBF24", "#F97316", "#3B82F6", "#A855F7"],
          startVelocity: 32,
          // Behind the completion modal (z-100), not over it: at 9999 the
          // burst crossed the primary button and left it unreadable for the
          // two seconds it takes to fall. The backdrop blurs it into the dim.
          zIndex: 90,
          disableForReducedMotion: true,
        }),
      )
      .catch(() => {});
  }, [done, total, isPractice]);

  const progress = total ? Math.round((graduated / total) * 100) : 0;

  /* Would another scheduled round actually deal anything? Once the day's
     allowance is spent it deals nothing, and "Study again" reseeded an empty
     queue — a button that could only take you to "come back tomorrow". */
  const scheduledLeft = done
    ? buildStudyQueue(
        candidates,
        entries,
        remainingToday(dailyGoal(isPro), readDailyLog()),
      ).length
    : 0;

  if (dataLoading || !sessionReady) return <FullBleed center><Spinner /></FullBleed>;

  if (!deckAllowed) {
    return (
      <SessionExit>
        <ProPaywall
          variant="page"
          title="Unlock full vocabulary"
          description="Free includes the Essential deck and five new words a day. Pro unlocks all 22 decks and one mixed session that schedules everything you have learned."
          freeHint="Free: Essential deck · Pro: all decks + daily mixed session"
          secondaryHref={`/vocabulary/${FREE_VOCAB_DECK_ID}`}
          secondaryLabel="Browse the free deck"
        />
      </SessionExit>
    );
  }

  if (isMine && candidates.length === 0) {
    return (
      <SessionExit>
        <EmptyState
          title="You haven't saved any words yet"
          body="Tap the bookmark on any word in the app to keep it here for personal review."
        />
      </SessionExit>
    );
  }

  if (emptySession) {
    const goal = dailyGoal(isPro);
    const log = readDailyLog();
    const spentAllowance = log.newDone >= goal.newPerDay;
    return (
      <SessionExit>
        <EmptyState
          icon={<Check className="h-8 w-8" strokeWidth={2.5} />}
          title={
            isPractice
              ? "Nothing left to drill"
              : spentAllowance
                ? "Today's batch is done"
                : "All caught up"
          }
          body={
            isPractice
              ? "Extra practice runs on words you have already met. Learn a few in today's batch and they turn up here."
              : spentAllowance
                ? `You have met your ${goal.newPerDay} new words for today. Reviews come back on schedule — the spacing is what makes them stick.`
                : "Nothing is scheduled right now. Reviews come back on their own schedule — that gap is what makes them stick."
          }
          /* The scheduler saying "come back tomorrow" used to be the last word
             on the screen. It still is the honest answer for the *schedule* —
             but wanting to keep working is not a bug, so there is a door. */
          action={
            canPractice && !isPractice ? (
              <PracticeButton
                count={Math.min(PRACTICE_SESSION_SIZE, practiceable)}
                onClick={startPractice}
              />
            ) : null
          }
        />
      </SessionExit>
    );
  }

  return (
    <FullBleed>
      <SessionTopBar closeLabel="Close review">
        <ProgressRail percent={progress} />
        <div className="flex items-center gap-2 shrink-0">
          {isPractice && (
            <span className="hidden sm:inline text-[10px] font-bold uppercase tracking-widest text-amber-600">
              Extra
            </span>
          )}
          <span className="text-xs font-mono text-muted-foreground/70 tabular-nums">
            {graduated}/{total}
          </span>
          {/* The cross-deck session has no single deck to browse, and the hub
              is a practice board rather than a deck list — so this shortcut
              only appears when there is a deck behind the session. */}
          {isDueMode ? null : (
            <Link
              href={`/vocabulary/${deckId}`}
              className="hidden sm:inline-flex items-center justify-center h-8 w-8 rounded-lg text-muted-foreground hover:text-foreground hover:bg-secondary/50 transition-colors"
              aria-label="Browse all words"
            >
              <List className="h-4 w-4" />
            </Link>
          )}
        </div>
      </SessionTopBar>

      {/* Frozen, not unmounted, once the queue empties: `inert` takes the
          buttons out of the tab order behind the modal without moving them
          off the screen. */}
      <div
        className="flex-1 flex flex-col items-center justify-center px-4 py-6"
        aria-hidden={done || undefined}
        inert={done}
      >
        {shown && (
          <div className="w-full max-w-lg">
            <div className="flex items-center justify-center gap-2 mb-4">
              <span
                className={cn(
                  "text-[10px] font-bold uppercase tracking-widest rounded-full px-2 py-0.5",
                  isPractice
                    ? "bg-amber-100 text-amber-700"
                    : shown.kind === "new"
                      ? "bg-primary/10 text-primary"
                      : "bg-amber-100 text-amber-700",
                )}
              >
                {isPractice ? "Practice" : shown.kind === "new" ? "New" : "Review"}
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
                style={{
                  transform: flipped || done ? "rotateY(180deg)" : "rotateY(0deg)",
                }}
              >
                <div className="absolute inset-0 rounded-2xl bg-white ring-1 ring-border p-6 sm:p-8 flex flex-col [backface-visibility:hidden] [-webkit-backface-visibility:hidden] transition-shadow group-hover/card:shadow-md">
                  <FrontFace word={shown.w} />
                </div>
                <div className="absolute inset-0 rounded-2xl bg-white ring-1 ring-border p-6 sm:p-8 flex flex-col overflow-y-auto [backface-visibility:hidden] [-webkit-backface-visibility:hidden] [transform:rotateY(180deg)]">
                  <BackFace
                    word={shown.w}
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
                        {isPractice ? "—" : r.sub(shown.box)}
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </div>

            <p className="text-center text-[11px] text-muted-foreground/55 mt-4">
              {isPractice
                ? flipped
                  ? "Extra practice: only “Again” changes anything — it pulls the word back into the schedule."
                  : "Extra round. Nothing here spends today's allowance."
                : flipped
                  ? "How well did you recall it? Be honest — it schedules your next review."
                  : "Recall the meaning, then reveal. Press S to save this word."}
            </p>
          </div>
        )}
      </div>

      {done && (
        <CompletionModal
          title={
            isPractice
              ? "Extra round done"
              : isDueMode
                ? "Session complete"
                : `${deck.title} cleared`
          }
          mode={mode}
          reviews={reviews}
          lapses={lapses}
          newTotal={newTotal}
          total={total}
          isPro={isPro}
          practiceCount={Math.min(PRACTICE_SESSION_SIZE, practiceable)}
          scheduledLeft={scheduledLeft}
          onPractice={startPractice}
          onRestart={restart}
        />
      )}
    </FullBleed>
  );
}

/**
 * The one control that opens an extra round. Amber rather than brand green:
 * green in this app means scheduled work is waiting for you, and this is the
 * opposite — work you asked for after the schedule was satisfied.
 */
function PracticeButton({
  count,
  onClick,
}: {
  count: number;
  onClick: () => void;
}) {
  return (
    <button type="button" onClick={onClick} className={BTN_AMBER}>
      <Zap className="h-4 w-4" />
      Practise {count} more
    </button>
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

/**
 * End-of-session summary.
 *
 * Wears the app's L3 overlay chrome — `pane pane-overlay` over a dimmed,
 * blurred page, with the same fadeIn/slideUp pair as AuthModal and
 * OnboardingModal. It used to carry its own ring-and-shadow and open over a
 * blank column, which read as a different app's dialog; the session is now
 * left frozen behind it (see `shown`) so there is a page to dim.
 */
function CompletionModal({
  title,
  mode,
  reviews,
  lapses,
  newTotal,
  total,
  isPro,
  practiceCount,
  scheduledLeft,
  onPractice,
  onRestart,
}: {
  title: string;
  mode: SessionMode;
  reviews: number;
  lapses: number;
  newTotal: number;
  total: number;
  isPro: boolean;
  practiceCount: number;
  scheduledLeft: number;
  onPractice: () => void;
  onRestart: () => void;
}) {
  const recalled = Math.max(0, reviews - lapses);
  const accuracy = reviews ? Math.round((recalled / reviews) * 100) : 100;
  const isPractice = mode === "practice";
  const canPractice = practiceCount > 0;
  const titleId = "vocab-session-title";

  return (
    <Overlay titleId={titleId}>
      <OverlayHead
        titleId={titleId}
        tone={isPractice ? "amber" : "primary"}
        icon={
          isPractice ? (
            <Zap className="h-8 w-8" strokeWidth={2.5} />
          ) : (
            <Check className="h-8 w-8" strokeWidth={2.5} />
          )
        }
        eyebrow={isPractice ? "Extra practice" : "Session complete"}
        title={title}
        blurb={
          isPractice
            ? "Nothing was rescheduled — these words keep the intervals they earned. Anything you missed is back in the queue."
            : "Progress saved. Each card is scheduled for the day you\u2019re most likely to forget it."
        }
      />

      <StatRow
        stats={
          isPractice
            ? [
                { value: String(total), label: "Drilled" },
                { value: String(lapses), label: "Missed" },
                { value: `${accuracy}%`, label: "Recall" },
              ]
            : [
                { value: String(newTotal), label: "New" },
                { value: String(total - newTotal), label: "Reviews" },
                { value: `${accuracy}%`, label: "Recall" },
              ]
        }
      />

      {/* The schedule is satisfied; wanting to keep going is not. When there
          is something left to drill that is the primary action, and leaving
          is one tap either way. */}
      <OverlayActions>
        {canPractice && (
          <PracticeButton count={practiceCount} onClick={onPractice} />
        )}
        <Link href="/vocabulary" className={canPractice ? BTN_QUIET : BTN_PRIMARY}>
          Back to vocabulary
          <ArrowRight className="h-4 w-4" />
        </Link>
        {scheduledLeft > 0 && (
          <button type="button" onClick={onRestart} className={BTN_QUIET}>
            <RotateCcw className="h-4 w-4" />
            {scheduledLeft} still scheduled
          </button>
        )}
        <ProLine isPro={isPro} />
      </OverlayActions>
    </Overlay>
  );
}
