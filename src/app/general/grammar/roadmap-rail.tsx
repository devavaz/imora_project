"use client";

import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { ArrowRight, Check, ListBullets, Lock, Path, X } from "@phosphor-icons/react";
import { CHAPTERS, LESSONS } from "./grammar-data";

/** Minimum a path rail needs — IELTS Curriculum and The Road both fit. */
export type PathNode = {
  id: string;
  title: string;
  glyph: string;
  chapter: string;
  rule: string;
};

/**
 * The road: a cascade of tiles, one of them live.
 *
 * Layout is computed, never measured — every tile's position comes out of the
 * constants below, and the connector line behind them is drawn from the same
 * numbers. No resize observer, and the whole path renders on the server.
 *
 * `laneX` is the zig-zag: a four-step cycle (left, centre, right, centre) puts
 * consecutive tiles corner to corner at this step height, which is what makes
 * the road read as one chain rather than a list of icons.
 */
const G = {
  node: 84,
  stepY: 60,
  laneX: [-58, 0, 58, 0],
  width: 272,
  padTop: 46,
  padBottom: 30,
  chapterGap: 48,
};

type Placed = {
  lesson: PathNode;
  index: number;
  top: number;
  dx: number;
  chapterMark: string | null;
};

function place(
  lessons: PathNode[],
  chapters: Record<string, { label: string }>,
): { items: Placed[]; height: number } {
  let y = G.padTop;
  const items = lessons.map((lesson, index) => {
    const startsChapter = index > 0 && lesson.chapter !== lessons[index - 1].chapter;
    if (startsChapter) y += G.chapterGap;
    const dx = G.laneX[index % G.laneX.length];
    const item: Placed = {
      lesson,
      index,
      top: y,
      dx,
      chapterMark: startsChapter ? (chapters[lesson.chapter]?.label ?? null) : null,
    };
    y += G.stepY;
    return item;
  });
  return { items, height: y - G.stepY + G.node + G.padBottom };
}

type State = "done" | "now" | "open" | "locked";

const TILE: Record<State, string> = {
  done: "bg-primary/10 ring-1 ring-primary/25",
  now: "bg-primary ring-1 ring-primary shadow-[0_10px_28px_-10px_var(--brand-glow)]",
  open: "bg-white ring-1 ring-black/[0.07]",
  locked: "bg-surface ring-1 ring-black/[0.05]",
};

const GLYPH: Record<State, string> = {
  done: "text-primary",
  now: "text-white",
  open: "text-foreground/75",
  locked: "text-foreground/40",
};

