"use client";

import {
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type CSSProperties,
} from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import {
  ArrowRight,
  BookOpenText,
  Cards,
  Check,
  LockSimple,
  Headphones,
  MicrophoneStage,
  PencilSimpleLine,
  type Icon as PhIcon,
} from "@phosphor-icons/react";

import "./roadmap.css";
import { createDoneStore } from "@/lib/lessons/local-done";
import { MAX_CHALLENGE_DAY } from "@/lib/roadmap/days";
import { cn } from "@/lib/utils";
import { warmDayData } from "./day-data";

// One step is on screen at a time, and the landing view is the list of five.
// Each step pulls in its own heavy tree (the exam question renderer, the
// examiner room and its drill corpus, the chart renderer), so each loads when
// it is opened rather than with the page.
const DailyListeningStep = dynamic(() => import("./steps/daily-listening-step"));
const DailyReadingStep = dynamic(() => import("./steps/daily-reading-step"));
const DailySpeakingStep = dynamic(() => import("./steps/daily-speaking-step"));
const DailyWritingStep = dynamic(() => import("./steps/daily-writing-step"));
const DailyWordsStep = dynamic(() => import("./steps/daily-words-step"));

/**
 * The same five chunks, asked for while the reader is still looking at the
 * list: a tap then opens a step that is already here instead of a blank pane
 * while its code arrives. Static files, so warming all five costs nothing.
 */
function warmStepCode() {
  void import("./steps/daily-listening-step");
  void import("./steps/daily-reading-step");
  void import("./steps/daily-speaking-step");
  void import("./steps/daily-writing-step");
  void import("./steps/daily-words-step");
}

/**
 * The daily Challenge: the five steps every day holds, and a road of 7, 30
 * or 90 days or six months on the right.
 *
 * Words — the day's cards from a topic deck (`lib/roadmap/daily-words.ts`);
 * Listening — the day's drill, then a dictation of its answer lines
 * (`lib/roadmap/daily-listening.ts`); Reading — a short text, three questions,
 * where each answer was and paraphrase pairs (`lib/roadmap/daily-reading.ts`);
 * Speaking — the Speaking room, one dealt topic (`steps/daily-speaking-step.tsx`);
 * Writing — the day's Task 1 or Task 2 type, run as on its drill page
 * (`steps/daily-writing-step.tsx`).
 *
 * Days unlock in order. Today is the first day not finished (`currentDay`),
 * the days before it can be opened again, and the days after it are locked
 * until today's five steps are done — a reader who is stuck on a day stays
 * with it. Pro lifts that lock (`allDays`): any day on the road opens, and
 * "today" still marks where the reader's own run is. Progress is this
 * device's for now (`dailyDone`).
 *
 * Each card is a painted scene, so five small cards read as five different
 * places.
 */

type DailyStepId = "words" | "listening" | "reading" | "speaking" | "writing";

type DailyStep = {
  id: DailyStepId;
  title: string;
  minutes: number;
  icon: PhIcon;
  scene: string;
  /** Where the crop sits when a narrow screen trims the panorama. */
  focus?: string;
  /** Has content behind it and opens. */
  live?: boolean;
};

const DAILY_STEPS: readonly DailyStep[] = [
  {
    id: "words",
    live: true,
    title: "Words",
    minutes: 4,
    icon: Cards,
    scene: "/roadmap/power-words.webp",
  },
  {
    id: "listening",
    live: true,
    title: "Listening",
    minutes: 8,
    icon: Headphones,
    scene: "/roadmap/tune-in.webp",
  },
  {
    id: "reading",
    live: true,
    title: "Reading",
    minutes: 8,
    icon: BookOpenText,
    scene: "/roadmap/deep-read.webp",
  },
  {
    id: "speaking",
    live: true,
    title: "Speaking",
    minutes: 5,
    icon: MicrophoneStage,
    scene: "/roadmap/speak-up.webp",
  },
  {
    id: "writing",
    live: true,
    title: "Writing",
    minutes: 7,
    icon: PencilSimpleLine,
    scene: "/roadmap/write-it.webp",
  },
];

/**
 * Finished steps on this device, keyed `day-<n>/<step>`. Device-local for now:
 * the daily road is not in the account's completion map yet, so it pays no XP.
 */
const dailyDone = createDoneStore("imora:daily:v1");
const doneKey = (day: number, step: DailyStepId) => `day-${day}/${step}`;

