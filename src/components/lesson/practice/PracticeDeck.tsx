"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ArrowRight, CheckCircle, Eye, SealCheck, Sparkle, XCircle } from "@phosphor-icons/react";

import {
  canonicalTokens,
  checkBuilder,
  checkErrorHunt,
  checkGap,
  checkVerdict,
  shuffledBank,
} from "@/lib/exercises/check";
import { PRACTICE_BONUS_XP, isFlawless } from "@/lib/exercises/score";
import type { Exercise, ExerciseResult } from "@/lib/exercises/types";
import { playCorrect, playWrong } from "@/lib/sound";
import ErrorHunt from "./ErrorHunt";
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
 * Kind-specific state lives here rather than in the two exercise components so
 * that they stay presentational — a third kind is a case in `check`/`render`
 * and a component, with no new state machine.
 *
 * The bonus pill in the header is the one gamified element, and it is on screen
 * *while it is still winnable* rather than announced afterwards. A reward you
 * only learn about once it is decided cannot change how carefully anyone
 * answers; one that is visibly still alive on the last question can.
 */

const COPY = {
  eyebrow: "Mashq",
  of: "-mashq, jami",
  right: "To'g'ri",
  wrong: "Hali emas",
  check: "Tekshirish",
  next: "Keyingi mashq",
  last: "Mashqni yakunlash",
  reveal: "Javobni ko'rsatish",
  revealed: "Javob ko'rsatildi — bu mashq hisobga olinmaydi.",
  again: "Qaytadan urinib ko'ring.",
  doneTitle: "Mashq tugadi",
  doneAll: "Hammasi birinchi urinishda.",
  doneSome: "birinchi urinishda to'g'ri.",
  /* Solved, but nothing on the first go — that is practice working, not failing. */
  doneRetried: "Hammasini yechdingiz — bir nechtasi ikkinchi urinishdan.",
  /* Only true when they actually asked to see an answer. */
  doneRevealed: "Javoblarni ko'rib chiqdingiz — bu mashqlarga keyinroq qaytib keling.",
  bonusLive: "bonus",
  bonusLost: "bonus yo'qoldi",
  bonusEarned: "Bonus qo'lga kiritildi",
};

/** Attempts a reader gets before the answer can be revealed. */
const REVEAL_AFTER = 2;

type Phase = "answering" | "settled";

