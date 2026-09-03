"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowRight,
  Cards,
  CheckCircle,
  Eye,
  Lightbulb,
  ListChecks,
  MagnifyingGlass,
  PuzzlePiece,
  Scales,
  SealCheck,
  Sparkle,
  XCircle,
} from "@phosphor-icons/react";

import {
  canonicalTokens,
  checkBuilder,
  checkErrorHunt,
  checkFlashcard,
  checkGap,
  checkVerdict,
  shuffledBank,
} from "@/lib/exercises/check";
import { PRACTICE_BONUS_XP, isFlawless } from "@/lib/exercises/score";
import type { Exercise, ExerciseKind, ExerciseResult } from "@/lib/exercises/types";
import { playCorrect, playWrong } from "@/lib/sound";
import ErrorHunt from "./ErrorHunt";
import Flashcard from "./Flashcard";
import Gap from "./Gap";
import SentenceBuilder from "./SentenceBuilder";
import Verdict from "./Verdict";

/**
 * The practice half of a lesson: the exercises that follow the reading.
 *
 * One exercise at a time, and you do not move on until it is right. That is the
 * whole argument for it existing — a set you can click past scores nothing and
 * teaches nothing, so a wrong answer costs a retry, not a mark. What *is*
 * recorded is whether the reader got it on the first attempt, which is the only
 * number that means anything.
 *
 * After two wrong attempts the answer can be revealed. A gate with no escape
 * hatch is not a gate, it is a trap: one badly worded exercise would otherwise
 * lock a reader out of finishing the lesson (and out of its XP) with no way
 * forward but giving up. A revealed exercise counts as seen, never as scored.
 *
 * Kind-specific state lives here rather than in the exercise components so that
 * they stay presentational — a new kind is a case in `check`/`render` and a
 * component, with no new state machine.
 *
 * The flashcard is the one kind that grades itself, and it needs no exception:
 * "Bilmadim" is a wrong attempt like any other, so the card turns back to its
 * cue and is asked again. That is what the vocabulary review's "Again" does
 * too, and it keeps the deck's one rule intact — you do not move on until you
 * have it. What the self-grading *does* change is the bonus, and that is
 * decided in `score.ts`, not here.
 *
 * **The header names the task and nothing else.** It used to carry four things
 * at once — an eyebrow reading "Mashq", a live bonus pill, an "n of m" counter
 * and a row of progress segments — which is a status bar sitting where the
 * question should be, and every one of them was answering a question the reader
 * had not asked. What they need to know before reading a prompt is what kind of
 * thing is being asked of them, so that is what is there: the rung's own name
 * and mark, in the rung's own colour. Progress moved to the single bar at the
 * top of the lesson (the stage paints it from `onProgress`), where it is one
 * line for reading and practice both instead of a second, competing indicator.
 *
 * The bonus is still paid and still shown — on the receipt, once it is earned.
 * Advertising it on every question turned a reward into a running scoreboard.
 *
 * The top-right slot is the one escape hatch, and it earns its place by being
 * where help lives whatever the exercise: a builder's authored `hint` while the
 * answer is still worth attempting, and after two wrong tries the reveal.
 *
 * **The consequence of an answer is a band pinned to the foot of the screen**,
 * not a paragraph that grows under the question. It always occupies the same
 * strip, so the reader's eye learns one place to look, and the *why* — the part
 * that actually teaches — can never land below the fold on a laptop. The old
 * inline version needed a `scrollIntoView` on every settle to drag itself into
 * view; a pinned band deletes that problem instead of managing it.
 *
 * The band is also where the only pending action lives, so there is exactly one
 * thing to press at any moment: Check while a builder has tiles down, and
 * Continue once the exercise has settled. Its tint is the verdict — green for
 * right, coral for not yet, grey for an answer that was revealed.
 *
 * This is a full-height screen and nothing else. There used to be a `variant`
 * prop with an inline "section" mode for practice sitting under a lesson body
 * in one scroll; no caller has used it since `/grammar` split into three
 * screens, and a pinned band is meaningless inside someone else's scroll.
 */

