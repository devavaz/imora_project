"use client";

import React from "react";
import Link from "next/link";
import {
  ListeningPanel,
  MarkingPanel,
  PlanPanel,
  ReadingPanel,
  StreakPanel,
} from "@/components/landing/showcase-panels";
import { Illustration, type IllustrationName } from "@/components/landing/illustration";

/**
 * The prep half of the product as one tabbed panel rather than five stacked
 * rows.
 *
 * ── Why this exists ────────────────────────────────────────────────────────
 * The five prep feature rows each prove one capability and each costs a full
 * screen of scroll to do it. Stacked, the fifth is read by almost nobody. Tabs
 * put all five one click apart and let the reader choose the order.
 *
 * The panels live in `showcase-panels.tsx`: purpose-drawn for this canvas
 * rather than borrowed from the feature rows, which were sized for a 416px
 * card and read as thumbnails here. The spot art *is* shared — the `slot` names
 * are the same `row-*` slots the rows use, so one Imo render serves both.
 *
 * ── The anatomy, and why each piece is sized the way it is ─────────────────
 * Modelled on the reference this section was designed against:
 *
 *   heading            large, centred, plain black — the only neutral element
 *   tab pills          centred; active is solid black, the rest near-white
 *   panel              full container width, 28px radius, no border, tinted
 *     left  (~1.15fr)  the product UI, enlarged — it is the evidence
 *     right (~1fr)     heading in the panel's own deep hue, body, CTA in it too
 *     corner           Imo, anchored bottom-right
 *   arrows             black discs straddling the panel's left and right edges
 *   dots               below; the active one stretches to a pill
 *
 * The single thing that makes five slides feel like five products rather than
 * one page with a filter is that **the tint and the deep hue change together**:
 * panel wash, heading and CTA fill are three values of one colour. Adding a
 * slide means adding both, not just a background.
 *
 * ── No autoplay ────────────────────────────────────────────────────────────
 * The reference advances on a timer, and its active pill carries a spinner to
 * say so. Ours does not: a panel that moves under someone mid-sentence is
 * hostile, and a reader who wanted the previous slide then has to hunt for it.
 * The pill keeps a static arc glyph — it marks the active tab, it does not
 * claim a countdown that is not running.
 *
 * ── Imo's size ─────────────────────────────────────────────────────────────
 * `MASCOT-PROMPTS.md` says the mascot is spot art on the landing page and never
 * the largest element in a section. At 300px against a ~480px tile the product
 * UI still wins the panel, but this is knowingly at the top of that budget —
 * matching the reference rather than the brief.
 *
 * Imo is anchored *to* the corner rather than bled past it. The renders are
 * trimmed to their own edges, so a bleed would cut feet and props off a
 * full-figure pose that was never drawn to be cropped.
 */

type Slide = {
  /** Tab label — short enough that five fit on one line at 1200px. */
  tab: string;
  title: string;
  body: string;
  href: string;
  cta: string;
  /** Panel wash. */
  tint: string;
  /** Deep shade of the same hue — heading and CTA fill both take it. */
  deep: string;
  /** Spot-art slot, shared with the feature row so one render serves both. */
  slot: IllustrationName;
  art: React.ReactNode;
};

/**
 * Hues descend from the module tokens in globals.css (reading blue, listening
 * violet, writing coral, drill amber) so a slide's colour means the same thing
 * here as it does inside the app.
 *
 * `tint` is a good deal more saturated than the pale washes used elsewhere on
 * this page. At panel scale a near-white tint reads as an off-white rectangle
 * rather than as a colour, and the whole point of the tab strip is that each
 * slide announces itself. `deep` clears 4.5:1 on its own tint — the heading is
 * real text, not decoration.
 */
