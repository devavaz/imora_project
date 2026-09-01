"use client";

import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import {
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
 * A node with no body keeps the centred placeholder, so an unwritten lesson
 * still looks like part of the path rather than a broken page.
 *
 * `body` arrives already compiled: the server page renders the MDX and hands
 * the ReactNode down (see page.tsx). This component never touches MDX itself —
 * it is a client component and the renderer is server-only.
 *
 * The finish beat has three sizes — a lesson, the last lesson of a chapter, the
 * last lesson of the path — so the road has landmarks and not just twenty-three
 * identical pats on the head. Nothing loops; the board settles.
 *
 * State resets by remount — the parent keys this component on `node.id`.
 */

/** Uzbek apostrophes are data, not JSX text — keeps them out of the markup. */
const COPY = {
  pending:
    "Bu dars yozilmoqda. Yo'l shu yerda turadi, shunda butun kursning shaklini oldindan ko'rib turasiz.",
  readOn: "Avval darsni oxirigacha o'qing",
  practiceOn: "Avval mashqni yeching",
  toPractice: "Mashqqa o'tish",
  backToText: "Dars matni",
  finish: "Darsni tugatish",
  next: "Keyingi dars",
  soon: "Tez orada",
  lessonDone: "Dars tugadi",
  chapterDone: "Bosqich tugadi",
  pathDone: "Yo'l tugadi",
  after: "Endi shu qoidani bugun yozadigan har qanday matningizda ongli ravishda ishlating.",
  exercises: "mashq",
};

type Screen = "read" | "practice" | "done";

export default function GrammarStage({
  node,
  body,
  exercises,
  hasNext,
  chapterEnd,
  onFinish,
  onNext,
}: {
  node: CurriculumNode;
  body: ReactNode | null;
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
  const practiceScrollRef = useRef<HTMLDivElement>(null);
  const endRef = useRef<HTMLSpanElement>(null);
  const progressRef = useRef<HTMLDivElement>(null);

  const hasPractice = exercises.length > 0;
  const [read, setRead] = useState(false);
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
   * Deliberately not React state: the reading half fires on every scroll frame
   * over a whole compiled MDX tree, and re-rendering that to move a 3px bar is
   * the difference between a smooth pane and a janky one.
   */
  const paintRatio = useCallback((ratio: number) => {
    const bar = progressRef.current;
    if (bar) bar.style.transform = `scaleX(${Math.max(0, Math.min(1, ratio))})`;
  }, []);

  const paintReading = useCallback(() => {
    const box = readScrollRef.current;
    if (!box) return;
    const scrollable = box.scrollHeight - box.clientHeight;
    const ratio = scrollable > 8 ? Math.min(1, box.scrollTop / scrollable) : 1;
    paintRatio(hasPractice ? ratio / 2 : ratio);
  }, [hasPractice, paintRatio]);

  useEffect(() => {
    paintReading();
  }, [paintReading, body]);

  // "Read" means the foot of the article came into view. Watching a sentinel
  // beats scroll arithmetic: it survives images and MDX blocks that settle
  // late, and a body too short to scroll reports as visible on mount, so a
  // one-screen lesson never holds the button hostage.
  useEffect(() => {
    const end = endRef.current;
    const root = readScrollRef.current;
    if (!end || !root) return;
    const io = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) setRead(true);
      },
      { root, rootMargin: "0px 0px 24px 0px" },
    );
    io.observe(end);
    return () => io.disconnect();
  }, []);

  const goPractice = () => {
    setOnPractice(true);
    paintRatio(0.5);
    practiceScrollRef.current?.scrollTo({ top: 0 });
  };

  const finishPractice = useCallback(
    (results: ExerciseResult[]) => {
      setPractised(true);
      setFlawless(isFlawless(results));
      paintRatio(1);
    },
    [paintRatio],
  );

  const seal = (source: HTMLElement) => {
    if (sealed) return;
    setSealed(true);
    paintRatio(1);
    onFinish(source, { flawless });
  };

  const last = !hasNext;
  const Icon = last ? Trophy : chapterEnd ? SealCheck : Check;
  const headline = last
    ? COPY.pathDone
    : chapterEnd
      ? `${COPY.chapterDone} — ${CHAPTERS[node.chapter].label}`
      : COPY.lessonDone;

  if (!body) {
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
              onClick={() => {
                setOnPractice(false);
                paintReading();
              }}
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
            onScroll={paintReading}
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
              {body}
              <span ref={endRef} aria-hidden className="block h-px" />
            </article>
          </div>

          <div
            ref={practiceScrollRef}
            aria-hidden={screen !== "practice"}
            style={{ display: screen === "practice" ? "flex" : "none" }}
            className="min-h-0 flex-1 flex-col overflow-y-auto px-8 py-6 max-md:px-4"
          >
            <div className="mx-auto my-auto w-full max-w-[42rem]">
              {hasPractice && (
                <PracticeDeck variant="page" exercises={exercises} onDone={finishPractice} />
              )}
            </div>
          </div>
        </>
      )}

      {/* One screen, one button. The disabled state needs no caption because
          the screen it sits under is the caption. */}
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
        ) : screen === "read" && hasPractice ? (
          <button
            type="button"
            disabled={!read}
            onClick={goPractice}
            title={read ? undefined : COPY.readOn}
            aria-label={read ? undefined : `${COPY.toPractice} — ${COPY.readOn}`}
            className="flex items-center gap-2 rounded-lg bg-primary px-10 py-3 text-sm font-bold text-white transition-all hover:brightness-105 active:scale-[0.97] disabled:bg-surface disabled:text-muted disabled:ring-1 disabled:ring-black/[0.06]"
          >
            {COPY.toPractice}
            <ArrowRight size={15} weight="bold" />
          </button>
        ) : (
          <button
            type="button"
            disabled={screen === "read" ? !read : !practised}
            onClick={(e) => seal(e.currentTarget)}
            title={
              screen === "read"
                ? read
                  ? undefined
                  : COPY.readOn
                : practised
                  ? undefined
                  : COPY.practiceOn
            }
            className="flex items-center gap-2 rounded-lg bg-primary px-10 py-3 text-sm font-bold text-white transition-all hover:brightness-105 active:scale-[0.97] disabled:bg-surface disabled:text-muted disabled:ring-1 disabled:ring-black/[0.06]"
          >
            <Check size={16} weight="bold" />
            {COPY.finish}
          </button>
        )}
      </footer>
    </section>
  );
}
