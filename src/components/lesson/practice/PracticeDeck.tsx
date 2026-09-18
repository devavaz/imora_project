"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowRight,
  ArrowsLeftRight,
  Cards,
  CheckCircle,
  Eye,
  Lightbulb,
  ListBullets,
  Keyboard,
  ListChecks,
  PencilSimpleLine,
  TreeStructure,
  MagnifyingGlass,
  PuzzlePiece,
  Quotes,
  Scales,
  SealCheck,
  Sparkle,
  XCircle,
} from "@phosphor-icons/react";

import {
  canonicalTokens,
  checkBuilder,
  checkChoice,
  checkErrorHunt,
  checkExtend,
  checkFlashcard,
  checkGap,
  checkMatch,
  checkTransform,
  checkVerdict,
  shuffledBank,
} from "@/lib/exercises/check";
import { slipsAdded } from "@/lib/exercises/typing";
import { PRACTICE_BONUS_XP, isFlawless } from "@/lib/exercises/score";
import type { Exercise, ExerciseKind, ExerciseResult } from "@/lib/exercises/types";
import { playCorrect, playWrong } from "@/lib/sound";
import Choice from "./Choice";
import ErrorHunt from "./ErrorHunt";
import Flashcard from "./Flashcard";
import Gap from "./Gap";
import Matching from "./Matching";
import Produce from "./Produce";
import SentenceBuilder from "./SentenceBuilder";
import Typing from "./Typing";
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
 * `matching` is the one kind that answers more than once, and it needed no
 * exception either: each refused pairing is an ordinary wrong attempt, and the
 * exercise settles when the last pair lands. So "you do not move on until it is
 * right" holds for a board exactly as it does for a single tap, and `firstTry`
 * keeps meaning what it means everywhere else — solved without a miss.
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

/**
 * How much clipping the settle scroll will correct, in CSS pixels.
 *
 * Comfortably more than the band is ever tall (it is one or two lines plus a
 * button) and far less than a scrolling exercise's own overflow, so the effect
 * fires for "the band clipped this" and not for "this was always long".
 */
const SETTLE_SCROLL_MAX = 260;

/** The band's tint, which is the verdict. */
const BAND = {
  right: { shell: "border-primary/25 bg-primary/[0.07]", head: "text-primary" },
  wrong: { shell: "border-coral/25 bg-coral/[0.07]", head: "text-coral" },
  shown: { shell: "border-border bg-secondary/40", head: "text-muted" },
  plain: { shell: "border-border bg-surface", head: "text-muted" },
} as const;

/**
 * What each rung is called, and the mark it wears. The reader meets these over
 * and over, so they are worth recognising at a glance — colour and icon do that
 * faster than a heading, and the name says what is being asked without the
 * prompt having to re-explain the format.
 *
 * One colour per rung, and no two rungs share one: the tile is how a reader
 * knows the format changed before they have read a word of the question.
 *
 * **It is drawn as a label, not as a headline**, because that is what it is.
 * It used to be a saturated filled circle with a white glyph beside 15px bold
 * coloured text — which made the rung name the second-loudest thing on a
 * screen whose whole job is to be read in one order: question, options,
 * verdict. It also matched nothing else in the app. Every other labelled thing
 * here — a hub card's icon, a lesson's `WATCH OUT`, `THE VISUAL` over a drill's
 * chart — is a *tinted* rounded tile with the glyph in the accent colour, and a
 * small uppercase tracked label. This is that pattern, so the deck now reads as
 * part of the same product as the page that launched it.
 *
 * The tint is `/10` rather than a named surface token because these seven hues
 * have no surface tokens; the module colours do (`--color-module-*-surface`)
 * and are used directly wherever a module, not a rung, is being named.
 */