const SLIDES: Slide[] = [
  {
    tab: "Marking",
    title: "A band score, with the reasons",
    body: "Write an essay or record a speaking answer. Every one of the four official criteria comes back with its own band — and the exact phrases holding you down, rewritten so you can see the difference.",
    href: "/tests",
    cta: "See how marking works",
    tint: "#fbdcd9",
    deep: "#9e332c",
    slot: "row-band-score",
    art: <MarkingPanel />,
  },
  {
    tab: "Reading",
    title: "Every answer traces back to a line",
    body: "Real Cambridge papers, on the screen you’ll sit the exam on. Get one wrong and we highlight the sentence that settles it and say why — so you learn the trap, not the letter you missed.",
    href: "/tests",
    cta: "Open a real paper",
    tint: "#d8e8f8",
    deep: "#1b5182",
    slot: "row-reading-trace",
    art: <ReadingPanel />,
  },
  {
    tab: "Listening",
    title: "Nothing goes by too fast",
    body: "Cambridge and BBC audio with the transcript lighting up word by word as it plays. Replay any line, slow it down, and see the exact second the answer went past you.",
    href: "/podcast",
    cta: "Open the Podcast Room",
    tint: "#e8dffb",
    deep: "#5a34a3",
    slot: "row-listening",
    art: <ListeningPanel />,
  },
  {
    tab: "Study plan",
    title: "A plan that moves when you do",
    body: "Give us a test date and a target band. Every morning you get one route, cut from the skills you’re furthest behind on — and the day you miss, tomorrow is rebuilt around it.",
    href: "/planner",
    cta: "Build your plan",
    tint: "#fbe8c8",
    deep: "#8a5510",
    slot: "row-planner",
    art: <PlanPanel />,
  },
  {
    tab: "Streak",
    title: "The hard part is showing up daily",
    body: "So we made that the game. Correct answers pay XP, each day you practise extends the streak, and levels mark the distance covered. A band 7 is about three months of showing up.",
    href: "/progress",
    cta: "See how progress works",
    tint: "#d8f0e2",
    deep: "#0a6b38",
    slot: "row-streak",
    art: <StreakPanel />,
  },
];

/** The arc on the active pill. Static: nothing is counting down. */
function ActiveMark() {
  return (
    <svg viewBox="0 0 16 16" className="h-3.5 w-3.5 shrink-0" aria-hidden fill="none">
      <path
        d="M8 1.6a6.4 6.4 0 1 0 6.4 6.4"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
      />
    </svg>
  );
}