export default function PracticeDeck({
  exercises,
  onDone,
  variant = "section",
}: {
  exercises: Exercise[];
  /** Fires once, when the last exercise settles. */
  onDone: (results: ExerciseResult[]) => void;
  /**
   * `"section"` follows a lesson body in the same scroll and needs the rule
   * above it to separate the two. `"page"` is the whole screen — there is
   * nothing above it to be separated from.
   */
  variant?: "section" | "page";
}) {
  const [index, setIndex] = useState(0);
  const [phase, setPhase] = useState<Phase>("answering");
  const [attempts, setAttempts] = useState(0);
  const [revealed, setRevealed] = useState(false);
  const [wasWrong, setWasWrong] = useState(false);
  const [results, setResults] = useState<ExerciseResult[]>([]);
  const shell = variant === "page" ? "" : "mt-10 border-t border-border/60 pt-8";
  // On its own screen the question is the hero, not a footnote to an article.
  const size = variant === "page" ? "lg" : "md";

  // The verdict and its Continue button render below a sentence the reader is
  // looking at, which on a laptop puts them under the fold — the exercise reads
  // as finished with nothing to press. Bring them up on settle.
  const verdictRef = useRef<HTMLDivElement>(null);

  // Per-kind answer state. Three of the four kinds answer with a single index,
  // so they share `picked` — verdict encodes its claim as 1 (correct) / 0
  // (wrong), which keeps the reset path one line instead of four.
  const [picked, setPicked] = useState<number | null>(null);
  const [placed, setPlaced] = useState<number[]>([]);

  const finished = index >= exercises.length;
  const exercise = finished ? null : exercises[index];
  const firstTryPossible = attempts === 0 && !revealed;

  useEffect(() => {
    if (phase === "settled") {
      verdictRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
    }
  }, [phase, index]);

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
    if (exercise.kind === "verdict") correct = checkVerdict(exercise, i === 1);
    else if (exercise.kind === "gap") correct = checkGap(exercise, i);
    else if (exercise.kind === "error-hunt") correct = checkErrorHunt(exercise, i);
    else return;

    setPicked(i);
    if (correct) {
      playCorrect();
      settle(true, false);
    } else {
      wrongAttempt();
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
    if (exercise.kind === "verdict") setPicked(exercise.correct ? 1 : 0);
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
    if (next >= exercises.length) onDone(results);
  };

  const firstTryCount = useMemo(() => results.filter((r) => r.firstTry).length, [results]);
  const revealedCount = useMemo(() => results.filter((r) => r.revealed).length, [results]);
  // Live while nothing has gone wrong yet — including the attempt in progress,
  // which has not been recorded but has already cost the bonus.
  const bonusLive =
    results.every((r) => r.firstTry && !r.revealed) && attempts === 0 && !revealed;

  if (finished) {
    return (
      <section className={`practice-rise ${shell}`}>
        <div className="flex items-center gap-3 rounded-xl bg-primary/[0.06] px-4 py-3.5 ring-1 ring-primary/15">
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

  return (
    <section className={shell}>
      <header className="mb-5 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <p className="text-[11px] font-black uppercase tracking-wider text-muted">{COPY.eyebrow}</p>
          <span
            className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-black tabular-nums transition-colors ${
              bonusLive
                ? "bg-amber-400/15 text-amber-600"
                : "bg-border/50 text-muted/70 line-through"
            }`}
            title={bonusLive ? undefined : COPY.bonusLost}
          >
            <Sparkle size={11} weight="fill" />+{PRACTICE_BONUS_XP} XP {COPY.bonusLive}
          </span>
        </div>
        <p className="text-[11px] font-semibold tabular-nums text-muted">
          {index + 1}
          {COPY.of} {exercises.length}
        </p>
      </header>

      {/* Segments, not a bar: two or three exercises read as steps, and a bar
          at 50% says less than a filled first segment. */}
      <div className="mb-6 flex gap-1.5" aria-hidden>
        {exercises.map((_, i) => (
          <span
            key={i}
            className={`h-1 flex-1 rounded-full transition-colors duration-500 ${
              i < index || (i === index && settled) ? "bg-primary" : "bg-border/70"
            }`}
          />
        ))}
      </div>

      <div key={exercise.id} className="animate-in fade-in slide-in-from-right-4 duration-300">
        <p
          className={`mb-4 font-semibold text-foreground ${
            size === "lg" ? "text-base" : "text-sm"
          }`}
        >
          {exercise.prompt}
        </p>

        {exercise.kind === "verdict" ? (
          <div className={wasWrong && !settled ? "practice-shake" : undefined}>
            <Verdict
              exercise={exercise}
              picked={picked === null ? null : picked === 1}
              settled={settled}
              revealed={revealed}
              size={size}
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
              size={size}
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
              size={size}
              onPick={pick}
            />
          </div>
        ) : (
          <SentenceBuilder
            exercise={exercise}
            placed={placed}
            settled={settled}
            wrong={wasWrong && !settled}
            size={size}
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

        {/* Verdict + why. One block for both kinds, so the rhythm of the set is
            the same whatever the exercise asks for. */}
        <div ref={verdictRef} className="mt-5 space-y-3 scroll-mb-4">
          {settled ? (
            <>
              <p
                className={`flex items-center gap-2 text-[13px] font-bold ${
                  revealed ? "text-muted" : "text-primary"
                }`}
              >
                {revealed ? (
                  <Eye size={16} weight="fill" />
                ) : (
                  <CheckCircle size={16} weight="fill" className="practice-pop" />
                )}
                {revealed ? COPY.revealed : COPY.right}
                {!revealed && !firstTryPossible && attempts > 0 && (
                  <span className="font-medium text-muted">· {attempts + 1}-urinish</span>
                )}
              </p>
              <p className="text-sm leading-relaxed text-muted">{exercise.why}</p>
              <button
                type="button"
                onClick={advance}
                className="inline-flex items-center gap-2 rounded-lg bg-foreground px-4 py-2.5 text-sm font-bold text-white transition-colors hover:bg-foreground/90"
              >
                {isLast ? COPY.last : COPY.next}
                <ArrowRight size={14} weight="bold" />
              </button>
            </>
          ) : (
            <div className="flex flex-wrap items-center gap-3">
              {exercise.kind === "builder" && placed.length > 0 && (
                <button
                  type="button"
                  onClick={check}
                  className="inline-flex items-center rounded-lg bg-primary px-5 py-2.5 text-sm font-bold text-white transition-all hover:brightness-105 active:scale-[0.97]"
                >
                  {COPY.check}
                </button>
              )}
              {wasWrong && (
                <p className="flex items-center gap-1.5 text-[13px] font-bold text-coral">
                  <XCircle size={15} weight="fill" />
                  {COPY.wrong}
                  <span className="font-medium text-muted">· {COPY.again}</span>
                </p>
              )}
              {canReveal && (
                <button
                  type="button"
                  onClick={reveal}
                  className="ml-auto inline-flex items-center gap-1.5 text-xs font-semibold text-muted underline-offset-2 transition-colors hover:text-foreground hover:underline"
                >
                  <Eye size={13} weight="bold" />
                  {COPY.reveal}
                </button>
              )}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