/** The band's tint, which is the verdict. */
const BAND = {
  right: { shell: "border-primary/25 bg-primary/[0.07]", head: "text-primary" },
  wrong: { shell: "border-coral/25 bg-coral/[0.07]", head: "text-coral" },
  shown: { shell: "border-border bg-secondary/40", head: "text-muted" },
  plain: { shell: "border-border bg-surface", head: "text-muted" },
} as const;

/**
 * What each rung is called, and the mark it wears. The reader meets these five
 * over and over, so they are worth recognising at a glance — colour and icon do
 * that faster than a heading, and the name says what is being asked without the
 * prompt having to re-explain the format.
 */
const KIND: Record<ExerciseKind, { label: string; Icon: typeof Cards; chip: string; text: string }> = {
  flashcard: { label: "Recall card", Icon: Cards, chip: "bg-violet-500", text: "text-violet-600" },
  verdict: { label: "Right or wrong", Icon: Scales, chip: "bg-amber-500", text: "text-amber-600" },
  gap: { label: "Fill the gap", Icon: ListChecks, chip: "bg-blue", text: "text-blue" },
  "error-hunt": { label: "Find the error", Icon: MagnifyingGlass, chip: "bg-coral", text: "text-coral" },
  builder: { label: "Build the sentence", Icon: PuzzlePiece, chip: "bg-primary", text: "text-primary" },
};

/** Chrome, so English — see the note on `COPY` in `app/grammar/stage.tsx`. */
const COPY = {
  right: "Correct",
  wrong: "Not yet",
  check: "Check",
  next: "Next",
  last: "Finish practice",
  reveal: "Show answer",
  hint: "Hint",
  revealed: "Answer shown — this one does not count.",
  again: "Try again.",
  ready: "Check it when the sentence is ready.",
  attempt: "attempt",
  doneTitle: "Practice complete",
  doneAll: "Every one on the first try.",
  doneSome: "right on the first try.",
  /* Solved, but nothing on the first go — that is practice working, not failing. */
  doneRetried: "You solved them all — some on the second try.",
  /* Only true when they actually asked to see an answer. */
  doneRevealed: "You looked at the answers — come back to these later.",
};

/**
 * The band's action button. Deliberately the same green pill as the lesson
 * footer's own button rather than a second, darker style: the two sit one above
 * the other on this screen, and two different-looking primary buttons stacked
 * read as two different kinds of action. Only one of them is ever live, so
 * looking identical is the honest signal.
 */
const ACTION =
  "inline-flex shrink-0 items-center gap-2 self-start rounded-lg bg-primary px-8 py-3 text-sm font-bold text-white transition-all hover:brightness-105 active:scale-[0.97]";

/** Attempts a reader gets before the answer can be revealed. */
const REVEAL_AFTER = 2;

type Phase = "answering" | "settled";

