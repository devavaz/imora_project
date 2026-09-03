"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  Check,
  ListChecks,
  Path,
  SealCheck,
  Trophy,
} from "@phosphor-icons/react";
import { CHAPTERS, type CurriculumNode } from "./nodes";
import PracticeDeck from "@/components/lesson/practice/PracticeDeck";
import { isFlawless } from "@/lib/exercises/score";
import type { Exercise, ExerciseResult } from "@/lib/exercises/types";

/**
 * The lesson board — a lesson in three screens: read, practise, done.
 *
 * The practice used to live under the article in the same scroll, which forced
 * the footer to explain itself: one button gated on two different things, with
 * a checklist beside it saying which half was still owed. Splitting the lesson
 * into screens deletes that whole problem. **Each screen has exactly one job
 * and exactly one button**, so a disabled button never needs a caption — the
 * screen you are on is the caption.
 *
 * Moving between them is *not* navigation. The node never changes, the rail
 * never moves, and nothing advances to the next lesson until the reader asks
 * for it on the done screen. Both panes stay mounted (display toggled inline)
 * so going back to re-read a rule cannot throw away a half-finished set.
 *
 * **The read screen reveals the lesson a beat at a time.** The button adds the
 * next section; nothing is taken away, so the article builds itself under the
 * reader and can be scrolled back over. The reason is not pacing but nerve: a
 * page of a foreign language arriving all at once is read as *how much is left*
 * before it is read as a lesson, and that is the moment a learner leaves.
 *
 * It also deletes the read screen's disabled state. The old button was greyed
 * out until an IntersectionObserver saw the foot of the article, which meant a
 * reader who had genuinely finished a short lesson could be told to keep
 * reading by a sentinel that had not scrolled. Now the same button always does
 * the one thing available: another beat, then practice, then finish. The screen
 * is still the caption — it just no longer has to apologise.
 *
 * A node with no body keeps the centred placeholder, so an unwritten lesson
 * still looks like part of the path rather than a broken page.
 *
 * `beats` arrive already compiled: the server page cuts the MDX source into
 * sections (`data/curriculum/beats.ts`) and renders each one, handing the
 * ReactNodes down (see page.tsx). This component never touches MDX itself — it
 * is a client component and both the renderer and the splitter are server-side.
 *
 * The finish beat has three sizes — a lesson, the last lesson of a chapter, the
 * last lesson of the path — so the road has landmarks and not just twenty-three
 * identical pats on the head. Nothing loops; the board settles.
 *
 * State resets by remount — the parent keys this component on `node.id`.
 */

/**
 * Every string this screen puts on a button or a label, in one place.
 *
 * **The chrome is English; the lesson is not.** A reader here is studying for
 * an English exam, so the words around the lesson are the cheapest English they
 * will read all day — and they are the same words on every screen, learned
 * once. What stays in the reader's own language is what carries meaning they
 * cannot yet get in English: the lesson body (`data/curriculum/lessons/*.mdx`)
 * and the exercises (`data/curriculum/exercises/*.json`). Nothing in this file
 * is content; everything in those two is.
 */
const COPY = {
  pending:
    "This lesson is being written. The path stays here so you can see the shape of the whole course.",
  toPractice: "Practice",
  more: "Continue",
  backToText: "Lesson",
  finish: "Finish lesson",
  next: "Next lesson",
  soon: "Coming soon",
  lessonDone: "Lesson complete",
  chapterDone: "Stage complete",
  pathDone: "Path complete",
  after: "Now use this rule deliberately in the next thing you write.",
  exercises: "exercises",
};

type Screen = "read" | "practice" | "done";