const KIND: Record<ExerciseKind, { label: string; Icon: typeof Cards; tint: string; text: string }> = {
  flashcard: { label: "Recall card", Icon: Cards, tint: "bg-violet-500/10", text: "text-violet-600" },
  choice: { label: "Pick the answer", Icon: ListBullets, tint: "bg-sky-500/10", text: "text-sky-600" },
  verdict: { label: "Right or wrong", Icon: Scales, tint: "bg-amber-500/10", text: "text-amber-600" },
  gap: { label: "Fill the gap", Icon: ListChecks, tint: "bg-blue/10", text: "text-blue" },
  matching: { label: "Match the pairs", Icon: ArrowsLeftRight, tint: "bg-teal-500/10", text: "text-teal-600" },
  "error-hunt": { label: "Find the error", Icon: MagnifyingGlass, tint: "bg-coral/10", text: "text-coral" },
  builder: { label: "Build the sentence", Icon: PuzzlePiece, tint: "bg-primary/10", text: "text-primary" },
  typing: { label: "Type it out", Icon: Keyboard, tint: "bg-indigo-500/10", text: "text-indigo-600" },
  transform: { label: "Say it again", Icon: TreeStructure, tint: "bg-fuchsia-500/10", text: "text-fuchsia-600" },
  extend: { label: "Say the next thing", Icon: PencilSimpleLine, tint: "bg-rose-500/10", text: "text-rose-600" },
};

/** The two rungs the reader answers by writing into an empty box. */
const PRODUCE_KINDS: readonly ExerciseKind[] = ["transform", "extend"];

/**
 * The `why` is the one piece of text a reader meets over and over, dozens of
 * times a lesson, always in the same spot. Rendered the same way every time,
 * it stops being read closely by the third exercise — the eye recognises the
 * shape of "explanation paragraph" and skips to the button. Rotating the
 * *presentation* keeps the same accurate sentence from going stale, without
 * touching a single word of it: the text is authored once and stays exact,
 * only the frame around it changes.
 *
 * Deliberately presentation-only. Splitting the sentence itself (into bullets,
 * say) risks cutting a hand-written explanation mid-clause — this app teaches
 * grammar, so a mangled sentence here would be the one place it couldn't
 * afford to look careless. Every format below wraps `exercise.why` whole.
 */
const WHY_FORMATS = ["plain", "note", "quote", "label"] as const;
type WhyFormat = (typeof WHY_FORMATS)[number];

/** Border/icon accent per band tone, shared by the formats that need one. */
const WHY_ACCENT: Record<keyof typeof BAND, string> = {
  right: "border-primary/30",
  wrong: "border-coral/30",
  shown: "border-border",
  plain: "border-border",
};

/** A different format than last time, so two in a row never look identical. */
function pickWhyFormat(exclude?: WhyFormat): WhyFormat {
  const pool = exclude ? WHY_FORMATS.filter((f) => f !== exclude) : WHY_FORMATS;
  return pool[Math.floor(Math.random() * pool.length)];
}

/** The `why` text, framed one of four ways. Same words, every format. */
function WhyExplanation({
  format,
  text,
  tone,
}: {
  format: WhyFormat;
  text: string;
  tone: keyof typeof BAND;
}) {
  const accent = WHY_ACCENT[tone];
  const iconTone = BAND[tone].head;

  if (format === "note") {
    return (
      <div className="mt-1.5 flex items-start gap-2">
        <Lightbulb size={15} weight="fill" className={`mt-0.5 shrink-0 ${iconTone}`} />
        <p className="text-sm leading-relaxed text-foreground/80">{text}</p>
      </div>
    );
  }
  if (format === "quote") {
    return (
      <blockquote className={`mt-1.5 border-l-2 pl-3 text-sm italic leading-relaxed text-foreground/80 ${accent}`}>
        <Quotes size={14} weight="fill" className={`mb-1 block -scale-x-100 ${iconTone}`} />
        {text}
      </blockquote>
    );
  }
  if (format === "label") {
    return (
      <div className="mt-1.5">
        <p className={`mb-1 text-[10px] font-bold uppercase tracking-wide ${iconTone}`}>The reason</p>
        <p className="text-sm leading-relaxed text-foreground/80">{text}</p>
      </div>
    );
  }
  return <p className="mt-1 text-sm leading-relaxed text-foreground/80">{text}</p>;
}