function Chevron({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden fill="none">
      <path
        d="M9 5l7 7-7 7"
        stroke="currentColor"
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

/** Black disc straddling the panel edge. Hidden below lg, where the dots and a
    swipe of the tab strip are the whole control surface. */
function Arrow({ dir, onClick }: { dir: "prev" | "next"; onClick: () => void }) {
  const next = dir === "next";
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={next ? "Next" : "Previous"}
      className={`absolute top-1/2 z-30 hidden h-14 w-14 -translate-y-1/2 items-center justify-center rounded-full bg-neutral-950 text-white shadow-[0_10px_30px_-8px_rgba(12,23,17,0.45)] transition hover:bg-neutral-800 active:scale-95 lg:flex ${
        next ? "-right-7" : "-left-7"
      }`}
    >
      <Chevron className={`h-5 w-5 ${next ? "" : "rotate-180"}`} />
    </button>
  );
}

export function Showcase() {
  const [i, setI] = React.useState(0);
  const slide = SLIDES[i];
  const tabRefs = React.useRef<(HTMLButtonElement | null)[]>([]);

  const go = React.useCallback(
    (n: number) => setI((n + SLIDES.length) % SLIDES.length),
    []
  );

  /*
    Arrow keys move between tabs, which the tablist pattern requires — a strip
    that takes one Tab stop and then needs a click is a tablist in markup only.
    Focus follows selection, matching how the pointer behaves.
  */
  const onTabKey = (e: React.KeyboardEvent) => {
    const delta = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
    if (!delta) return;
    e.preventDefault();
    const n = (i + delta + SLIDES.length) % SLIDES.length;
    setI(n);
    tabRefs.current[n]?.focus();
  };

  return (
    <section id="what-you-practise-on" className="scroll-mt-16 bg-white pt-24 sm:pt-32">
      <div className="container-wide">
        {/* Tab strip. Scrolls rather than wraps on a phone — five pills on two
            ragged lines read as a broken menu; one line that slides does not. */}
        <div
          role="tablist"
          aria-label="What you practise on"
          onKeyDown={onTabKey}
          className="flex snap-x gap-2 overflow-x-auto pb-2 max-sm:-mx-6 max-sm:px-6 sm:justify-center sm:gap-2.5 sm:overflow-visible sm:pb-0"
        >
          {SLIDES.map((s, n) => {
            const on = n === i;
            return (
              <button
                key={s.tab}
                ref={(el) => {
                  tabRefs.current[n] = el;
                }}
                role="tab"
                type="button"
                id={`showcase-tab-${n}`}
                aria-selected={on}
                aria-controls="showcase-panel"
                tabIndex={on ? 0 : -1}
                onClick={() => setI(n)}
                className={`flex shrink-0 snap-start items-center gap-2 whitespace-nowrap rounded-full px-5 py-3 text-[15.5px] font-medium transition-colors sm:px-6 ${
                  on
                    ? "bg-neutral-950 text-white"
                    : "bg-neutral-100 text-neutral-500 hover:bg-neutral-200/70 hover:text-neutral-700"
                }`}
              >
                {on && <ActiveMark />}
                {s.tab}
              </button>
            );
          })}
        </div>

        <div className="relative mt-7 sm:mt-9">
          <Arrow dir="prev" onClick={() => go(i - 1)} />
          <Arrow dir="next" onClick={() => go(i + 1)} />

          {/*
            One panel, re-tinted per slide. Keyed on the tab so React swaps the
            subtree outright — the tiles animate their bars on mount, and
            reusing the instance would leave the incoming chart already at rest.
          */}
          <div
            key={slide.tab}
            role="tabpanel"
            id="showcase-panel"
            aria-labelledby={`showcase-tab-${i}`}
            style={{ backgroundColor: slide.tint }}
            className="relative isolate overflow-hidden rounded-[28px] px-6 py-10 sm:px-10 sm:py-12 lg:px-14 lg:py-14"
          >
            <div className="grid items-center gap-10 lg:grid-cols-[1.15fr_1fr] lg:gap-14">
              {/* The evidence. Drawn for this canvas rather than borrowed from
                  the feature row — see the header of showcase-panels.tsx for
                  why the row tiles read as thumbnails at this size. */}
              <div className="flex justify-center lg:justify-start">{slide.art}</div>

              {/* Copy column. The bottom padding is Imo's clearance, not
                  decoration: he is absolutely positioned on the panel and runs
                  ~240px tall, so without it the CTA sits underneath him. It
                  starts at `sm`, which is the same breakpoint that reveals
                  him — below that he is hidden and the space would be a hole. */}
              <div className="sm:pb-32 lg:pb-40">
                <h3
                  style={{ color: slide.deep }}
                  className="text-[clamp(1.6rem,3vw,2.4rem)] font-medium leading-[1.12] tracking-[-0.025em]"
                >
                  {slide.title}
                </h3>
                <p className="mt-5 max-w-[38ch] text-[16.5px] leading-[1.6] text-neutral-600">
                  {slide.body}
                </p>

                <Link
                  href={slide.href}
                  style={{ backgroundColor: slide.deep }}
                  className="mt-8 inline-flex items-center gap-2 rounded-full px-6 py-3.5 text-[15.5px] font-semibold text-white transition-opacity hover:opacity-90"
                >
                  {slide.cta}
                  <Chevron className="h-4 w-4" />
                </Link>
              </div>
            </div>

            {/* Imo owns the bottom-right corner. `Illustration` draws nothing
                when a file is missing, so a slot can be empty without opening a
                hole in the layout. */}
            <div className="pointer-events-none absolute bottom-0 right-0 z-10 hidden h-[200px] w-[240px] sm:block lg:h-[240px] lg:w-[300px]">
              <Illustration name={slide.slot} alt="" className="object-bottom" loading="eager" />
            </div>
          </div>

          <div className="mt-7 flex justify-center gap-2.5">
            {SLIDES.map((s, n) => (
              <button
                key={s.tab}
                type="button"
                onClick={() => setI(n)}
                aria-label={`Show ${s.tab}`}
                aria-current={n === i}
                className={`h-2.5 rounded-full transition-all ${
                  n === i ? "w-9 bg-neutral-900" : "w-2.5 bg-neutral-300 hover:bg-neutral-400"
                }`}
              />
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