export default function GrammarStage({
  node,
  beats,
  exercises,
  hasNext,
  chapterEnd,
  onFinish,
  onNext,
}: {
  node: CurriculumNode;
  /** The lesson, in the order it is revealed. Empty means it is unwritten. */
  beats: ReactNode[];
  /** Practice for this node. Empty is allowed — the lesson is then reading only. */
  exercises: Exercise[];
  hasNext: boolean;
  /** This node closes its chapter — earns the bigger seal. */
  chapterEnd: boolean;
  /**
   * Receives the pressed button so the XP badge can fly out of it, and whether
   * the practice was answered flawlessly — which is what the bonus is paid on.
   */
  onFinish: (source: HTMLElement, opts: { flawless: boolean }) => void;
  onNext: () => void;
}) {
  const readScrollRef = useRef<HTMLDivElement>(null);
  const progressRef = useRef<HTMLDivElement>(null);

  const hasPractice = exercises.length > 0;
  /** Beats on screen. The lesson opens with the first one already showing. */
  const [shown, setShown] = useState(1);
  const read = shown >= beats.length;
  /** Exercises settled so far — the practice half of the one progress bar. */
  const [answered, setAnswered] = useState(0);
  const [practised, setPractised] = useState(false);
  const [flawless, setFlawless] = useState(false);
  const [sealed, setSealed] = useState(false);
  const [onPractice, setOnPractice] = useState(false);

  const screen: Screen = sealed ? "done" : onPractice ? "practice" : "read";

  /**
   * One bar for the whole lesson, painted straight onto the element.
   *
   * Reading fills the first half, practice the second, so the header carries a
   * single continuous answer to "how much of this lesson is left" across both
   * screens instead of two bars that each restart at zero.
   *
   * Deliberately not React state: it is written from an effect and from event
   * handlers, and a 3px bar is not worth re-rendering a compiled MDX tree for.
   */
  const paintRatio = (ratio: number) => {
    const bar = progressRef.current;
    if (bar) bar.style.transform = `scaleX(${Math.max(0, Math.min(1, ratio))})`;
  };

  // Reading is measured in beats revealed, not pixels scrolled. That is the
  // honest number now: the reader cannot have missed a section that has not
  // been put on screen, and a short lesson no longer reports 100% on mount
  // because it happens not to overflow its pane.
  useEffect(() => {
    const reading = beats.length > 0 ? Math.min(1, shown / beats.length) : 1;
    const practising = exercises.length > 0 ? answered / exercises.length : 1;
    if (!hasPractice) {
      paintRatio(reading);
      return;
    }
    // Reading fills the first half, practice the second — and the practice half
    // moves per exercise, which is why the deck no longer draws segments of its
    // own. One bar, one answer to "how much of this lesson is left".
    paintRatio(practised ? 1 : onPractice ? 0.5 + practising / 2 : reading / 2);
  }, [shown, beats.length, hasPractice, onPractice, practised, answered, exercises.length]);

  // Bring a newly revealed beat into view. `nearest` scrolls the minimum that
  // works, so the tail of the previous beat stays on screen and the reader can
  // see what the new one is continuing from.
  //
  // The beat is found by its `data-beat` index rather than held in a ref. A ref
  // passed conditionally to "whichever child is last" is attached and detached
  // on every reveal, and the order those two happen in is React's business, not
  // ours — get it wrong and the ref reads null, the scroll silently never
  // happens, and the button looks broken while doing exactly what it should.
  //
  // `behavior: "auto"`, deliberately: this pane carries `.lesson-fade`, a
  // `mask-image` that fades its last 22px, and Chrome silently refuses to run a
  // smooth programmatic scroll on a masked scroll container — measured, both
  // `scrollTo` and `scrollIntoView` returned scrollTop 0 while the same call
  // with "auto" moved 1,857px. A glide that never happens is worse than a jump
  // that does; the beat's own fade-in is what softens the arrival.
  useEffect(() => {
    if (shown < 2) return;
    readScrollRef.current
      ?.querySelector(`[data-beat="${shown - 1}"]`)
      ?.scrollIntoView({ behavior: "auto", block: "nearest" });
  }, [shown]);

  const goPractice = () => setOnPractice(true);

  const finishPractice = (results: ExerciseResult[]) => {
    setPractised(true);
    setFlawless(isFlawless(results));
  };

  const seal = (source: HTMLElement) => {
    if (sealed) return;
    setSealed(true);
    onFinish(source, { flawless });
  };

  const last = !hasNext;
  const Icon = last ? Trophy : chapterEnd ? SealCheck : Check;
  const headline = last
    ? COPY.pathDone
    : chapterEnd
      ? `${COPY.chapterDone} — ${CHAPTERS[node.chapter].label}`
      : COPY.lessonDone;

  if (beats.length === 0) {
    return (
      <section className="flex h-full min-h-0 flex-col overflow-hidden bg-white">
        <header className="shrink-0 px-5 pb-2.5 pt-3.5 max-md:px-4">
          <span className="tag">{CHAPTERS[node.chapter].label}</span>
        </header>

        <div className="flex min-h-0 flex-1 flex-col items-center overflow-y-auto px-8 py-4 max-md:px-4">
          <div className="my-auto w-full max-w-[34rem] text-center">
            <span className="mx-auto grid h-12 w-12 rotate-45 place-items-center rounded-[14px] bg-primary/10 text-primary">
              <Path size={20} weight="duotone" className="-rotate-45" />
            </span>
            <h1 className="mt-5 text-[1.75rem] font-bold tracking-tight text-foreground max-md:text-xl">
              {node.title}
            </h1>
            <p className="mx-auto mt-2 max-w-[42ch] text-sm leading-relaxed text-muted">
              {node.rule}
            </p>
            <p className="mx-auto mt-6 max-w-[42ch] text-sm leading-relaxed text-muted">
              {COPY.pending}
            </p>
          </div>
        </div>

        {/* An unwritten lesson says so, but it must not be a trap: the path
            still walks forward, otherwise the road ends at the first gap. */}
        <footer className="flex shrink-0 items-center justify-center gap-3 border-t border-border/50 px-5 py-4 max-md:px-4">
          <span className="tag">{COPY.soon}</span>
          <button
            type="button"
            disabled={!hasNext}
            onClick={onNext}
            className="flex items-center gap-2 rounded-lg bg-surface px-8 py-3 text-sm font-bold text-foreground ring-1 ring-black/[0.06] transition-all hover:bg-white active:scale-[0.97] disabled:text-muted"
          >
            {COPY.next}
            <ArrowRight size={15} weight="bold" />
          </button>
        </footer>
      </section>
    );
  }

  return (
    <section className="flex h-full min-h-0 flex-col overflow-hidden bg-white">
      <header className="shrink-0 px-5 pb-2.5 pt-3.5 max-md:px-4">
        <div className="flex items-center gap-3">
          {screen === "practice" ? (
            /* The way back to the rule. Practice is a screen inside the lesson,
               not a door that locks behind you — a reader who needs the rule
               again must not have to re-open the node to get it. */
            <button
              type="button"
              onClick={() => setOnPractice(false)}
              className="inline-flex items-center gap-1.5 text-[11px] font-bold text-muted transition-colors hover:text-foreground"
            >
              <ArrowLeft size={12} weight="bold" />
              {COPY.backToText}
            </button>
          ) : (
            <span className="tag">{CHAPTERS[node.chapter].label}</span>
          )}

          {hasPractice && screen === "read" && (
            <span className="ml-auto inline-flex items-center gap-1.5 text-[11px] font-semibold text-muted">
              <ListChecks size={13} weight="bold" />
              {exercises.length} {COPY.exercises}
            </span>
          )}
        </div>
        <div className="mt-2.5 h-[3px] overflow-hidden rounded-full bg-border/60">
          <div
            ref={progressRef}
            className="h-full origin-left rounded-full bg-primary/70 transition-transform duration-500 ease-out"
            style={{ transform: "scaleX(0)" }}
          />
        </div>
      </header>

      {screen === "done" ? (
        <div className="flex min-h-0 flex-1 flex-col items-center overflow-y-auto px-8 py-4 max-md:px-4">
          <div className="gp-rise my-auto w-full max-w-[34rem] text-center">
            <span className="gp-pop relative mx-auto grid h-14 w-14 rotate-45 place-items-center rounded-[16px] bg-primary shadow-[0_10px_28px_-10px_var(--brand-glow)]">
              <span aria-hidden className="gp-burst absolute -inset-2 rounded-[20px] bg-primary/30" />
              <Icon
                size={22}
                weight={chapterEnd || last ? "fill" : "bold"}
                className="-rotate-45 text-white"
              />
            </span>
            <h2 className="mt-5 text-[1.75rem] font-bold tracking-tight text-foreground max-md:text-xl">
              {headline}
            </h2>
            <p className="mx-auto mt-2 max-w-[42ch] text-sm leading-relaxed text-muted">
              {COPY.after}
            </p>
          </div>
        </div>
      ) : (
        <>
          {/* Both panes stay mounted: unmounting the deck to go back and
              re-read would throw away a half-finished set. Inline display, not
              a utility class, so nothing can lose the specificity fight. */}
          <div
            ref={readScrollRef}
            aria-hidden={screen !== "read"}
            style={{ display: screen === "read" ? "flex" : "none" }}
            className="lesson-fade min-h-0 flex-1 flex-col overflow-y-auto px-8 py-4 max-md:px-4"
          >
            <article className="mx-auto w-full max-w-[42rem] pb-6">
              <h1 className="text-[1.75rem] font-bold tracking-tight text-foreground max-md:text-xl">
                {node.title}
              </h1>
              <p className="mt-2 text-sm leading-relaxed text-muted">{node.rule}</p>
              <hr className="my-6 border-border/60" />

              {/* Revealed beats stay. The lesson builds into the article it
                  always was, so re-reading costs a scroll and not a rewind.
                  Unrevealed ones are not mounted — a `hidden` beat is still in
                  the document, which is a screen reader and a find-on-page
                  reading straight past the curtain. (The markup for all of them
                  does ship: they are props on this client component, like every
                  other body on the board — see `path.tsx`.) */}
              {beats.slice(0, shown).map((beat, i) => (
                <div
                  key={i}
                  data-beat={i}
                  className={i > 0 ? "animate-in fade-in slide-in-from-bottom-3 duration-500" : undefined}
                >
                  {beat}
                </div>
              ))}
            </article>
          </div>

          {/* The deck owns this pane outright: it scrolls its own question
              column and pins the verdict band to the foot of it, which it can
              only do if the pane is its height to divide. */}
          <div
            aria-hidden={screen !== "practice"}
            style={{ display: screen === "practice" ? "flex" : "none" }}
            className="min-h-0 flex-1 flex-col overflow-hidden"
          >
            {hasPractice && (
              <PracticeDeck
                exercises={exercises}
                onProgress={setAnswered}
                onDone={finishPractice}
              />
            )}
          </div>
        </>
      )}

      {/* One screen, one button — and on the practice screen the deck's own
          verdict band *is* that button, so the footer stands down rather than
          sitting under it greyed out. A disabled button is still a button: it
          takes a strip of the screen, invites a click and answers it with
          nothing. The footer comes back for the receipt, where finishing the
          lesson is once again the only thing to do. */}
      {(screen !== "practice" || practised) && (
      <footer className="flex shrink-0 items-center justify-center gap-3 border-t border-border/50 px-5 py-4 max-md:px-4">
        {screen === "done" ? (
          <button
            type="button"
            disabled={last}
            onClick={onNext}
            className="gp-cheer flex items-center gap-2 rounded-lg bg-primary px-10 py-3 text-sm font-bold text-white transition-all hover:brightness-105 active:scale-[0.97] disabled:bg-surface disabled:text-muted disabled:shadow-none disabled:ring-1 disabled:ring-black/[0.06]"
          >
            {COPY.next}
            <ArrowRight size={15} weight="bold" />
          </button>
        ) : screen === "read" && !read ? (
          /* The lesson's own pace. Never disabled — it is the reading. */
          <button
            type="button"
            onClick={() => setShown((n) => Math.min(beats.length, n + 1))}
            className="flex items-center gap-2 rounded-lg bg-primary px-10 py-3 text-sm font-bold text-white transition-all hover:brightness-105 active:scale-[0.97]"
          >
            {COPY.more}
            <ArrowDown size={15} weight="bold" />
          </button>
        ) : screen === "read" && hasPractice ? (
          <button
            type="button"
            onClick={goPractice}
            className="flex items-center gap-2 rounded-lg bg-primary px-10 py-3 text-sm font-bold text-white transition-all hover:brightness-105 active:scale-[0.97]"
          >
            {COPY.toPractice}
            <ArrowRight size={15} weight="bold" />
          </button>
        ) : (
          <button
            type="button"
            onClick={(e) => seal(e.currentTarget)}
            className="flex items-center gap-2 rounded-lg bg-primary px-10 py-3 text-sm font-bold text-white transition-all hover:brightness-105 active:scale-[0.97]"
          >
            <Check size={16} weight="bold" />
            {COPY.finish}
          </button>
        )}
      </footer>
      )}
    </section>
  );
}