/** A day is finished when every one of its steps is. */
const dayFinished = (done: readonly string[], day: number) =>
  DAILY_STEPS.every((s) => done.includes(doneKey(day, s.id)));

/**
 * Today: the first day not finished. Days run in order — the next one opens
 * only when all five steps of this one are done, so a reader who is stuck on a
 * day stays on it rather than skipping ahead to an easier card.
 */
function currentDay(done: readonly string[]): number {
  for (let d = 1; d <= MAX_CHALLENGE_DAY; d++) if (!dayFinished(done, d)) return d;
  return MAX_CHALLENGE_DAY;
}

const LENGTHS = [7, 30, 90, 180] as const;
type Length = (typeof LENGTHS)[number];
const lengthLabel = (l: Length) => `${l} days`;

/**
 * The road length the reader chose, on this device — a convenience, so it is
 * browser storage, read through an external store so the server render (30)
 * and the stored value reconcile without a flash of setState.
 */
const lengthStore = (() => {
  const KEY = "imora:daily:length";
  const listeners = new Set<() => void>();
  const read = (): Length => {
    try {
      const v = Number(localStorage.getItem(KEY));
      return (LENGTHS as readonly number[]).includes(v) ? (v as Length) : 30;
    } catch {
      return 30;
    }
  };
  let memory: Length | null = null;
  return {
    subscribe(fn: () => void) {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
    get: () => memory ?? read(),
    server: (): Length => 30,
    set(l: Length) {
      try {
        localStorage.setItem(KEY, String(l));
        memory = null;
      } catch {
        memory = l;
      }
      for (const fn of listeners) fn();
    },
  };
})();

/** The rail's zig-zag — the same numbers as the unit rail, so the two roads match. */
const G = {
  node: 68,
  stepY: 50,
  laneX: [-48, 0, 48, 0],
  width: 272,
  padTop: 30,
  padBottom: 30,
  weekGap: 44,
};

/**
 * How far each bar sits from the left, as a share of the free width — a
 * stack that leans, not a column. From the sketch the layout was drawn from.
 */
const STAGGER = [0.62, 0.14, 0.6, 0, 1];

/** Steps a link can open on arrival — the Listening test sends the reader back with one. */
const OPENABLE: readonly DailyStepId[] = ["words", "listening", "reading", "speaking", "writing"];

export default function DailyRoadmapPreview({
  canOpen,
  allDays,
  initialDay,
  initialOpen,
}: {
  canOpen: boolean;
  /** Pro: every day on the road opens, not only the ones already reached. */
  allDays: boolean;
  /** `?day=` — the day to land on, e.g. coming back from the Listening test. */
  initialDay?: number;
  /** `?open=` — a step to open on that day. */
  initialOpen?: string;
}) {
  const done = useSyncExternalStore(
    dailyDone.subscribe,
    dailyDone.getSnapshot,
    dailyDone.getServerSnapshot,
  );
  const length = useSyncExternalStore(lengthStore.subscribe, lengthStore.get, lengthStore.server);
  const today = currentDay(done);
  /**
   * The day on screen. Null follows today; a picked day is pinned, so
   * finishing a day's last step leaves the reader on that day with every card
   * ticked rather than dropping them into the next one unannounced.
   */
  const [picked, setPicked] = useState<number | null>(() =>
    initialDay && initialDay >= 1 ? Math.floor(initialDay) : null,
  );
  // Never past the road, and never past today unless every day is open.
  const day = Math.min(picked ?? today, allDays ? length : today, length);
  const [open, setOpen] = useState<DailyStepId | null>(() =>
    canOpen && OPENABLE.includes(initialOpen as DailyStepId) ? (initialOpen as DailyStepId) : null,
  );
  const openStep = (id: DailyStepId) => {
    setPicked(day);
    setOpen(id);
  };
  // The step the reader is most likely to tap next is the first one not
  // ticked, so its day is fetched ahead; the others are fetched when a pointer
  // or focus reaches their card (`warm`). One request up front rather than
  // four: each one is a Pro check against the database.
  const nextUp = DAILY_STEPS.find((s) => !done.includes(doneKey(day, s.id)))?.id;
  useEffect(() => {
    if (!canOpen) return;
    const id = setTimeout(() => {
      warmStepCode();
      if (nextUp && nextUp !== "speaking") warmDayData(nextUp, day);
    }, 300);
    return () => clearTimeout(id);
  }, [canOpen, day, nextUp]);
  const warm = (id: DailyStepId) => {
    if (canOpen && id !== "speaking") warmDayData(id, day);
  };
  const total = DAILY_STEPS.reduce((n, s) => n + s.minutes, 0);
  const finishedDays = Math.min(today - 1 + (dayFinished(done, today) ? 1 : 0), length);
  const roadDone = finishedDays >= length;

  return (
    <div className="pane grid h-full min-h-0 flex-1 overflow-hidden min-[1120px]:grid-cols-[minmax(0,1fr)_300px]">
      {open === "writing" ? (
        <div key={`writing-${day}`} className="min-h-0 min-w-0">
          <DailyWritingStep
            day={day}
            onComplete={() => dailyDone.markDone(doneKey(day, "writing"))}
            onBack={() => setOpen(null)}
          />
        </div>
      ) : open === "speaking" ? (
        <div key={`speaking-${day}`} className="min-h-0 min-w-0">
          <DailySpeakingStep
            onComplete={() => dailyDone.markDone(doneKey(day, "speaking"))}
            onBack={() => setOpen(null)}
          />
        </div>
      ) : open === "reading" ? (
        <div key={`reading-${day}`} className="min-h-0 min-w-0">
          <DailyReadingStep
            day={day}
            onComplete={() => dailyDone.markDone(doneKey(day, "reading"))}
            onBack={() => setOpen(null)}
          />
        </div>
      ) : open === "listening" ? (
        <div key={`listening-${day}`} className="min-h-0 min-w-0">
          <DailyListeningStep
            day={day}
            onComplete={() => dailyDone.markDone(doneKey(day, "listening"))}
            onBack={() => setOpen(null)}
          />
        </div>
      ) : open === "words" ? (
        <div key={`words-${day}`} className="min-h-0 min-w-0">
          <DailyWordsStep
            day={day}
            onComplete={() => dailyDone.markDone(doneKey(day, "words"))}
            onBack={() => setOpen(null)}
          />
        </div>
      ) : (
        <section className="min-h-0 min-w-0 overflow-y-auto">
          <div className="mx-auto flex min-h-full w-full max-w-[calc(720px+3rem)] flex-col justify-center px-6 py-10 max-md:px-4">
            <header className="rm-rise mb-6 flex flex-wrap items-end gap-x-3 gap-y-1">
              <h2 className="text-[28px] font-bold tracking-tight text-foreground">
                Day {day} Challenge
              </h2>
              <p className="pb-1 text-sm font-medium tabular-nums text-muted">
                {DAILY_STEPS.length} steps · {total} min
              </p>
              {day !== today && today <= length && (
                <button
                  type="button"
                  onClick={() => setPicked(today)}
                  className="btn-solid mb-1 ml-auto inline-flex items-center gap-1.5 px-4 text-sm font-bold"
                >
                  {day < today ? "Start" : "Back to"} Day {today} <ArrowRight size={14} weight="bold" />
                </button>
              )}
              {roadDone && <span className="tag mb-1 ml-auto">Road complete</span>}
            </header>

            <ol className="flex flex-col gap-3 [--bar:88%] sm:[--bar:70%]">
              {DAILY_STEPS.map((step, i) => (
                <StepCard
                  key={step.id}
                  step={step}
                  n={i + 1}
                  lean={STAGGER[i] ?? 0}
                  done={done.includes(doneKey(day, step.id))}
                  canOpen={canOpen}
                  onOpen={() => openStep(step.id)}
                  onIntent={() => warm(step.id)}
                />
              ))}
            </ol>
          </div>
        </section>
      )}

      <DayRail
        length={length}
        day={day}
        today={today}
        allDays={allDays}
        finished={finishedDays}
        isFinished={(d) => dayFinished(done, d)}
        onDay={(d) => {
          if (!allDays && d > today) return;
          setPicked(d);
          setOpen(null);
        }}
        onLength={lengthStore.set}
      />
    </div>
  );
}

function StepCard({
  step,
  n,
  lean,
  done,
  canOpen,
  onOpen,
  onIntent,
}: {
  step: DailyStep;
  n: number;
  lean: number;
  done: boolean;
  canOpen: boolean;
  onOpen: () => void;
  /** A pointer or focus has reached the card: the tap is probably next. */
  onIntent: () => void;
}) {
  const Icon = step.icon;
  // A live step opens for Pro and sends everyone else to pricing; the rest
  // are still pictures.
  const hit =
    "absolute inset-0 z-10 rounded-[22px] outline-none focus-visible:ring-2 focus-visible:ring-white";
  const name = `Step ${n}: ${step.title}, ${step.minutes} minutes`;
  return (
    <li
      className={cn(
        "rm-rise group relative h-[88px] w-[var(--bar)] overflow-hidden rounded-[22px] sm:h-[100px]",
        !step.live && "opacity-75",
      )}
      style={
        {
          // The bar is narrower than the column; `lean` spends the rest on its left.
          marginLeft: `calc((100% - var(--bar)) * ${lean})`,
          animationDelay: `${60 + n * 55}ms`,
          boxShadow: "0 14px 30px -16px rgba(26,26,46,0.55)",
        } as CSSProperties
      }
      aria-label={step.live ? undefined : `${name} — coming soon`}
    >
      {step.live &&
        (canOpen ? (
          <button
            type="button"
            onClick={onOpen}
            onPointerEnter={onIntent}
            onFocus={onIntent}
            className={hit}
            aria-label={done ? `${name} — done` : name}
          />
        ) : (
          <Link href="/pricing" className={hit} aria-label={`${name} — Pro`} />
        ))}
      {/* eslint-disable-next-line @next/next/no-img-element -- pre-sized WebP scenes served directly from public */}
      <img
        src={step.scene}
        alt=""
        loading="lazy"
        decoding="async"
        className="absolute inset-0 h-full w-full object-cover transition-transform duration-500 ease-out group-hover:scale-105"
        style={{ objectPosition: step.focus ?? "50% 50%" }}
      />
      {/* The tint is the picture's own colour: a blurred copy of the same
          scene fades in from the left, so the name sits on a wash that
          matches whatever art the card carries — and still will when the art
          is regenerated. The light shade under it keeps white type legible. */}
      {/* eslint-disable-next-line @next/next/no-img-element -- same file as above, already fetched */}
      <img
        src={step.scene}
        alt=""
        aria-hidden
        decoding="async"
        className="absolute inset-0 h-full w-full scale-150 object-cover blur-2xl brightness-[0.8] saturate-[1.8] [mask-image:linear-gradient(to_left,transparent_30%,black_65%)]"
        style={{ objectPosition: step.focus ?? "50% 50%" }}
      />
      <span
        aria-hidden
        className="absolute inset-y-0 left-0 w-1/2 bg-gradient-to-r from-black/30 to-transparent"
      />

      <div className="relative flex h-full items-center gap-3.5 px-4 text-white sm:px-5">
        <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-white/20 text-[14px] font-semibold tabular-nums ring-1 ring-white/30 backdrop-blur-sm">
          {n}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[19px] font-semibold leading-tight tracking-tight">
            {step.title}
          </span>
          <span className="mt-0.5 block text-[12.5px] font-medium tabular-nums text-white/80">
            {step.minutes} min{!step.live && " · Soon"}
          </span>
        </span>
        <span className="grid h-11 w-11 shrink-0 place-items-center rounded-[14px] bg-white text-foreground">
          {done ? (
            <Check size={22} weight="bold" className="text-primary" />
          ) : (
            <Icon size={22} weight="duotone" />
          )}
        </span>
      </div>
    </li>
  );
}

function DayRail({
  length,
  day,
  today,
  allDays,
  finished,
  isFinished,
  onDay,
  onLength,
}: {
  length: Length;
  /** The day on screen. */
  day: number;
  /** The first unfinished day — the furthest a reader may go without Pro. */
  today: number;
  allDays: boolean;
  finished: number;
  isFinished: (day: number) => boolean;
  onDay: (day: number) => void;
  onLength: (l: Length) => void;
}) {
  const scroller = useRef<HTMLDivElement | null>(null);
  // Six months is 180 stops: open the road where the reader is, not at Day 1.
  useEffect(() => {
    const el = scroller.current?.querySelector<HTMLElement>(`[data-day="${Math.min(today, length)}"]`);
    el?.scrollIntoView({ block: "center" });
  }, [today, length]);
  const { items, height } = useMemo(() => {
    // A week is seven days, and each new week opens with a gap and its label.
    const items = Array.from({ length }, (_, i) => {
      const week = Math.floor(i / 7);
      return {
        day: i + 1,
        top: G.padTop + i * G.stepY + week * G.weekGap,
        dx: G.laneX[i % G.laneX.length],
        weekMark: i > 0 && i % 7 === 0 ? `Week ${week + 1}` : null,
      };
    });
    return {
      items,
      height: items[items.length - 1].top + G.node + G.padBottom,
    };
  }, [length]);

  const wire = items
    .map((it) => `${G.width / 2 + it.dx},${it.top + G.node / 2}`)
    .join(" ");

  return (
    <aside className="relative flex h-full min-h-0 flex-col overflow-hidden border-border/60 bg-surface/30 max-[1119px]:border-t min-[1120px]:border-l">
      <header className="shrink-0 border-b border-border/60 bg-white px-5 pb-3.5 pt-3.5">
        <div className="flex items-center gap-2">
          <span className="text-sm font-bold text-foreground">
            {length}-day road
          </span>
          <span className="tag ml-auto">
            {finished}/{length}
          </span>
        </div>
        <div
          role="radiogroup"
          aria-label="Road length"
          className="mt-3 grid grid-cols-4 gap-1 rounded-xl bg-surface p-1"
        >
          {LENGTHS.map((l) => (
            <button
              key={l}
              type="button"
              role="radio"
              aria-checked={l === length}
              onClick={() => onLength(l)}
              className={cn(
                "h-8 rounded-lg text-[12px] font-semibold tabular-nums transition-colors",
                l === length
                  ? "bg-white text-foreground shadow-sm ring-1 ring-black/[0.06]"
                  : "text-muted hover:text-foreground",
              )}
            >
              {lengthLabel(l)}
            </button>
          ))}
        </div>
      </header>

      <div ref={scroller} className="gp-fade relative min-h-0 flex-1 overflow-y-auto overflow-x-hidden overscroll-contain max-[1119px]:max-h-[62dvh]">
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
              points={wire}
              stroke="var(--theme-border)"
              strokeWidth={8}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>

          <ol>
            {items.map((it) => {
              const now = it.day === day;
              const done = isFinished(it.day);
              const locked = !allDays && it.day > today;
              return (
                <li key={`${length}-${it.day}`}>
                  {it.weekMark && (
                    <p
                      className="absolute left-1/2 flex w-[238px] -translate-x-1/2 items-center gap-2 text-[10px] font-bold uppercase tracking-[0.16em] text-muted before:h-px before:flex-1 before:bg-border after:h-px after:flex-1 after:bg-border"
                      style={{ top: it.top - 24 }}
                    >
                      {it.weekMark}
                    </p>
                  )}
                  <button
                    type="button"
                    data-day={it.day}
                    disabled={locked}
                    onClick={() => onDay(it.day)}
                    className={cn("gp-node group", locked && "cursor-not-allowed")}
                    aria-current={now ? "step" : undefined}
                    aria-label={`Day ${it.day}${done ? " — done" : locked ? " — locked until the day before is finished" : ""}`}
                    style={
                      {
                        top: it.top,
                        "--dx": `${it.dx}px`,
                        "--i": it.day - 1,
                      } as CSSProperties
                    }
                  >
                    {now && (
                      <span
                        className="gp-halo pointer-events-none absolute -inset-3 rounded-full"
                        aria-hidden
                      />
                    )}
                    <span
                      aria-hidden
                      className={cn(
                        "absolute inset-[5px] rotate-45 rounded-[11px] transition-transform duration-200 ease-out",
                        !locked && "group-hover:-translate-y-[3px] group-active:translate-y-0",
                        now
                          ? "gp-bob bg-primary ring-1 ring-primary shadow-[0_10px_28px_-10px_var(--brand-glow)]"
                          : done
                            ? "bg-primary/10 ring-1 ring-primary/25"
                            : locked
                              ? "bg-surface ring-1 ring-black/[0.04]"
                              : "bg-white ring-1 ring-black/[0.06]",
                      )}
                    />
                    <span
                      aria-hidden
                      className={cn(
                        "pointer-events-none absolute inset-0 grid place-items-center text-[18px] font-bold tabular-nums transition-transform duration-200 ease-out",
                        !locked && "group-hover:-translate-y-[3px]",
                        now
                          ? "gp-bob text-white"
                          : done
                            ? "text-primary"
                            : locked
                              ? "text-foreground/25"
                              : "text-foreground/45",
                      )}
                    >
                      {locked && it.day === today + 1 ? <LockSimple size={16} weight="bold" /> : it.day}
                    </span>
                  </button>
                </li>
              );
            })}
          </ol>
        </div>
      </div>
    </aside>
  );
}
