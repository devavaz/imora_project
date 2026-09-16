"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  ArrowsOutLineHorizontal,
  BookOpenText,
  Brain,
  CaretLeft,
  CaretRight,
  X,
} from "@phosphor-icons/react";

const SPLIT_MIN = 28;
const SPLIT_MAX = 72;
// Reading is the main event; the check pane only needs room for one question.
const SPLIT_DEFAULT = 70;
/** Slightly black rules — the screenshot used white on dark; this is the light-theme equivalent. */
const SPLIT_RULE = "border-foreground/20";
const SPLIT_RULE_BG = "bg-foreground/20";

/**
 * The lesson reading frame.
 *
 * `article` (default) — sticky header, segment pills, 720px column. Used by
 * admission package lessons.
 *
 * `split` — full-viewport two-pane player: lesson on the left, practice on
 * the right, circular progress + jump menus in the header. Used by courses.
 *
 * Owns layout only — completion, XP, quizzes, paywalls and note-taking stay
 * with the caller.
 */

export interface LessonSegment {
  /** `null` for a lesson that can't be opened yet. */
  href: string | null;
  label: string;
  state: "todo" | "done" | "current";
}

export function LessonChrome({
  closeHref,
  prevHref,
  nextHref,
  segments,
  barClass,
  barColor,
  headerRight,
  eyebrow,
  title,
  titleAfter,
  belowArticle,
  readerScale,
  readPercent: readPercentProp,
  aside,
  asideClassName = "mx-auto max-w-[32rem]",
  asideLabel = "Mashq",
  footer,
  variant = "article",
  children,
}: {
  closeHref: string;
  prevHref?: string | null;
  nextHref?: string | null;
  segments: LessonSegment[];
  /** Fill for done/current segments as a utility class (courses skill colour). */
  barClass?: string;
  /** Fill as a raw colour, for callers whose accent isn't a Tailwind token. */
  barColor?: string;
  /** Right of the header — the XP / streak counters on courses. */
  headerRight?: ReactNode;
  /** Small meta line above the title. */
  eyebrow?: ReactNode;
  title: string;
  /**
   * Sits on the title's own line, after it — a badge that belongs to the
   * lesson rather than to the reading, like the courses provenance button.
   * Kept out of the `h1` so the heading text stays the heading.
   */
  titleAfter?: ReactNode;
  /** Sits after the article, outside it — notes on admission. */
  belowArticle?: ReactNode;
  /**
   * Text-size multiplier for the lesson itself — the reader's own choice, from
   * `useReaderScale`. `zoom` rather than a font-size cascade because the MDX
   * element map sets absolute px (`text-[15px]`, `text-lg`), which an inherited
   * size cannot move; it is also what the exam panes already do. The chrome
   * around the article deliberately does not scale: the header is not what
   * anyone is straining to read, and zooming the shell would push its locked
   * viewport column past the screen.
   */
  readerScale?: number;
  /**
   * Reading progress, when the caller knows it better than a scrollbar does.
   * A lesson revealed a beat at a time is the case: until the revealed part
   * overflows the pane there is nothing to scroll, so the internal measure
   * below reports a lesson finished the moment it opens.
   */
  readPercent?: number;
  /** Right pane in `split` — the knowledge-check quiz on courses. */
  aside?: ReactNode;
  /** Width of the `aside` content inside its pane. Defaults to a centred 32rem column (courses); pass `"w-full"` to let it fill the pane. */
  asideClassName?: string;
  /** Mobile tab label for the right pane. */
  asideLabel?: string;
  /** Rendered below the bottom rule (article) or pinned under the right pane (split). */
  footer?: ReactNode;
  variant?: "article" | "split";
  children: ReactNode;
}) {
  const [mobilePane, setMobilePane] = useState<"lesson" | "practice">("lesson");
  // Header track fills as the reading pane scrolls, so progress is live rather
  // than a step that only moves when the lesson is finished.
  const [scrolledPercent, setScrolledPercent] = useState(0);
  const readPercent = readPercentProp ?? scrolledPercent;
  const [leftPercent, setLeftPercent] = useState(SPLIT_DEFAULT);
  const [isDragging, setIsDragging] = useState(false);
  const panesRef = useRef<HTMLDivElement>(null);
  const readRef = useRef<HTMLElement>(null);

  const onRead = () => {
    const el = readRef.current;
    if (!el) return;
    const scrollable = el.scrollHeight - el.clientHeight;
    setScrolledPercent(scrollable > 8 ? Math.min(100, (el.scrollTop / scrollable) * 100) : 100);
  };

  useEffect(() => {
    if (!isDragging) return;
    const container = panesRef.current;
    if (!container) return;

    const update = (clientX: number) => {
      const rect = container.getBoundingClientRect();
      const raw = ((clientX - rect.left) / rect.width) * 100;
      setLeftPercent(Math.min(SPLIT_MAX, Math.max(SPLIT_MIN, raw)));
    };

    const onMove = (e: MouseEvent) => update(e.clientX);
    const onTouchMove = (e: TouchEvent) => {
      if (e.touches[0]) update(e.touches[0].clientX);
    };
    const stop = () => setIsDragging(false);

    document.addEventListener("mousemove", onMove);
    document.addEventListener("mouseup", stop);
    document.addEventListener("touchmove", onTouchMove, { passive: true });
    document.addEventListener("touchend", stop);
    document.body.style.cursor = "col-resize";
    document.body.style.userSelect = "none";

    return () => {
      document.removeEventListener("mousemove", onMove);
      document.removeEventListener("mouseup", stop);
      document.removeEventListener("touchmove", onTouchMove);
      document.removeEventListener("touchend", stop);
      document.body.style.cursor = "";
      document.body.style.userSelect = "";
    };
  }, [isDragging]);

  const arrow = (href: string | null | undefined, dir: "prev" | "next") => (
    <Link
      href={href ?? "#"}
      aria-disabled={!href}
      aria-label={dir === "prev" ? "Oldingi dars" : "Keyingi dars"}
      className={`flex h-8 w-8 flex-none items-center justify-center rounded-lg text-muted transition-colors hover:bg-surface hover:text-foreground ${!href ? "pointer-events-none opacity-30" : ""}`}
    >
      {dir === "prev" ? <CaretLeft size={16} weight="bold" /> : <CaretRight size={16} weight="bold" />}
    </Link>
  );

  const closeBtn = (
    <Link
      href={closeHref}
      aria-label="Darsni yopish"
      className="flex h-9 w-9 flex-none items-center justify-center rounded-lg text-foreground transition-colors hover:bg-surface"
    >
      <X size={20} />
    </Link>
  );

  if (variant === "split") {
    return (
      <div className="flex h-dvh w-screen flex-col overflow-hidden bg-background rail-escape">
        {/* Player chrome, not app chrome: close on the left, one continuous
            track in the middle, counters on the right. Nothing else — the
            lesson list lives behind the close button and the footer button
            carries you forward. */}
        <header className="grid h-14 shrink-0 grid-cols-[1fr_auto_1fr] items-center gap-3 border-b border-border/60 bg-background px-4 max-sm:px-2">
          <div className="flex min-w-0 items-center">{closeBtn}</div>

          <ProgressTrack
            percent={readPercent}
            segments={segments}
            barClass={barClass}
            barColor={barColor}
          />

          <div className="flex min-w-0 items-center justify-end gap-1.5">
            {headerRight}
          </div>
        </header>

        <div ref={panesRef} className="flex min-h-0 flex-1 flex-col overflow-hidden md:flex-row">
          <section
            ref={readRef}
            onScroll={onRead}
            className={`min-h-0 overflow-y-auto overscroll-contain px-6 py-8 max-md:flex-1 max-md:!w-full max-md:px-4 max-md:py-6 md:shrink-0 ${
              !isDragging ? "md:transition-[width] md:duration-150" : ""
            } ${mobilePane === "lesson" ? "block" : "hidden md:block"}`}
            style={{ width: `${leftPercent}%` }}
          >
            <article className="lesson-shell-enter mx-auto max-w-[42rem]">
              <div style={readerScale && readerScale !== 1 ? { zoom: readerScale } : undefined}>
                {eyebrow ? (
                  <div className="mb-2 flex flex-wrap items-center gap-x-2 gap-y-1">{eyebrow}</div>
                ) : null}
                <div className="mb-6 flex flex-wrap items-center gap-x-3 gap-y-2">
                  <h1 className="text-2xl font-semibold tracking-tight text-foreground">{title}</h1>
                  {titleAfter}
                </div>
                {children}
              </div>
              {belowArticle}
            </article>
          </section>

          <div
            role="separator"
            aria-orientation="vertical"
            aria-label="Dars va mashq panellari o'lchamini o'zgartirish"
            aria-valuenow={Math.round(leftPercent)}
            aria-valuemin={SPLIT_MIN}
            aria-valuemax={SPLIT_MAX}
            tabIndex={0}
            title="O'lchamni o'zgartirish uchun torting · qayta tiklash uchun ikki marta bosing"
            onMouseDown={(e) => {
              e.preventDefault();
              setIsDragging(true);
            }}
            onTouchStart={(e) => {
              e.preventDefault();
              setIsDragging(true);
            }}
            onDoubleClick={() => setLeftPercent(SPLIT_DEFAULT)}
            onKeyDown={(e) => {
              if (e.key === "ArrowLeft") setLeftPercent((p) => Math.max(SPLIT_MIN, p - 2));
              else if (e.key === "ArrowRight") setLeftPercent((p) => Math.min(SPLIT_MAX, p + 2));
              else if (e.key === "Home") setLeftPercent(SPLIT_MIN);
              else if (e.key === "End") setLeftPercent(SPLIT_MAX);
              else if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                setLeftPercent(SPLIT_DEFAULT);
              }
            }}
            className={`relative z-10 hidden w-px shrink-0 cursor-col-resize select-none md:block ${
              isDragging ? "bg-primary" : SPLIT_RULE_BG
            }`}
          >
            <div className="absolute inset-y-0 -left-2 -right-2" />
            <span
              aria-hidden
              className={`absolute top-1/2 left-1/2 flex h-8 w-8 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-lg border bg-background shadow-sm ${
                isDragging
                  ? "border-primary text-primary"
                  : `${SPLIT_RULE} text-muted hover:bg-surface hover:text-foreground`
              }`}
            >
              <ArrowsOutLineHorizontal size={14} weight="bold" />
            </span>
          </div>

          <section
            className={`flex min-h-0 flex-col max-md:!w-full md:shrink-0 ${
              !isDragging ? "md:transition-[width] md:duration-150" : ""
            } ${mobilePane === "practice" ? "flex max-md:flex-1" : "hidden md:flex"}`}
            style={{ width: `${100 - leftPercent}%` }}
          >
            <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-6 py-8 max-md:px-4 max-md:py-6">
              <div className={asideClassName}>{aside}</div>
            </div>
            {footer ? (
              <div className={`hidden shrink-0 items-center justify-end gap-3 border-t ${SPLIT_RULE} bg-background px-6 py-4 md:flex`}>
                {footer}
              </div>
            ) : null}
          </section>
        </div>

        <div className={`shrink-0 border-t ${SPLIT_RULE} bg-background md:hidden`}>
          {footer ? (
            <div className="flex items-center justify-end gap-3 px-4 py-3">{footer}</div>
          ) : null}
          <nav className={`flex p-2 ${footer ? `border-t ${SPLIT_RULE}` : ""}`}>
            <div className="mx-auto flex w-full max-w-sm rounded-full border border-border bg-surface p-0.5">
              <button
                type="button"
                onClick={() => setMobilePane("lesson")}
                aria-pressed={mobilePane === "lesson"}
                className={`flex flex-1 items-center justify-center gap-1.5 rounded-full px-3 py-2 text-xs font-bold transition-colors ${
                  mobilePane === "lesson" ? "bg-background text-foreground shadow-sm" : "text-muted"
                }`}
              >
                <BookOpenText size={14} weight="bold" />
                Lesson
              </button>
              <button
                type="button"
                onClick={() => setMobilePane("practice")}
                aria-pressed={mobilePane === "practice"}
                className={`flex flex-1 items-center justify-center gap-1.5 rounded-full px-3 py-2 text-xs font-bold transition-colors ${
                  mobilePane === "practice" ? "bg-background text-foreground shadow-sm" : "text-muted"
                }`}
              >
                <Brain size={14} weight="bold" />
                {asideLabel}
              </button>
            </div>
          </nav>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen w-screen bg-background rail-escape">
      <header className="sticky top-0 z-50 flex h-14 items-center gap-2 border-b border-border/50 bg-background px-4">
        {closeBtn}

        <div className="mx-1 flex flex-1 items-center justify-center gap-2 max-sm:mx-0 max-sm:gap-1">
          {arrow(prevHref, "prev")}

          <ProgressBars segments={segments} barClass={barClass} barColor={barColor} />

          {arrow(nextHref, "next")}
        </div>

        {headerRight}
      </header>

      <main className="mx-auto max-w-[720px] px-6 pb-24 pt-8 max-md:px-4 max-md:pt-6">
        <article
          className="lesson-shell-enter"
          style={readerScale && readerScale !== 1 ? { zoom: readerScale } : undefined}
        >
          {eyebrow ? (
            <div className="mb-2 flex flex-wrap items-center gap-x-2 gap-y-1">{eyebrow}</div>
          ) : null}
          <div className="mb-6 flex flex-wrap items-center gap-x-3 gap-y-2">
            <h1 className="text-2xl font-semibold tracking-tight text-foreground">{title}</h1>
            {titleAfter}
          </div>

          {children}
        </article>

        {belowArticle}

        {footer ? (
          <div className="mt-12 flex items-center justify-between gap-3 border-t border-border/50 pt-6">
            {footer}
          </div>
        ) : null}
      </main>
    </div>
  );
}

