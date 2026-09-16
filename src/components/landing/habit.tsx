"use client";

import React from "react";

/**
 * The habit layer — streak, XP and the Telegram nudge.
 *
 * ── Why the page needed this ───────────────────────────────────────────────
 * Everything else on this landing sells the *content*: papers, drills,
 * marking, destinations, careers. None of it addresses the thing that actually
 * decides whether a student gets the band — that they open the app on the days
 * they do not want to. The page's own feature inventory has said as much since
 * launch ("the gamification layer is what holds the months between the band
 * and the application") while showing a visitor none of it.
 *
 * It is also the most defensible block here. Papers and AI marking are claims
 * every prep centre in Tashkent can make by next week; a daily message from a
 * bot in the app the reader already has open all day is one they cannot.
 *
 * ── Where it sits ──────────────────────────────────────────────────────────
 * After the feature grid, before the testimonials. The grid says what is
 * inside, this says what makes you use it, and then a student says it worked —
 * the fourth voice in that block is a ninety-one day streak, which is this
 * section's own argument coming back in somebody else's words.
 *
 * ── The drawings ───────────────────────────────────────────────────────────
 * Each cell opens on a piece of the product drawn large and clipped by the
 * cell's own rule, exactly as a feature card's stage is — see the header of
 * feature-grid.tsx for why the clipping is the whole trick. They replaced a
 * row of icon chips, which is the decoration you reach for when you have not
 * decided what the cell is showing: a flame says "streak" and proves nothing,
 * a week strip with five days lit, one frozen and today still open says what a
 * streak *is* in this product and what happens when you miss.
 *
 * All three are DOM and SVG, not images. They are made of numbers the code
 * actually produces — the level columns are `levelThreshold`'s own gaps, the
 * reminder is the message `format-telegram.ts` really sends, down to its
 * "Good morning" and its exam countdown — so a reader who has used the app
 * recognises them and one who has not is being shown the truth.
 *
 * They animate on the same `pillars-live` class the other two sections use,
 * armed by the observer at the foot of this file.
 *
 * ── The shape ──────────────────────────────────────────────────────────────
 * One sheet — the same white card, hairline and 8px slab the feature grid and
 * the closing block are cut from — divided into three cells by hairlines, the
 * way the closing card's ledger foot is. Three mechanics that only work
 * together should be one object, not three cards with gaps between them: the
 * streak is what the reminder is for, and the XP is what the streak pays.
 *
 * Every cell closes on a `.src` line stating its own mechanic in the terms the
 * code actually implements — one problem a day (`STREAK_MIN_PROBLEMS`), a
 * freeze bridging at most two (`MAX_FREEZE_RESCUE_DAYS`), the three XP rates
 * (`session-xp.ts`, `curriculum-core.ts`). That is the rule the source line was
 * borrowed for and `landing-facts.test.ts` pins the figures: a mechanic stated
 * as a feeling is marketing, the same mechanic stated as a rule is a promise
 * somebody can hold us to.
 */

/* ── The three hues ────────────────────────────────────────────────────────
   One per stage, taken from the four Pillars already runs on (`CARD_TINT` in
   pillars.tsx: sky, sage, sand, lilac) rather than picked here — a landing
   page that invents a colour in its sixth section has five sections' worth of
   palette and a sixth thing.

   Why not all green: three drawings in one green across one card read as one
   drawing repeated, and the brand colour stops meaning anything the moment
   everything wears it. Green is kept for exactly one of the three — the
   streak, where it is doing the job green does everywhere else in the product
   (a day that is *done*) — and the other two take a hue that says something
   their subject already says. The freeze is sky because a freeze is cold, and
   it has to read as a different kind of day from an earned one, not a paler
   version of the same one. The reminder is sky because it is a chat window.
   The levels are lilac because they are the one thing here that is not a day
   at all.

   Each hue is a face (the stage ground), a mid (fills and rules) and a deep
   (ink, and the ground under white text). The deeps are the only ones that
   had to be measured: `#5b4a9c` and `#2f6296` clear 7.2:1 and 6.4:1 against
   white, so a tick or a label set on them is legible rather than nearly so. */
const HUE = {
  sage: { face: "#eff7f1", mid: "var(--green)", deep: "var(--green-deep)" },
  sky: { face: "#f1f6fc", mid: "#b0c9ea", deep: "#2f6296" },
  lilac: { face: "#f6f3fd", mid: "#c6b6ea", deep: "#5b4a9c" },
} as const;