export default function PracticeDeck({
  exercises,
  onDone,
  onProgress,
}: {
  exercises: Exercise[];
  /** Fires once, when the last exercise settles. */
  onDone: (results: ExerciseResult[]) => void;
  /** Exercises settled so far. The lesson's one progress bar is painted from it. */
  onProgress?: (settled: number) => void;
}) {
  const [index, setIndex] = useState(0);
  const [phase, setPhase] = useState<Phase>("answering");
  const [attempts, setAttempts] = useState(0);
  const [revealed, setRevealed] = useState(false);
  const [wasWrong, setWasWrong] = useState(false);
  const [results, setResults] = useState<ExerciseResult[]>([]);

  /** The question column. Scrolled back to the top when the exercise changes. */
  const askRef = useRef<HTMLDivElement>(null);

  // Per-kind answer state. Four of the five kinds answer with a single index,
  // so they share `picked` — verdict and flashcard encode their claim as
  // 1 (correct / knew it) / 0, which keeps the reset path one line each.
  const [hintOpen, setHintOpen] = useState(false);
  const [picked, setPicked] = useState<number | null>(null);
  const [placed, setPlaced] = useState<number[]>([]);
  // Flashcard only: the face on show. Reset on advance with everything else,
  // and turned back over by a wrong attempt so the retry is a real re-test.
  const [flipped, setFlipped] = useState(false);

  const finished = index >= exercises.length;
  const exercise = finished ? null : exercises[index];
  const firstTryPossible = attempts === 0 && !revealed;

  useEffect(() => {
    askRef.current?.scrollTo({ top: 0 });
  }, [index]);

  useEffect(() => {
    onProgress?.(results.length);
  }, [results.length, onProgress]);

  const settle = useCallback(
    (correct: boolean, byReveal: boolean) => {
      if (!exercise) return;
      setPhase("settled");
      setResults((prev) => [
        ...prev,
        {
          id: exercise.id,
          kind: exercise.kind,
          firstTry: correct && attempts === 0 && !byReveal,
          attempts: attempts + (byReveal ? 0 : 1),
          revealed: byReveal,
        },
      ]);
    },
    [exercise, attempts],
  );

  const wrongAttempt = useCallback(() => {
    playWrong();
    setAttempts((n) => n + 1);
    setWasWrong(true);
  }, []);

  /** Answer one of the tap-to-answer kinds. There is no Check button on these. */
  const pick = (i: number) => {
    if (!exercise || phase === "settled") return;
    let correct: boolean;
    if (exercise.kind === "flashcard") correct = checkFlashcard(exercise, i === 1);
    else if (exercise.kind === "verdict") correct = checkVerdict(exercise, i === 1);
    else if (exercise.kind === "gap") correct = checkGap(exercise, i);
    else if (exercise.kind === "error-hunt") correct = checkErrorHunt(exercise, i);
    else return;

    setPicked(i);
    if (correct) {
      playCorrect();
      settle(true, false);
    } else {
      wrongAttempt();
      if (exercise.kind === "flashcard") setFlipped(false);
    }
  };

  const check = () => {
    if (!exercise || exercise.kind !== "builder" || phase === "settled") return;
    const bank = shuffledBank(exercise);
    if (checkBuilder(exercise, placed.map((i) => bank[i]))) {
      playCorrect();
      settle(true, false);
    } else {
      wrongAttempt();
    }
  };

  const reveal = () => {
    if (!exercise) return;
    if (exercise.kind === "flashcard") setFlipped(true);
    else if (exercise.kind === "verdict") setPicked(exercise.correct ? 1 : 0);
    else if (exercise.kind === "gap") setPicked(exercise.answer);
    else if (exercise.kind === "error-hunt") setPicked(exercise.wrong);
    else {
      const bank = shuffledBank(exercise);
      // Map the canonical tiles back onto bank positions, each used once, so
      // the revealed line is made of the same tiles the reader was moving.
      const taken = new Set<number>();
      setPlaced(
        canonicalTokens(exercise)
          .map((token) => {
            const at = bank.findIndex((t, i) => t === token && !taken.has(i));
            if (at >= 0) taken.add(at);
            return at;
          })
          // `canonicalTokens` comes out of the bank itself, so a miss is
          // impossible — but a -1 here would render an empty tile, and a
          // reveal that shows nothing is worse than one that shows less.
          .filter((at) => at >= 0),
      );
    }
    setRevealed(true);
    settle(false, true);
  };

  const advance = () => {
    const next = index + 1;
    setIndex(next);
    setPhase("answering");
    setAttempts(0);
    setRevealed(false);
    setWasWrong(false);
    setPicked(null);
    setPlaced([]);
    setFlipped(false);
    setHintOpen(false);
    if (next >= exercises.length) onDone(results);
  };

  const firstTryCount = useMemo(() => results.filter((r) => r.firstTry).length, [results]);
  const revealedCount = useMemo(() => results.filter((r) => r.revealed).length, [results]);

  if (finished) {
    return (
      <section className="flex h-full min-h-0 flex-col justify-center px-8 py-6 max-md:px-4">
        <div className="practice-rise mx-auto flex w-full max-w-[42rem] items-center gap-3 rounded-xl bg-primary/[0.06] px-4 py-3.5 ring-1 ring-primary/15">
          <SealCheck size={22} weight="fill" className="shrink-0 text-primary" />
          <div className="min-w-0 flex-1">
            <p className="flex flex-wrap items-center gap-2 text-sm font-bold text-foreground">
              {COPY.doneTitle}
              {isFlawless(results) && (
                <span className="practice-pop inline-flex items-center gap-1 rounded-full bg-amber-400/15 px-2 py-0.5 text-[10px] font-black text-amber-600">
                  <Sparkle size={11} weight="fill" />+{PRACTICE_BONUS_XP} XP
                </span>
              )}
            </p>
            <p className="mt-0.5 text-[13px] leading-snug text-muted">
              {revealedCount > 0
                ? COPY.doneRevealed
                : firstTryCount === exercises.length
                  ? COPY.doneAll
                  : firstTryCount > 0
                    ? `${firstTryCount}/${exercises.length} ${COPY.doneSome}`
                    : COPY.doneRetried}
            </p>
          </div>
        </div>
      </section>
    );
  }

  if (!exercise) return null;

  const settled = phase === "settled";
  const canReveal = !settled && attempts >= REVEAL_AFTER;
  const isLast = index === exercises.length - 1;

  const kind = KIND[exercise.kind];
  // A builder's authored nudge, once an attempt has actually been spent on it.
  // Before that it is not help, it is the answer arriving early.
  const hint = exercise.kind === "builder" && wasWrong && !settled ? exercise.hint : undefined;

  const tone = settled ? (revealed ? "shown" : "right") : wasWrong ? "wrong" : "plain";
  const checkable = exercise.kind === "builder" && placed.length > 0 && !settled;
  // Nothing to say and nothing to press: no band. An empty strip at the foot of
  // the screen is a promise that something is about to happen there.
  const band = settled || wasWrong || checkable;

  return (
    <section className="flex h-full min-h-0 flex-col">
      {/* The header stays at the top — it labels the screen — and the exercise
          sits in the middle of what is left. A three-line error-hunt pinned to
          the top of a tall pane leaves the reader looking at a field of white
          with the answer they need somewhere above it; centred, the question is
          where the eye already is. `my-auto` collapses to zero the moment the
          content is taller than the space, so a long exercise simply scrolls. */}
      <div
        ref={askRef}
        className="flex min-h-0 flex-1 flex-col overflow-y-auto px-8 py-6 max-md:px-4"
      >
        <div className="mx-auto w-full max-w-[42rem] shrink-0">
          <header className="flex items-center justify-between gap-3">
            <div className="flex min-w-0 items-center gap-2.5">
              <span className={`grid h-8 w-8 shrink-0 place-items-center rounded-full ${kind.chip}`}>
                <kind.Icon size={16} weight="bold" className="text-white" />
              </span>
              <p className={`truncate text-[15px] font-bold ${kind.text}`}>{kind.label}</p>
            </div>

            {/* One slot, whichever help the exercise currently offers. */}
            {hint ? (
              /* A hint behind a hover tooltip is a hint a phone cannot read. */
              <button
                type="button"
                aria-expanded={hintOpen}
                onClick={() => setHintOpen((open) => !open)}
                className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-amber-400/15 px-3 py-1.5 text-xs font-bold text-amber-600 transition-colors hover:bg-amber-400/25"
              >
                <Lightbulb size={14} weight="fill" />
                {COPY.hint}
              </button>
            ) : canReveal ? (
              <button
                type="button"
                onClick={reveal}
                className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-secondary/60 px-3 py-1.5 text-xs font-bold text-muted transition-colors hover:bg-secondary hover:text-foreground"
              >
                <Eye size={14} weight="fill" />
                {COPY.reveal}
              </button>
            ) : null}
          </header>

          {hint && hintOpen && (
            <p className="practice-rise mt-4 rounded-xl bg-amber-400/[0.08] px-4 py-3 text-[13px] leading-relaxed text-amber-700 ring-1 ring-amber-400/20">
              {hint}
            </p>
          )}
        </div>

        <div
          key={exercise.id}
          className="mx-auto my-auto w-full max-w-[42rem] shrink-0 py-8 animate-in fade-in slide-in-from-right-4 duration-300"
        >
            {/* The instruction, for assistive tech only. On screen the header's
                rung name already says it — "Xatoni toping" above "Bitta so'z xato.
                Uni toping." is the same sentence twice, and the second copy pushes
                the thing the reader is meant to be looking at further down. A
                screen reader still gets the fuller wording, which costs nothing. */}
            <p className="sr-only">{exercise.prompt}</p>

            {exercise.kind === "flashcard" ? (
              <div className={wasWrong && !settled ? "practice-shake" : undefined}>
                <Flashcard
                  exercise={exercise}
                  flipped={flipped}
                  settled={settled}
                  revealed={revealed}
                  size="lg"
                  onFlip={() => setFlipped(true)}
                  onRate={(knew) => pick(knew ? 1 : 0)}
                />
              </div>
            ) : exercise.kind === "verdict" ? (
              <div className={wasWrong && !settled ? "practice-shake" : undefined}>
                <Verdict
                  exercise={exercise}
                  picked={picked === null ? null : picked === 1}
                  settled={settled}
                  revealed={revealed}
                  size="lg"
                  onPick={(claim) => pick(claim ? 1 : 0)}
                />
              </div>
            ) : exercise.kind === "gap" ? (
              <div className={wasWrong && !settled ? "practice-shake" : undefined}>
                <Gap
                  exercise={exercise}
                  picked={picked}
                  settled={settled}
                  revealed={revealed}
                  size="lg"
                  onPick={pick}
                />
              </div>
            ) : exercise.kind === "error-hunt" ? (
              <div className={wasWrong && !settled ? "practice-shake" : undefined}>
                <ErrorHunt
                  exercise={exercise}
                  picked={picked}
                  settled={settled}
                  revealed={revealed}
                  size="lg"
                  onPick={pick}
                />
              </div>
            ) : (
              <SentenceBuilder
                exercise={exercise}
                placed={placed}
                settled={settled}
                wrong={wasWrong && !settled}
                size="lg"
                onPlace={(i) => {
                  setWasWrong(false);
                  setPlaced((prev) => [...prev, i]);
                }}
                onRemove={(position) => {
                  setWasWrong(false);
                  setPlaced((prev) => prev.filter((_, p) => p !== position));
                }}
                onClear={() => {
                  setWasWrong(false);
                  setPlaced([]);
                }}
              />
            )}
        </div>
      </div>

      {/* The consequence, always in the same strip. The `why` is the half of
          this that teaches, so it is the half that must not be scrollable away
          — which is the whole argument for pinning rather than appending. */}
      {band && (
        <footer className={`practice-rise shrink-0 border-t ${BAND[tone].shell}`}>
          <div className="mx-auto w-full max-w-[42rem] px-8 py-4 max-md:px-4">
          <div className="flex items-start gap-3.5">
            {settled ? (
              revealed ? (
                <Eye size={20} weight="fill" className="mt-0.5 shrink-0 text-muted" />
              ) : (
                <CheckCircle size={20} weight="fill" className="practice-pop mt-0.5 shrink-0 text-primary" />
              )
            ) : wasWrong ? (
              <XCircle size={20} weight="fill" className="mt-0.5 shrink-0 text-coral" />
            ) : null}

            <div className="min-w-0 flex-1">
              {settled ? (
                <>
                  <p className={`flex flex-wrap items-center gap-2 text-sm font-bold ${BAND[tone].head}`}>
                    {revealed ? COPY.revealed : COPY.right}
                    {!revealed && !firstTryPossible && attempts > 0 && (
                      <span className="font-medium text-muted">
                        · {COPY.attempt} {attempts + 1}
                      </span>
                    )}
                  </p>
                  <p className="mt-1 text-sm leading-relaxed text-foreground/80">{exercise.why}</p>
                </>
              ) : wasWrong ? (
                <p className={`text-sm font-bold ${BAND[tone].head}`}>
                  {COPY.wrong}
                  {/* No `why` here: the reader still has the answer to find. */}
                  <span className="font-medium text-muted"> · {COPY.again}</span>
                </p>
              ) : (
                <p className="text-sm font-medium text-muted">{COPY.ready}</p>
              )}
            </div>

            {/* Beside a one-line message, the action belongs on that line. */}
            {!settled && checkable && (
              <button type="button" onClick={check} className={ACTION}>
                {COPY.check}
              </button>
            )}
          </div>

          {/* Under a paragraph, it does not. Sharing the row with the `why`
              costs the explanation half its width — the same sentence went from
              four lines to six — and parks the button at the top of a block the
              reader finishes at the bottom. Its own row gives the teaching text
              the full column and puts Continue where the eye actually lands. */}
          {settled && (
            <div className="mt-3.5 flex justify-end">
              <button type="button" onClick={advance} className={ACTION}>
                {isLast ? COPY.last : COPY.next}
                <ArrowRight size={15} weight="bold" />
              </button>
            </div>
          )}
          </div>
        </footer>
      )}
    </section>
  );
}