/**
 * Split-variant progress: one continuous track for the lesson you are reading,
 * then a bead per lesson still ahead of you in the course.
 *
 * The per-lesson pill row (`ProgressBars`) does not scale past a handful of
 * lessons — a 17-lesson course renders 17 slivers nobody can aim at. A single
 * track that fills as you scroll answers the only question a reader has mid-
 * lesson ("how much of this is left?"), and the beads keep the course length
 * visible without competing for space.
 */
function ProgressTrack({
  percent,
  segments,
  barClass,
  barColor,
}: {
  percent: number;
  segments: LessonSegment[];
  barClass?: string;
  barColor?: string;
}) {
  const current = segments.findIndex((seg) => seg.state === "current");
  const ahead = current === -1 ? [] : segments.slice(current + 1, current + 4);
  // A track that reads as empty at the top of a lesson looks broken, so the
  // fill keeps a visible cap's worth of width.
  const width = Math.max(percent, 2.5);

  return (
    <div className="flex items-center gap-2 max-sm:gap-1.5">
      <div className="h-2.5 w-[min(44vw,32rem)] overflow-hidden rounded-full bg-border/70 max-sm:w-[46vw]">
        <div
          className={`h-full rounded-full transition-[width] duration-200 ease-out ${barClass ?? "bg-brand-primary"}`}
          style={{ width: `${width}%`, ...(barColor ? { backgroundColor: barColor } : null) }}
        />
      </div>

      {ahead.map((seg, i) =>
        seg.href ? (
          <Link
            key={i}
            href={seg.href}
            title={seg.label}
            aria-label={`Next: ${seg.label}`}
            className="h-2.5 w-2.5 flex-none rounded-full bg-border/70 transition-colors hover:bg-border max-sm:hidden"
          />
        ) : (
          <span key={i} className="h-2.5 w-2.5 flex-none rounded-full bg-border/70 max-sm:hidden" />
        ),
      )}
    </div>
  );
}