export default function RoadmapRail({
  doneIds,
  control,
  currentIndex,
  selectedIndex,
  onSelect,
  onStart,
  lessons = LESSONS,
  chapters = CHAPTERS,
  title = "The Road",
  extraLocked,
}: {
  doneIds: Set<string>;
  /**
   * Optional control rendered under the title — `/grammar` puts its level
   * switch here, because the thing it changes is this road. The Road passes
   * nothing and the header keeps its old shape.
   */
  control?: ReactNode;
  currentIndex: number;
  selectedIndex: number;
  onSelect: (index: number) => void;
  onStart: () => void;
  lessons?: PathNode[];
  chapters?: Record<string, { label: string }>;
  title?: string;
  /** Extra lock (e.g. Pro) on top of the sequential path lock. */
  extraLocked?: (index: number) => boolean;
}) {
  const { items, height } = useMemo(
    () => place(lessons, chapters),
    [lessons, chapters],
  );
  const [indexOpen, setIndexOpen] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);
  const liveRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const el = liveRef.current;
    const box = scrollRef.current;
    if (!el || !box) return;
    box.scrollTop = Math.max(0, el.offsetTop + G.node / 2 - box.clientHeight / 2);
  }, [currentIndex]);

  const wire = items.map((item) => ({
    x: G.width / 2 + item.dx,
    y: item.top + G.node / 2,
  }));
  const walked = wire.slice(0, Math.min(currentIndex, items.length - 1) + 1);
  /** The reader is looking at some lesson other than the one they are up to. */
  const away = selectedIndex !== currentIndex;

  const stateOf = (index: number, lesson: PathNode): State =>
    extraLocked?.(index)
      ? "locked"
      : doneIds.has(lesson.id)
        ? "done"
        : index === currentIndex
          ? "now"
          : index < currentIndex
            ? "open"
            : "locked";

  return (
    <aside className="relative flex h-full min-h-0 flex-col overflow-hidden border-border/60 bg-surface/30 max-[1119px]:border-t min-[1120px]:border-l">
      <header className="shrink-0 border-b border-border/60 bg-white px-5 pb-3 pt-3.5">
        <div className="flex items-center gap-2">
          <Path size={16} weight="duotone" className="text-primary" />
          <span className="text-sm font-bold text-foreground">{title}</span>
          <span className="tag ml-auto">
            {doneIds.size}/{lessons.length}
          </span>
        </div>
        {/* A count is a fact; a bar is a distance. The path is 23 nodes long,
            and "1/23" alone reads as "no progress" rather than "just started". */}
        <div className="mt-2.5 h-1 overflow-hidden rounded-full bg-border/70">
          <div
            className="h-full rounded-full bg-primary transition-[width] duration-500 ease-out"
            style={{ width: `${(doneIds.size / Math.max(1, lessons.length)) * 100}%` }}
          />
        </div>
        {control}
      </header>

      <div
        ref={scrollRef}
        className="gp-fade relative min-h-0 flex-1 overflow-y-auto overflow-x-hidden overscroll-contain max-[1119px]:min-h-[62dvh]"
      >
        <div className="relative mx-auto" style={{ width: G.width, height }}>
          <svg
            className="pointer-events-none absolute inset-0"
            width={G.width}
            height={height}
            viewBox={`0 0 ${G.width} ${height}`}
            fill="none"
            aria-hidden
          >
            <polyline
              points={wire.map((p) => `${p.x},${p.y}`).join(" ")}
              stroke="var(--theme-border)"
              strokeWidth={8}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <polyline
              points={walked.map((p) => `${p.x},${p.y}`).join(" ")}
              stroke="var(--color-primary)"
              strokeOpacity={0.9}
              strokeWidth={8}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>

          {items.map((item) => {
            const state = stateOf(item.index, item.lesson);
            const locked = state === "locked";
            const isSelected = item.index === selectedIndex;

            return (
              <div key={item.lesson.id}>
                {item.chapterMark && (
                  <p
                    className="absolute left-1/2 flex w-[238px] -translate-x-1/2 items-center gap-2 text-[10px] font-bold uppercase tracking-[0.16em] text-muted before:h-px before:flex-1 before:bg-border after:h-px after:flex-1 after:bg-border"
                    style={{ top: item.top - 26 }}
                  >
                    {item.chapterMark}
                  </p>
                )}

                <button
                  ref={state === "now" ? liveRef : undefined}
                  type="button"
                  disabled={locked}
                  onClick={() => onSelect(item.index)}
                  aria-current={isSelected ? "step" : undefined}
                  aria-label={`${item.index + 1}. ${item.lesson.title}${
                    locked ? " — locked" : state === "done" ? " — done" : ""
                  }`}
                  className={`gp-node group ${locked ? "cursor-default" : ""} ${
                    state === "now" ? "z-[2]" : ""
                  }`}
                  style={
                    { top: item.top, "--dx": `${item.dx}px`, "--i": item.index } as React.CSSProperties
                  }
                >
                  {/* Halo only. The floating "Next" flag used to sit here and
                      collided with the chapter rule whenever the live tile
                      opened a chapter — while saying nothing the saturated
                      green fill, the halo and the bob do not already say. */}
                  {state === "now" && (
                    <span className="gp-halo pointer-events-none absolute -inset-3 rounded-full" aria-hidden />
                  )}

                  <span
                    aria-hidden
                    className={`absolute inset-[5px] rotate-45 rounded-[13px] transition-transform duration-200 ease-out ${TILE[state]} ${
                      state === "now" ? "gp-bob" : ""
                    } ${
                      locked ? "" : "group-hover:-translate-y-[3px] group-active:translate-y-0"
                    } ${isSelected && state !== "now" ? "ring-2 ring-primary/45" : ""}`}
                  />
                  <span
                    className={`pointer-events-none absolute inset-0 grid place-items-center text-[13px] font-bold transition-transform duration-200 ease-out ${GLYPH[state]} ${
                      locked ? "" : "group-hover:-translate-y-[3px]"
                    }`}
                  >
                    {item.lesson.glyph}
                  </span>

                  {(state === "done" || locked) && (
                    <span
                      aria-hidden
                      className="absolute bottom-[3px] left-1/2 grid h-[18px] w-[18px] -translate-x-1/2 place-items-center rounded-full bg-white text-primary ring-1 ring-black/[0.06]"
                    >
                      {locked ? (
                        <Lock size={10} weight="fill" className="text-muted/60" />
                      ) : (
                        <Check size={11} weight="bold" />
                      )}
                    </span>
                  )}
                </button>
              </div>
            );
          })}
        </div>
      </div>

      {/* "Continue" means *take me back to where I left off*, so it only makes
          sense while the reader is somewhere else. On the lesson it would jump
          to — which is where the page opens — it is a button whose whole job is
          already done, and it sat beside the board's own action looking just as
          important. When it stands down the index button takes the width and
          says what it is, so the footer still reads as a footer. */}
      <footer className="flex shrink-0 gap-2 border-t border-border/60 bg-white px-5 py-4">
        <button
          type="button"
          onClick={() => setIndexOpen(true)}
          aria-label="All lessons"
          className={
            away
              ? "flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-surface text-muted ring-1 ring-black/[0.06] transition-all hover:text-foreground active:scale-[0.97]"
              : "flex h-11 flex-1 items-center justify-center gap-2 rounded-lg bg-surface text-sm font-bold text-muted ring-1 ring-black/[0.06] transition-all hover:text-foreground active:scale-[0.97]"
          }
        >
          <ListBullets size={18} weight="bold" />
          {!away && "All lessons"}
        </button>
        {away && (
          <button
            type="button"
            onClick={onStart}
            className="flex flex-1 items-center justify-center gap-2 rounded-lg bg-white px-6 py-3 text-sm font-bold text-primary ring-1 ring-primary/30 transition-all hover:bg-primary/[0.06] active:scale-[0.97]"
          >
            {doneIds.size > 0 ? "Continue" : "Start lesson"}
            <ArrowRight size={15} weight="bold" />
          </button>
        )}
      </footer>

      {indexOpen && (
        <div className="gp-rise absolute inset-0 z-10 flex flex-col bg-white" role="dialog" aria-label="All lessons">
          <header className="flex items-center gap-2 border-b border-border/60 px-5 py-3.5">
            <ListBullets size={16} weight="bold" className="text-primary" />
            <span className="text-sm font-bold text-foreground">All lessons</span>
            <button
              type="button"
              onClick={() => setIndexOpen(false)}
              aria-label="Close"
              className="ml-auto grid h-8 w-8 place-items-center rounded-lg text-muted transition-colors hover:bg-surface hover:text-foreground"
            >
              <X size={15} weight="bold" />
            </button>
          </header>
          <div className="flex-1 overflow-y-auto p-3">
            {items.map((item) => {
              const state = stateOf(item.index, item.lesson);
              const locked = state === "locked";
              return (
                <div key={item.lesson.id}>
                  {(item.index === 0 || item.chapterMark) && (
                    <p className="px-2 pb-1.5 pt-4 text-[10px] font-bold uppercase tracking-[0.16em] text-muted">
                      {chapters[item.lesson.chapter]?.label}
                    </p>
                  )}
                  <button
                    type="button"
                    disabled={locked}
                    onClick={() => {
                      onSelect(item.index);
                      setIndexOpen(false);
                    }}
                    className={`flex w-full items-center gap-3 rounded-lg px-2.5 py-2 text-left transition-colors ${
                      locked ? "cursor-default" : "hover:bg-surface"
                    } ${state === "now" ? "bg-primary/[0.07]" : ""}`}
                  >
                    <span
                      aria-hidden
                      className={`grid h-7 w-7 shrink-0 place-items-center rounded-[9px] text-[10px] font-bold ${TILE[state]} ${GLYPH[state]}`}
                    >
                      {state === "done" ? (
                        <Check size={12} weight="bold" />
                      ) : locked ? (
                        <Lock size={11} weight="fill" />
                      ) : (
                        item.index + 1
                      )}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span
                        className={`block truncate text-[13px] font-bold ${locked ? "text-muted/70" : "text-foreground"}`}
                      >
                        {item.lesson.title}
                      </span>
                      <span className="block truncate text-[11px] text-muted">{item.lesson.rule}</span>
                    </span>
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </aside>
  );
}