/* ── Stage 1 · the streak ──────────────────────────────────────────────────
   A week, with the mechanic in it: five days earned, one bridged by a freeze,
   today still open. That is the whole rule drawn — one problem lights a day,
   a freeze covers a miss — and it is what an icon of a flame cannot say.

   `earned` / `frozen` / `today` / `ahead`, in the order a week is read. */
function StreakStage() {
  const week = [
    { d: "M", state: "earned" },
    { d: "T", state: "earned" },
    { d: "W", state: "frozen" },
    { d: "T", state: "earned" },
    { d: "F", state: "earned" },
    { d: "S", state: "earned" },
    { d: "S", state: "today" },
  ] as const;

  return (
    /* `justify-between`, not `center`: the reading — the number — sits at the
       top of every stage on the same line as its neighbours', and the drawing
       under it runs down to the rule. Centred, the three headers landed on
       three different heights and the row read as three loose cards. */
    <div
      className="flex h-full flex-col justify-between px-6 py-6"
      style={{ backgroundColor: HUE.sage.face }}
    >
      <div className="flex items-baseline gap-2">
        {/* Inline, not a `text-[…]` utility: `.imora-landing .fig` sets its own
            colour at two-class specificity and quietly wins against one, which
            is how this figure sat in plain ink beside a lilac one for a while
            and read as an oversight rather than a decision. */}
        <span className="fig text-[26px]" style={{ color: HUE.sage.deep }}>
          24
        </span>
        <span className="text-[12.5px] font-semibold text-neutral-600">day streak</span>
        {/* The count of freezes wears the freeze's colour, not the streak's —
            it is the thing that saves a streak, not part of one. */}
        <span
          className="ml-auto rounded-full px-2 py-0.5 text-[10.5px] font-bold"
          style={{ backgroundColor: "#e7effa", color: HUE.sky.deep }}
        >
          2 freezes
        </span>
      </div>

      <div className="flex gap-1.5">
        {week.map((day, i) => (
          <div key={i} className="flex flex-1 flex-col items-center gap-1.5">
            <span
              className="pf-pop flex h-8 w-full items-center justify-center rounded-lg text-[11px] font-bold"
              style={{ transitionDelay: `${120 + i * 70}ms` }}
              aria-hidden
            >
              {/* The three states are three different objects, not three tints
                  of one: a filled cell is a day you did the work, a freeze is
                  a day the bank paid for, and today is an outline because it
                  has not happened yet. */}
              {day.state === "earned" && (
                <span className="flex h-full w-full items-center justify-center rounded-lg bg-[var(--green)] text-white">
                  ✓
                </span>
              )}
              {day.state === "frozen" && (
                <span
                  className="flex h-full w-full items-center justify-center rounded-lg border border-dashed bg-white"
                  style={{ borderColor: HUE.sky.mid, color: HUE.sky.deep }}
                >
                  ❄
                </span>
              )}
              {day.state === "today" && (
                <span className="flex h-full w-full items-center justify-center rounded-lg border-2 border-[var(--green)] bg-white text-[var(--green-deep)]" />
              )}
            </span>
            <span className="text-[9.5px] font-semibold uppercase text-neutral-400">{day.d}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

/* ── Stage 2 · XP and levels ───────────────────────────────────────────────
   The gap to each next level, as columns — `levelThreshold`'s own first five
   gaps (50, 100, 150, 200, 300), read off the table in `lib/levels.ts` rather
   than picked to look good. That widening is why five columns in that ratio
   are the honest picture of "levels widen as you climb" and a flat progress
   bar is not. The early gaps are deliberately small: the first levels are
   meant to land inside the first session, and the drawing should say so.
   Reached levels are solid, the ones ahead are the same green laid back to a
   tint. `levels.test.ts` pins these five against the table. */
function XpStage() {
  const gaps = [50, 100, 150, 200, 300];
  const reached = 3;

  return (
    <div
      className="flex h-full flex-col justify-between px-6 py-6"
      style={{ backgroundColor: HUE.lilac.face }}
    >
      <div className="flex items-baseline gap-2">
        <span className="fig text-[26px]" style={{ color: HUE.lilac.deep }}>
          380
        </span>
        <span className="text-[12.5px] font-semibold text-neutral-600">XP · Level 4</span>
      </div>

      <div className="flex items-end gap-2" aria-hidden>
        {gaps.map((gap, i) => (
          <div key={i} className="flex flex-1 flex-col items-center gap-1.5">
            <span
              className="pf-rise w-full rounded-t-[3px]"
              /* Height off the gap itself, scaled to the tallest — no
                 hand-picked pixel heights to drift from the formula. Reached
                 levels take the deep, the ones ahead the mid: one hue, two
                 depths, so the split reads as progress through a single scale
                 rather than as two different measurements. */
              style={{
                height: `${16 + (gap / 300) * 44}px`,
                backgroundColor: i < reached ? HUE.lilac.deep : HUE.lilac.mid,
                transitionDelay: `${140 + i * 80}ms`,
              }}
            />
            <span className="text-[9.5px] font-semibold uppercase text-neutral-400">
              L{i + 2}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

/* ── Stage 3 · the reminder ────────────────────────────────────────────────
   The message the bot actually sends, not an illustration of one: the opener,
   the exam countdown and the "Today" list are `formatDailyPlanMessage`'s own
   lines (src/lib/planner/format-telegram.ts). Clipped at the cell's rule, so
   it reads as the top of a longer message — which it is. */
function ReminderStage() {
  return (
    <div
      className="flex h-full flex-col justify-end px-6 pt-6"
      style={{ backgroundColor: HUE.sky.face }}
    >
      <div className="flex items-center gap-2 pb-2">
        <span
          className="flex h-5 w-5 items-center justify-center rounded-full text-[10px] font-black text-white"
          style={{ backgroundColor: HUE.sky.deep }}
        >
          i
        </span>
        <span className="text-[11px] font-semibold text-neutral-700">Imora</span>
        <span className="text-[10.5px] tabular-nums text-neutral-400">08:00</span>
      </div>

      {/* Sits on the rule and is cut by it — the tail of the message runs on
          below the cell, which is the same "there is more of this" the feature
          stages are built on. */}
      <div
        className="pf-fade rounded-t-xl rounded-br-xl border bg-white px-3 pb-4 pt-2.5"
        style={{ borderColor: "#d8e3f4", transitionDelay: "180ms" }}
      >
        <p className="text-[11.5px] font-bold text-neutral-900">☀️ Good morning, Aziza</p>
        <p className="mt-0.5 text-[10.5px] italic text-neutral-500">🎯 34 days to exam · band 7.0</p>
        <p className="mt-2 text-[11px] font-bold text-neutral-900">📋 Today</p>
        <p className="mt-1 text-[11px] leading-[1.5] text-neutral-700">
          Reading · Matching headings
          <br />
          Listening · Section 3
        </p>
      </div>
    </div>
  );
}

/* ── The object on the cell ────────────────────────────────────────────────
   The same construction as `feature-grid.tsx`'s `StageObject`, and placed by
   the same hard-won rule: **on the body, never on the stage.** That file
   learned it the expensive way — its six renders were commissioned from the
   same briefs as its six drawings, so stacking them put a map on a map and a
   7.0 gauge under a 7.0 gauge, and the same picture twice reads as a bug
   rather than as depth. These three would land worse still: the reminder's
   object is a phone with a chat bubble and its drawing is a chat window.

   Not imported from that file. It is a near-copy, which this repo tolerates
   where the two differ in something load-bearing and would otherwise have to
   be parameterised into agreement — the same call the duplicated
   IntersectionObserver at the foot of this file makes. Here the renders are
   square 1200x1200 (the pillars canvas) against the feature grid's landscape
   1536x1024, so the intrinsic size and the `sizes` hint are both different,
   and the two sections have to be able to re-art independently.

   **It is cropped at the corner, on two edges, and that is the whole
   difference between resting and being stuck on.** A crop through only the
   right edge cuts a vertical slice out of the middle of an object, which
   reads as a rendering fault; cropped at the corner the same object reads as
   sitting on the card, which is what `feature-grid.tsx` and Pillars both do.
   The first pass here floated them mid-body against the right edge and looked
   exactly like a PNG dropped on the side of a card.

   The corner is occupied, though, which is why this needed more than a
   coordinate. A cell ends in its `.src` line, whose whole job is to state the
   mechanic as a rule somebody can hold us to, and an object resting on the
   corner hid "a freeze bridges up to" and "drill 5 xp". The line now carries
   `md:pr-[100px]`: padding is inside the border box, so the *text* wraps
   clear of the object while the *rule* still runs the full width of the cell
   — which is what keeps the three rules on one line across the row. The copy
   above is held to a measure for the same reason.

   `overflow-hidden` lives on the *cell*, not on the sheet. The three cells
   are grid children of one card, so an object hanging off cell one's right
   edge would be cropped by nothing and would land in cell two — it is the
   cell that has to do the cropping, and the crop then falls on the hairline
   between them, which is a rule the eye already reads as an edge.

   Decorative: empty alt and `aria-hidden`. The stage frame above already
   carries the cell's `role="img"` and its label. A 404 drops the object and
   the drawing stands alone, so the three can land one at a time. */
function CellObject({ src, className }: { src: string; className: string }) {
  const [failed, setFailed] = React.useState(false);
  const fail = React.useCallback(() => setFailed(true), []);
  const checkOnAttach = React.useCallback(
    (el: HTMLImageElement | null) => {
      if (el?.complete && el.naturalWidth === 0) fail();
    },
    [fail],
  );

  if (failed) return null;

  return (
    /* Pre-sized and served straight from `/public`, for the reasons the
       feature grid gives at its own `StageObject`: 384px is 3x the 122px the
       widest `artClass` draws, which takes 317KB of PNG to 22KB of WebP and
       takes the image optimizer's cold round trip out of the path. Eager and
       low-priority for the same reason too — the object is the cell, so it
       must not arrive after it. */
    // eslint-disable-next-line @next/next/no-img-element
    <img
      ref={checkOnAttach}
      src={src}
      alt=""
      aria-hidden
      width={384}
      height={384}
      loading="eager"
      fetchPriority="low"
      decoding="async"
      onError={fail}
      /* Light, for the reason the feature grid gives: these renders carry
         their own soft contact shading, and a heavier shadow reads as a
         second one stacked under the first. */
      className={`pointer-events-none absolute z-10 h-auto select-none drop-shadow-[0_10px_18px_rgba(12,23,17,0.10)] ${className}`}
    />
  );
}

const CELLS = [
  {
    stage: <StreakStage />,
    label: "A week of the streak: five days earned, one covered by a freeze, today still open",
    title: "A streak you can defend",
    body:
      "One solved problem makes the day count, so a single drill on the bus keeps it alive. Miss a day and a freeze covers it — a bad week should not cost you the month.",
    /* STREAK_MIN_PROBLEMS = 1, MAX_FREEZE_RESCUE_DAYS = 2 (src/lib/streak.ts).
       The day is the reader's own calendar day, not UTC — see local-day.ts. */
    src: "One problem a day · a freeze bridges up to two",
    artSrc: "/landing/habit/01-streak.webp",
    /* A calendar is broad and flat, so it tilts least. The ice cube is the
       part worth keeping inside the frame — it is the only thing in the
       render carrying the freeze's colour, which is the cell's whole point. */
    artClass: "-bottom-7 -right-8 w-[118px] -rotate-[3deg]",
  },
  {
    stage: <XpStage />,
    label: "The XP gap to each next level, widening as the levels climb",
    title: "XP that has to be earned",
    body:
      "A marked exam pays more a question than a self-reported drill, because only one of them can be checked. And the levels widen as you climb, so the number still means something in month three.",
    /* The exact string `landing-facts.test.ts` pins against session-xp.ts and
       curriculum-core.ts. Edit the rates there, not here. */
    src: "Exam 5 XP a correct answer · Drill 3 XP · Lesson 25 XP",
    artSrc: "/landing/habit/02-xp.webp",
    /* The shield's three discs trail off to the right, so it is pushed
       furthest out: the discs take the crop, and they are the repeated
       element rather than the identifying one. */
    artClass: "-bottom-6 -right-9 w-[122px] rotate-[3deg]",
  },
  {
    stage: <ReminderStage />,
    label: "The daily Telegram message: a greeting, the exam countdown and today's two tasks",
    title: "The nudge lands in Telegram",
    body:
      "One message a day from the bot, at the hour you pick, saying what today's route is. Not a push notification you switched off in the first week.",
    /* /api/telegram/daily, hourly cron, gated on the profile's own
       telegramReminderHour and idempotent per local day. */
    src: "One message · your hour · your day",
    artSrc: "/landing/habit/03-telegram.webp",
    /* The phone is the tallest subject and the only one read top-to-bottom,
       so it is set narrowest — at a shared width it would tower over the
       other two — and cropped least. The other two are wide objects whose
       subject survives losing a corner; this one is read down its length, and
       at the crop its neighbours take it lost the screen and the clock and
       came back as an anonymous blue shape. */
    artClass: "-bottom-4 -right-5 w-[112px] -rotate-[2deg]",
  },
] as const;

/**
 * Adds `pillars-live` the first time the section scrolls into view, which is
 * what starts the `.pf-*` transitions in globals.css.
 *
 * The class name is Pillars' rather than one of this section's own, and the
 * observer is copied rather than lifted into a shared hook, for the two
 * reasons feature-grid.tsx gives for doing exactly the same thing: the CSS is
 * written as `.pillars-live .pf-rise`, so a second name would mean a second
 * copy of every rule; and the three sections must arm independently, since one
 * shared ref would start these drawings while they are still three screens
 * below the fold.
 */
function useLiveOnView<T extends HTMLElement>() {
  const ref = React.useRef<T>(null);
  React.useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          el.classList.add("pillars-live");
          io.unobserve(el);
        }
      },
      { threshold: 0.15 },
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);
  return ref;
}

export function Habit() {
  const liveRef = useLiveOnView<HTMLElement>();

  return (
    <section ref={liveRef} className="bg-white py-16 sm:py-24">
      <div className="container-wide">
        <h2 className="mx-auto max-w-2xl text-center text-[clamp(1.7rem,3.1vw,2.35rem)] font-medium leading-[1.12] tracking-[-0.02em] text-neutral-950">
          What gets you back tomorrow
        </h2>

        {/* Same sheet, same slab — see the note over `FeatureCard` for why the
            base is a `box-shadow` and why the colour has to be this heavy.
            `md:grid-cols-3` with exactly three cells, so the row can never go
            ragged and the dividers never need a wrap rule.

            Full container width, like the feature grid above it and the
            closing card below. The page runs two widths and only two: product
            blocks take the container, and the blocks made of sentences — the
            quote and the FAQ — sit at `max-w-4xl`, which is a reading measure.
            This card began at `max-w-5xl`, and a third width between the other
            two is the kind of thing nobody can name and everybody can see. */}
        <div className="mt-10 grid overflow-hidden rounded-[26px] border border-neutral-200 bg-white shadow-[0_8px_0_#d3d6d1,0_20px_30px_-16px_rgba(12,23,17,0.22)] md:grid-cols-3">
          {CELLS.map(({ stage, label, title, body, src, artSrc, artClass }, i) => (
            <div
              key={title}
              /* `relative` + `overflow-hidden` so the object is cropped by
                 this cell rather than by the sheet — see `CellObject`. */
              className={`relative flex flex-col overflow-hidden ${
                i > 0 ? "border-t border-neutral-200 md:border-l md:border-t-0" : ""
              }`}
            >
              {/* The stage: a fixed height shared by all three, clipped, ruled
                  underneath — the feature card's construction, at cell scale.
                  The height is the one number the three drawings share and
                  everything inside is positioned against it.

                  Decorative as an image (the drawings carry no text a reader
                  needs), so the frame takes the label and the contents are
                  hidden from assistive tech: one sentence per stage instead of
                  a list of stray digits and day initials. */}
              <div
                className="relative h-[164px] overflow-hidden border-b border-neutral-200"
                role="img"
                aria-label={label}
              >
                {stage}
              </div>

              <div className="flex flex-1 flex-col p-7 sm:p-8">
                {/* `flex-1` on the copy, not `mt-auto` on the line below it:
                    the cells stack on a phone, where a column has no spare
                    height for `auto` to absorb and the source line would sit
                    straight under the last sentence with no gap at all. A
                    growing wrapper gives the same result in both directions. */}
                <div className="flex-1">
                  <h3 className="text-[18px] font-semibold leading-[1.25] tracking-[-0.015em] text-neutral-950">
                    {title}
                  </h3>
                  {/* Held to a measure so the sentence never runs under the
                      object in the corner — the art is placed against a
                      width, not against whatever the grid happens to give.
                      `feature-grid.tsx` holds its half-width card to 27ch;
                      this cell is a third of a wider sheet, so 30. */}
                  <p className="mt-2.5 max-w-[30ch] text-[15px] leading-[1.58] text-neutral-700">
                    {body}
                  </p>
                </div>

                {/* At the foot, so the three rules sit on one line across the
                    row whatever length the bodies run to — a hairline that
                    stair-steps reads as three unrelated captions rather than
                    as one rule stated three ways.

                    `flex-1` above bottom-aligns the lines; the `min-h` is what
                    aligns the hairlines *over* them. It is the tallest of the
                    three — two lines of `.src` (9.75px at 1.6) plus the rule
                    and its 20px of padding — because a one-line cell otherwise
                    hangs its rule a line below its neighbours': bottoms
                    aligned, tops not, which is the half of the problem the eye
                    actually sees. Below `md` the cells are stacked and full
                    width, where they are all one line and the floor would only
                    add air. */}
                {/* `pr` on the paragraph, not a narrower paragraph: padding
                    sits inside the border box, so the text wraps clear of the
                    object in the corner while the rule above it still spans
                    the full cell — and the three rules going on being one line
                    across the row is the thing this element was aligned for.
                    100px is the object's visible width plus air; every source
                    line still fits the two the `min-h` is cut for. */}
                <p className="src mt-6 border-t border-neutral-200 pt-5 md:min-h-[53px] md:pr-[100px]">
                  {src}
                </p>
              </div>

              <CellObject src={artSrc} className={artClass} />
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