/**
 * Lesson progress: one pill per lesson, filled once reached. Used by the
 * `article` variant (admission packages, a handful of segments each).
 */
function ProgressBars({
  segments,
  barClass,
  barColor,
}: {
  segments: LessonSegment[];
  barClass?: string;
  barColor?: string;
}) {
  return (
    <div className="flex max-w-[42vw] items-center gap-1.5 overflow-x-auto max-sm:max-w-[28vw] max-sm:gap-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
      {segments.map((seg, i) => {
        const filled = seg.state !== "todo";
        const bar = (
          <>
            <div
              className={`h-2 w-7 rounded-full transition-all duration-300 max-sm:w-4 ${
                filled ? (barClass ?? "") : "bg-border"
              } ${seg.state === "current" ? "lesson-progress-current" : ""}`}
              style={filled && barColor ? { backgroundColor: barColor } : undefined}
            />
            <span className="absolute -bottom-7 left-1/2 z-20 -translate-x-1/2 whitespace-nowrap rounded bg-foreground px-2 py-1 text-[10px] font-medium text-white opacity-0 transition-opacity group-hover:opacity-100 max-sm:hidden">
              {seg.label}
            </span>
          </>
        );

        return seg.href ? (
          <Link
            key={i}
            href={seg.href}
            aria-current={seg.state === "current" ? "step" : undefined}
            className="group relative shrink-0"
          >
            {bar}
          </Link>
        ) : (
          <span key={i} className="group relative shrink-0 opacity-60">
            {bar}
          </span>
        );
      })}
    </div>
  );
}