/** Chrome, so English — see the note on `COPY` in `app/grammar/stage.tsx`. */
const COPY = {
  right: "Correct",
  /**
   * What the band says when a written answer settles.
   *
   * Never "Correct". A checklist proves the reader did the job the exercise
   * named; it cannot prove the sentence is good, and the one thing this tier
   * must not do is hand out a verdict it has not earned — a reader told they
   * are correct stops reading the model answer underneath, which is the half
   * that teaches. See the head of `types.ts`.
   */
  passed: "Checks passed",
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
  "btn-solid inline-flex shrink-0 items-center gap-2 self-start px-8 text-sm font-bold";

/** Attempts a reader gets before the answer can be revealed. */
const REVEAL_AFTER = 2;

/**
 * Mistyped keys before a `typing` exercise offers the same escape.
 *
 * It counts slips rather than attempts because typing has none: the exercise
 * settles when the copy matches, so a reader who cannot make it match has no
 * wrong answer to spend. Eight is well past a slip or two and well short of
 * "typed the whole thing badly" — the point where a stuck key, a keyboard
 * layout or a phone's own autocorrect is the likelier explanation than the
 * reader, and being locked out of finishing the lesson is the real risk.
 */
const TYPING_REVEAL_SLIPS = 8;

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
  // Matching only: the board. `matched` is pair indices in solve order (the
  // number a solved pair wears), `held` the left card waiting for a partner,
  // `missed` the pairing that was refused and is still marked.
  const [matched, setMatched] = useState<number[]>([]);
  const [held, setHeld] = useState<number | null>(null);
  const [missed, setMissed] = useState<[number, number] | null>(null);
  // Typing only: the copy so far, and every position that was ever wrong.
  // `slips` is not cleared by a backspace — the letter still cost the time it
  // cost, and on test day the reader would still have read the sentence twice.
  const [typed, setTyped] = useState("");
  const [slips, setSlips] = useState<ReadonlySet<number>>(() => new Set());
  // transform / extend only: the sentence the reader is composing. Separate
  // from `typed`, which is a copy being compared character by character against
  // a target — these two have no target, only a checklist.
  const [written, setWritten] = useState("");
  // How this exercise's `why` is framed once it settles — rerolled per
  // exercise (never twice running) so the explanation doesn't render the same
  // way on every question, or on the next time this lesson is opened.
  const [whyFormat, setWhyFormat] = useState<WhyFormat>(() => pickWhyFormat());
  const lastWhyFormat = useRef(whyFormat);

  const finished = index >= exercises.length;
  const exercise = finished ? null : exercises[index];
  const firstTryPossible = attempts === 0 && !revealed;

  useEffect(() => {
    askRef.current?.scrollTo({ top: 0 });
  }, [index]);

  useEffect(() => {
    onProgress?.(results.length);
  }, [results.length, onProgress]);

  /**
   * The band takes its space from the question, so give back what it took.
   *
   * The pane and the band are siblings in a flex column: when the band appears
   * the pane shrinks by its height, and a set of options that had exactly fitted
   * is suddenly clipped at the bottom — the reader is shown the explanation of
   * an answer they can no longer see. (Measured on a 1492 x 812 window, the
   * marked key on a four-option overview question lost its last line.)
   *
   * It runs for a refused answer as well as a settled one: the "not yet" band
   * is the same strip and clips the same options, and the reader is about to
   * pick again from the list it is covering.
   *
   * Scrolling by exactly the overflow reveals the clipped tail and pushes the
   * question up by no more than the band stole. `SETTLE_SCROLL_MAX` keeps it to
   * that: an exercise long enough to have been scrolling already is left where
   * the reader put it, since there is no "the band did this" to undo.
   */
  const banded = phase === "settled" || wasWrong;
  useEffect(() => {
    if (!banded) return;
    const el = askRef.current;
    if (!el || el.scrollTop !== 0) return;
    const overflow = el.scrollHeight - el.clientHeight;
    if (overflow > 0 && overflow <= SETTLE_SCROLL_MAX) el.scrollTo({ top: overflow });
  }, [banded, index]);

  useEffect(() => {
    const next = pickWhyFormat(lastWhyFormat.current);
    lastWhyFormat.current = next;
    setWhyFormat(next);
  }, [index]);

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
    else if (exercise.kind === "choice") correct = checkChoice(exercise, i);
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
    if (!exercise || phase === "settled") return;
    if (exercise.kind === "transform" || exercise.kind === "extend") {
      // A refused sentence is an ordinary wrong attempt, so the deck's one rule
      // holds here too: the reader stays on it until every line ticks. What
      // they get in the meantime is the checklist itself, which already says
      // exactly which line is missing — so there is nothing for the band to add
      // beyond "not yet", and it does not pretend to know why.
      const ok =
        exercise.kind === "transform"
          ? checkTransform(exercise, written)
          : checkExtend(exercise, written);
      if (ok) {
        playCorrect();
        settle(true, false);
      } else {
        wrongAttempt();
      }
      return;
    }
    if (exercise.kind !== "builder") return;
    const bank = shuffledBank(exercise);
    if (checkBuilder(exercise, placed.map((i) => bank[i]))) {
      playCorrect();
      settle(true, false);
    } else {
      wrongAttempt();
    }
  };

  /**
   * Matching, half one: take a left card. Also the board's reset — picking up
   * a new card is the reader moving on from a refused pairing, so the mark and
   * the wrong-answer band clear here rather than on a timer.
   */
  const takeLeft = (pair: number) => {
    if (!exercise || exercise.kind !== "matching" || phase === "settled") return;
    if (matched.includes(pair)) return;
    setHeld(pair);
    setMissed(null);
    setWasWrong(false);
  };

  /**
   * Matching, half two: drop it on a right card.
   *
   * The exercise settles only once every pair is placed, which is what keeps
   * the deck's one rule ("you do not move on until it is right") intact across
   * a kind that has several answers. Each refused pairing is an ordinary wrong
   * attempt, so `firstTry` means a board solved without a single miss.
   */
  const dropRight = (pair: number) => {
    if (!exercise || exercise.kind !== "matching" || phase === "settled") return;
    if (held === null || matched.includes(pair)) return;
    if (checkMatch(exercise, held, pair)) {
      const done = [...matched, pair];
      setMatched(done);
      setHeld(null);
      setMissed(null);
      playCorrect();
      if (done.length === exercise.pairs.length) settle(true, false);
    } else {
      setMissed([held, pair]);
      setHeld(null);
      wrongAttempt();
    }
  };

  /**
   * Typing: one keystroke.
   *
   * There is no Check button and no wrong attempt — the exercise settles the
   * moment the copy matches, so "you do not move on until it is right" holds
   * without any of the retry machinery. What a mistake costs is the time to
   * go back for it, plus `firstTry`, which here means a clean copy.
   */
  const type = (next: string) => {
    if (!exercise || exercise.kind !== "typing" || phase === "settled") return;
    const target = exercise.text;
    // Enter is swallowed in the component; this is the paste-shaped path (a
    // dictation or IME commit) arriving at the same end.
    const value = next.replace(/[\r\n]+/g, " ").slice(0, target.length);
    const added = slipsAdded(target, typed, value).filter((i) => !slips.has(i));
    const missedKeys = added.length > 0 ? new Set([...slips, ...added]) : slips;
    if (missedKeys !== slips) setSlips(missedKeys);
    setTyped(value);
    if (value !== target) return;
    playCorrect();
    setPhase("settled");
    setResults((prev) => [
      ...prev,
      {
        id: exercise.id,
        kind: exercise.kind,
        // A clean copy, or it is not a first try. `settle` cannot be reused:
        // it reads `attempts`, and a mistyped key is not an attempt — the
        // reader never submitted a wrong answer, they corrected one.
        firstTry: missedKeys.size === 0,
        attempts: Math.max(1, missedKeys.size),
        revealed: false,
      },
    ]);
  };

  const reveal = () => {
    if (!exercise) return;
    if (exercise.kind === "flashcard") setFlipped(true);
    else if (exercise.kind === "choice") setPicked(exercise.answer);
    else if (exercise.kind === "verdict") setPicked(exercise.correct ? 1 : 0);
    else if (exercise.kind === "gap") setPicked(exercise.answer);
    else if (exercise.kind === "error-hunt") setPicked(exercise.wrong);
    else if (exercise.kind === "typing") {
      // Fill the box. Nothing is disclosed — the sentence was on screen the
      // whole time — so this is a skip, and it is recorded as one.
      setTyped(exercise.text);
    } else if (exercise.kind === "transform" || exercise.kind === "extend") {
      // Put the model in the box. It is the answer, so this is a real reveal
      // rather than typing's skip — and the panel underneath drops its "read
      // the two next to each other", because there are no longer two.
      setWritten(exercise.model);
    } else if (exercise.kind === "matching") {
      // Fill the board rather than only the pairs still open: a half-solved
      // board plus a reveal reads as "these three are yours, those two are
      // ours", which is a scoreboard the result already records properly.
      setMatched(exercise.pairs.map((_, i) => i));
      setHeld(null);
      setMissed(null);
    } else {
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
    setMatched([]);
    setHeld(null);
    setMissed(null);
    setTyped("");
    setSlips(new Set());
    setWritten("");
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
  const canReveal =
    !settled &&
    (attempts >= REVEAL_AFTER || (exercise.kind === "typing" && slips.size >= TYPING_REVEAL_SLIPS));
  const isLast = index === exercises.length - 1;

  const kind = KIND[exercise.kind];
  // A builder's authored nudge, once an attempt has actually been spent on it.
  // Before that it is not help, it is the answer arriving early.
  const hint = exercise.kind === "builder" && wasWrong && !settled ? exercise.hint : undefined;

  const tone = settled ? (revealed ? "shown" : "right") : wasWrong ? "wrong" : "plain";
  const writes = PRODUCE_KINDS.includes(exercise.kind);
  const checkable =
    !settled &&
    (exercise.kind === "builder" ? placed.length > 0 : writes ? written.trim().length > 0 : false);
  // Nothing to say and nothing to press: no band. An empty strip at the foot of
  // the screen is a promise that something is about to happen there.
  const band = settled || wasWrong || checkable;

  return (
    <section className="flex h-full min-h-0 flex-col">
      {/* Label and question are one block, centred in the pane. A three-line
          error-hunt pinned to the top of a tall pane leaves the reader looking
          at a field of white with the question somewhere above it; centred, it
          is where the eye already is. `my-auto` collapses to zero the moment
          the content is taller than the space, so a long exercise scrolls.

          The label travels *with* the question rather than staying pinned at
          the top of the pane. Stranded up there it was a caption for a void —
          two hundred pixels of nothing between the name of the task and the
          task — and it is the exercise it names, not the screen. */}
      <div
        ref={askRef}
        className="drill-ask flex min-h-0 flex-1 flex-col overflow-y-auto px-8 max-md:px-4"
      >
        <div className="mx-auto my-auto w-full max-w-[42rem] shrink-0">
          <header className="flex items-center justify-between gap-3">
            <div className="flex min-w-0 items-center gap-2.5">
              <span className={`grid h-7 w-7 shrink-0 place-items-center rounded-lg ${kind.tint}`}>
                <kind.Icon size={15} weight="bold" className={kind.text} />
              </span>
              <p className={`truncate text-[11px] font-bold uppercase tracking-[0.08em] ${kind.text}`}>
                {kind.label}
              </p>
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

          <div
            key={exercise.id}
            className="mt-4 animate-in fade-in slide-in-from-right-4 duration-300 sm:mt-6"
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
            ) : exercise.kind === "choice" ? (
              <div className={wasWrong && !settled ? "practice-shake" : undefined}>
                <Choice
                  exercise={exercise}
                  picked={picked}
                  settled={settled}
                  revealed={revealed}
                  size="lg"
                  onPick={pick}
                />
              </div>
            ) : exercise.kind === "matching" ? (
              <div className={wasWrong && !settled ? "practice-shake" : undefined}>
                <Matching
                  exercise={exercise}
                  matched={matched}
                  held={held}
                  missed={missed}
                  settled={settled}
                  revealed={revealed}
                  size="lg"
                  onLeft={takeLeft}
                  onRight={dropRight}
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
            ) : exercise.kind === "transform" || exercise.kind === "extend" ? (
              <div className={wasWrong && !settled ? "practice-shake" : undefined}>
                <Produce
                  exercise={exercise}
                  typed={written}
                  settled={settled}
                  revealed={revealed}
                  size="lg"
                  onType={(next) => {
                    setWasWrong(false);
                    setWritten(next);
                  }}
                />
              </div>
            ) : exercise.kind === "typing" ? (
              <Typing
                exercise={exercise}
                typed={typed}
                slips={slips}
                settled={settled}
                revealed={revealed}
                size="lg"
                onType={type}
              />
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
                    {revealed ? COPY.revealed : writes ? COPY.passed : COPY.right}
                    {!revealed && !firstTryPossible && attempts > 0 && (
                      <span className="font-medium text-muted">
                        · {COPY.attempt} {attempts + 1}
                      </span>
                    )}
                  </p>
                  <WhyExplanation format={whyFormat} text={exercise.why} tone={tone} />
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
