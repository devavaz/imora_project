"use client";

import React from "react";
import Image from "next/image";
import Link from "next/link";

/**
 * "A look inside" — the product's own screens, framed, between the four
 * Pillars cards and the feature grid.
 *
 * ── Why the page needs this ────────────────────────────────────────────────
 * Everything above this block is an *argument* (four tinted cards saying what
 * the platform covers) and everything below it is a *claim about capability*
 * (six white sheets naming an area each). Neither shows the thing. Almost all
 * of this product sits behind a login — the exam player, the dashboard, the
 * planner — so a visitor deciding whether to sign up has, until now, never
 * seen a pixel of what they would be signing into. That is what a screenshot
 * does and nothing else on the page can: it is evidence, not description.
 *
 * ── Why it does not look like either neighbour ─────────────────────────────
 * A third grid of cards between two grids of cards reads as the first one
 * continuing — the mistake `feature-grid.tsx` documents in its own header. So
 * this section is **one row of small pictures the reader drags**, the way a
 * contact sheet is pushed across a desk: no card body, no copy inside the
 * frame, no tint behind the words, nothing raised but the frames themselves.
 * A row that runs off the right edge of the window also does something no
 * grid can — it says there is more of this product than fits on the screen,
 * which is the section's argument stated by its own shape.
 * It is on white, like both neighbours — it spent a day on the app's own
 * `#f1f2ed` and the band read as a third strip of paper glued between two
 * others; the separation is spacing now, which is the quieter way to get it
 * and the only one that leaves the page a single ground.
 *
 * **Small is the design, not a compromise.** A full-width hero screenshot
 * makes the page stop and demand to be studied, and at that size a reader
 * starts reading the drawing instead of the argument; the first cut of this
 * section did exactly that and became the page's centre of gravity three
 * inches after the part that is meant to be. At ~320px a shot is a
 * *reference* — enough to see the shape of the product and recognise it
 * later — and it is also what lets there be six of them instead of one.
 *
 * ── The motion ─────────────────────────────────────────────────────────────
 * Two kinds, and they answer to different things. The row itself moves only
 * when the reader moves it — drag, arrows or arrow keys, never on a timer
 * (see the note above `useFilmstrip`). What plays on its own is the arrival:
 * each frame rises and fades in on the section's one observer (`pf-lift`,
 * 80ms apart), and then **each drawing plays its own screen's one moment**:
 * the exam's answer writes itself into the box and its navigator fills left
 * to right, the dashboard's week grows off its baseline, the planner ticks
 * today's tasks, the major map's clusters pop out in turn, the career map
 * *draws its route* and lands the pin at the end of it, the review card
 * arrives with its four ratings.
 *
 * That is the whole trick, and it is why a still frame is worth animating at
 * all: a screenshot shows what a product looks like, and a screenshot that
 * completes itself shows what it *does*. All of it is the existing `.pf-*`
 * family from globals.css — the same states Pillars and the feature grid
 * animate their diagrams with — driven by inline `transition-delay`s, so
 * there is no new animation system here and one `prefers-reduced-motion`
 * block already covers every piece of it.
 *
 * The frame's edge *is* borrowed, on purpose: the same hairline and the same
 * slab the feature cards use, at the smaller radius and depth this size asks
 * for. A page whose every raised surface is built the same way reads as
 * designed; one where each section invents its own edge reads as assembled.
 *
 * ── Placeholders that are not grey boxes ───────────────────────────────────
 * No capture has been taken yet, so every frame draws a **skeleton of the
 * screen it stands for** — the real rail colour, a top bar, and the shape of
 * that page's content. This is the pattern `news/phone-mockup.tsx` already
 * uses and the reasoning is the same: a flat grey rectangle says "image
 * failed to load", a drawn rail and a ruled document say "this screen exists
 * and looks like this". They are inline SVG on a viewBox rather than divs, so
 * a frame can be resized — as this section already has been once — without
 * anything inside it being re-measured, the same argument `pillars.tsx` makes
 * for its art, with the same bonus: an SVG cannot 404.
 *
 * Shipping it is one field. Drop a capture in `public/landing/screens/` and
 * name it in `src` below; nothing else here changes. A file that goes missing
 * later falls back to its skeleton rather than to an empty box (`next/image`
 * has no missing-file behaviour of its own — see `StageObject` in
 * feature-grid.tsx, which catches it the same two ways).
 *
 * Until then each frame carries a small "Preview" chip, the same honesty the
 * `PLACEHOLDER` flag buys `testimonials.tsx`. It renders only while the
 * skeleton is showing, so setting `src` retires it without anyone
 * remembering to.
 *
 * ── No counts in here ──────────────────────────────────────────────────────
 * Deliberately. Every figure printed on a marketing surface has to be pinned
 * against the data it counts in `landing-facts.test.ts`, and this section's
 * job is to show rather than to quantify — Pillars three inches up already
 * owns the scope numbers. The file is listed in that test's `ALL` anyway, so
 * a count added here later is scanned like every other surface rather than
 * discovered stale.
 */

/* ── Tints ─────────────────────────────────────────────────────────────────
   Pillars' four, plus two mixed to the same recipe, so a screen's accent is a
   colour the reader met one section earlier rather than six new hues
   introduced on a wall of screenshots. `wash` is the solid body inside a
   drawing, `accent` its lines and details — the same two-material rule the
   Pillars illustrations are built from, plus the brand green for whatever a
   screen has marked done.

   One tint per screen and no repeats: six frames of the same size, in the
   same chrome, with the same rail down the left are told apart by colour
   before they are told apart by content, and two sharing a hue read as the
   same screen twice. */
const TINTS = {
  sky: { wash: "#c3d8f1", accent: "#4f7fc2" },
  sage: { wash: "#c1e1d0", accent: "#4a9b70" },
  amber: { wash: "#f0dcaf", accent: "#bd8a2c" },
  coral: { wash: "#f4cbba", accent: "#d97a52" },
  lilac: { wash: "#d9caf2", accent: "#8467c9" },
  teal: { wash: "#c2e0e5", accent: "#3f8d9a" },
} as const;

type Tint = (typeof TINTS)[keyof typeof TINTS];

type Shape = "exam" | "board" | "plan" | "majors" | "map" | "vocab";

/**
 * Adds a motion class only when the section's reveal is armed.
 *
 * Every `.pf-*` state *hides* what it is about to animate, so a drawing built
 * out of them renders as a half-empty screen if the observer never runs. The
 * frames themselves already take that precaution (`armed` in
 * `useLiveOnView`); the parts inside them take it through this.
 */
type Motion = (cls: string) => string;

type Shot = {
  /** Caption text, and the name of the thing being shown. */
  label: string;
  /** One line under it. No counts — see the header. */
  caption: string;
  /** Where the caption links — the screen's own route. Most are behind the
   *  login and land on `AuthGate`'s sign-in modal, which is the same door the
   *  page's CTA opens. */
  href: string;
  /** What the address bar prints. Kept next to `href` so the two agree. */
  route: string;
  shape: Shape;
  tint: keyof typeof TINTS;
  /** A real capture, once one exists. Undefined draws the skeleton. */
  src?: string;
  /** Describes the screen for a reader who cannot see it. Written for the
   *  real capture, because it is true of the skeleton too — both show the
   *  same screen. */
  alt: string;
};

/**
 * Six screens, in the order a reader would meet them.
 *
 * Which six is an argument rather than a sample. **Four of them are screens
 * the feature grid below does not draw** — the dashboard, the plan, the major
 * map and the word review — because that grid already stages the exam player,
 * the drills, the marking, the grammar road, the admission centre and the
 * career map, and a page depicting the same six areas twice in two sections
 * makes both weaker. The two that do overlap are here on purpose: the exam
 * player is the surface a candidate spends every session on and the one no
 * competitor here can claim, and the career map answers a question the rest
 * of this market does not ask. They are also the two ends of the journey
 * Pillars has just laid out, so the wall opens on the first screen and closes
 * on the last.
 *
 * `href` is the screen's own route and `route` prints that same address, so
 * the two cannot drift into naming different pages. Most of them are behind
 * the login: a signed-out reader who follows one lands on the app's sign-in
 * modal (`AuthGate`), which is the door the page's own CTA opens — a shortcut
 * into the funnel rather than a dead end.
 *
 * The captions are one short line each and all of roughly one length: six
 * labels of visibly different depth under six identical frames read as some
 * pictures mattering more than others.
 */
const SHOTS: Shot[] = [
  {
    label: "The mock exam",
    caption: "The test-day screen, rebuilt to the measurement.",
    href: "/tests",
    route: "imora.uz/tests",
    shape: "exam",
    tint: "sky",
    alt: "The Imora exam screen mid-paper, with the question navigator along the bottom",
  },
  {
    label: "Your morning",
    caption: "Streak, level and what today asks of you.",
    href: "/home",
    route: "imora.uz/home",
    shape: "board",
    tint: "sage",
    alt: "The Imora dashboard: streak, level, the week so far and today's route",
  },
  {
    label: "The study plan",
    caption: "The months to test day, cut into days.",
    href: "/planner",
    route: "imora.uz/planner",
    shape: "plan",
    tint: "amber",
    alt: "The Imora planner: a month of study days with today's tasks beside it",
  },
  {
    label: "The major map",
    caption: "Every subject a degree can be in, placed.",
    href: "/majors",
    route: "imora.uz/majors",
    shape: "majors",
    tint: "coral",
    alt: "The Imora major map, with the quiz's best matches listed beside it",
  },
  {
    label: "The career map",
    caption: "Every field of work, mapped job by job.",
    href: "/kasb",
    route: "imora.uz/kasb",
    shape: "map",
    tint: "lilac",
    alt: "The Imora career map, with one job panel open beside it",
  },
  {
    label: "Word review",
    caption: "The deck that decides what you see next.",
    href: "/vocabulary",
    route: "imora.uz/vocabulary",
    shape: "vocab",
    tint: "teal",
    alt: "An Imora vocabulary review card with its four rating buttons",
  },
];

/* ══════════════════════════════════════════════════════════════════════════
   The skeleton

   One 480×300 viewBox — the frame's own 16:10 — so the lead shot and the two
   under it are the same drawing scaled, and a real 1600×1000 capture drops
   into the identical box with nothing to letterbox.

   The resolution is the part that had to be found rather than chosen. Drawn
   at 320×200 every element was *relatively* about half again too large: a
   nav row 7% of the frame's height, body lines at 2.5%, eleven of them where
   a real page shows thirty. It scaled cleanly and read as a wireframe of an
   app rather than as a picture of one, because what makes a screenshot look
   like a screenshot is density — a real 1440px page at 1000px wide is mostly
   fine detail. So the grid is finer and every body carries more of what the
   screen really holds: ten rail rows, a paragraph that runs, a navigator with
   its full row of cells.

   Everything is drawn from four materials: the rail's real colour, white
   surfaces, the shot's `wash` for solid bodies and its `accent` for detail,
   plus the brand green wherever a screen marks something finished. Same
   palette discipline as the Pillars art, for the same reason — these have to
   look like they came out of this product and not out of a stock kit.
   ══════════════════════════════════════════════════════════════════════════ */

const RAIL_BG = "#1f5560";
const RAIL_FG = "#c0cfd2";
const RAIL_ACCENT = "#8ed11f";
const SHEET = "#e6e8e4";

/** The left rail, in the colours `--rail-bg` / `--rail-fg` / `--rail-accent`
 *  really carry, and at its real proportion — 200 of 1440px, so 64 of 480.
 *  Ten rows in two labelled groups with the fourth lit, which is what a rail
 *  looks like in use; never the first, which reads as a page nobody has
 *  navigated away from yet. */
function Rail() {
  /** [label width, is a group heading] — the widths are what make ten
   *  identical bars read as ten different words. */
  const rows: [w: number, group?: boolean][] = [
    [30],
    [22],
    [26],
    [19],
    [28],
    [0, true],
    [24],
    [31],
    [20],
    [27],
  ];
  const active = 3;

  return (
    <g>
      <rect x="0" y="0" width="64" height="300" fill={RAIL_BG} />

      {/* the lockup */}
      <rect x="10" y="12" width="15" height="15" rx="5" fill={RAIL_ACCENT} />
      <rect x="29" y="17" width="26" height="6" rx="3" fill="#fff" opacity="0.85" />

      {rows.map(([w, group], i) => {
        const y = 46 + i * 17;
        const on = i === active;
        if (group) {
          return <rect key={i} x="11" y={y + 3} width="17" height="3.5" rx="1.75" fill={RAIL_FG} opacity="0.3" />;
        }
        return (
          <g key={i}>
            {on && <rect x="6" y={y - 3.5} width="52" height="15" rx="5" fill="#fff" opacity="0.12" />}
            <rect x="12" y={y} width="7.5" height="7.5" rx="2.5" fill={on ? RAIL_ACCENT : RAIL_FG} opacity={on ? 1 : 0.5} />
            <rect x="24" y={y + 2} width={w} height="4" rx="2" fill={RAIL_FG} opacity={on ? 0.92 : 0.4} />
          </g>
        );
      })}

      {/* the account row, pinned to the foot the way the real rail pins it */}
      <line x1="0" y1="258" x2="64" y2="258" stroke="#153a41" />
      <rect x="0" y="258" width="64" height="42" fill="#1b4a54" />
      <circle cx="16" cy="272" r="6.5" fill={RAIL_FG} opacity="0.5" />
      <rect x="27" y="269" width="24" height="4.5" rx="2.25" fill={RAIL_FG} opacity="0.42" />
      <rect x="9" y="285" width="46" height="9" rx="4.5" fill="none" stroke={RAIL_FG} strokeWidth="1.2" opacity="0.45" />
    </g>
  );
}

/** The top bar: the page title left, then the streak pill, the XP pill and
 *  the avatar — the three things that are on it on every route. */
function TopBar({ tint }: { tint: Tint }) {
  return (
    <g>
      <rect x="64" y="0" width="416" height="28" fill="#fff" />
      <line x1="64" y1="28" x2="480" y2="28" stroke={SHEET} strokeWidth="1" />
      <rect x="78" y="10" width="66" height="7.5" rx="3.75" fill="#d8dcd6" />
      <rect x="152" y="11" width="34" height="5.5" rx="2.75" fill="#e2e5df" />

      {/* streak */}
      <rect x="366" y="8" width="42" height="13" rx="6.5" fill={tint.wash} opacity="0.7" />
      <path
        d="M374 17.6l2.6 2.6 5.2-5.8"
        fill="none"
        stroke="var(--green)"
        strokeWidth="1.9"
        strokeLinecap="round"
        strokeLinejoin="round"
        transform="translate(0,-3)"
      />
      <rect x="386" y="12" width="14" height="4.5" rx="2.25" fill="#fff" opacity="0.9" />
      {/* xp */}
      <rect x="414" y="8" width="26" height="13" rx="6.5" fill={tint.wash} opacity="0.45" />
      {/* avatar */}
      <circle cx="458" cy="14.5" r="8" fill={tint.wash} />
    </g>
  );
}

/** A line of ruled text. Bodies are drawn, never typed: at the width the two
 *  half-frames render, real glyphs would be sub-pixel mush and a reader would
 *  try to read them anyway. */
function Lines({
  x,
  y,
  widths,
  fill,
  opacity = 0.7,
  step = 10,
  h = 5,
}: {
  x: number;
  y: number;
  widths: number[];
  fill: string;
  opacity?: number;
  step?: number;
  h?: number;
}) {
  return (
    <>
      {widths.map((w, i) => (
        <rect key={i} x={x} y={y + i * step} width={w} height={h} rx={h / 2} fill={fill} opacity={opacity} />
      ))}
    </>
  );
}

/* 1 — the exam player. The one screen in this product a competitor cannot
   also claim, because it is a reproduction rather than a design: the header
   rule, the part banner, the square ruled answer box with its focus ring and
   the navigator strip are all where `CdExamShell` really puts them. */
function ExamBody({ tint, m }: { tint: Tint; m: Motion }) {
  /* Answered / current / untouched. A real navigator mid-paper is mostly
     answered with a ragged tail, never a tidy half and half. */
  const cells = [1, 1, 1, 1, 1, 1, 1, 2, 0, 0, 0];
  return (
    <g>
      {/* the passage sheet, with the part banner across its head */}
      <rect x="76" y="40" width="228" height="248" rx="8" fill="#fff" stroke={SHEET} />
      <path d="M76 48a8 8 0 0 1 8-8h212a8 8 0 0 1 8 8v16H76z" fill="#f1f2ed" />
      <line x1="76" y1="64" x2="304" y2="64" stroke="#d5d5d5" />
      <rect x="88" y="48" width="86" height="6.5" rx="3.25" fill="#c7ccc4" />

      <Lines x={88} y={78} widths={[62]} fill={tint.accent} opacity={0.55} h={6} />
      <Lines
        x={88}
        y={96}
        widths={[204, 186, 197, 172, 190, 158]}
        fill={tint.wash}
        step={11}
        h={5}
      />

      {/* the question and its two answer boxes — the first answered and
          focused (the real player rings it #568cc3), the second empty */}
      <Lines x={88} y={176} widths={[120]} fill={tint.accent} opacity={0.45} h={5} />
      <rect x="88" y="192" width="128" height="18" rx="2" fill="#fff" stroke={tint.accent} strokeWidth="1.6" />
      {/* The answer being typed. `pf-grow` scales from the left, which is the
          direction a word is written in — this one element is what turns a
          picture of an exam into a picture of somebody sitting one. */}
      <rect
        className={m("pf-grow")}
        x="95"
        y="199"
        width="56"
        height="5"
        rx="2.5"
        fill={tint.accent}
        opacity="0.7"
        /* 95 is the box's own left inset. Left to the class, the origin would
           be the viewBox's left edge and the word would appear to be written
           across the rail before arriving in its field — see the note on the
           dashboard's week bars. */
        style={{ transitionDelay: "520ms", transformOrigin: "95px 0" }}
      />
      <rect x="88" y="220" width="128" height="18" rx="2" fill="#fff" stroke="#d5d5d5" strokeWidth="1.2" />
      <Lines x={88} y={248} widths={[186, 148]} fill={tint.wash} opacity={0.55} step={11} h={5} />

      {/* the navigator along the foot, filling left to right as the paper is
          answered — the cells arrive on the same stagger Pillars gives its
          own navigator, 45ms apart, fast enough to read as one sweep */}
      <line x1="76" y1="262" x2="304" y2="262" stroke={SHEET} />
      <path d="M76 262h228v18a8 8 0 0 1-8 8H84a8 8 0 0 1-8-8z" fill="#efefef" />
      {cells.map((state, i) => (
        <rect
          key={i}
          className={state === 0 ? undefined : m("pf-fade")}
          x={88 + i * 19}
          y={269}
          width={13}
          height={13}
          rx={2}
          fill={state === 2 ? tint.accent : state === 1 ? "var(--green)" : "#fff"}
          opacity={state === 1 ? 0.85 : 1}
          stroke={state === 0 ? "#d5d5d5" : "none"}
          style={{ transitionDelay: `${300 + i * 45}ms` }}
        />
      ))}

      {/* the side panel: the clock, then what has been answered so far */}
      <rect x="316" y="40" width="152" height="248" rx="8" fill="#fff" stroke={SHEET} />
      <rect x="330" y="54" width="56" height="15" rx="7.5" fill={tint.wash} />
      <rect x="428" y="56" width="26" height="11" rx="5.5" fill={tint.wash} opacity="0.45" />
      <Lines x={330} y={84} widths={[110, 86]} fill={tint.wash} opacity={0.55} step={11} h={5} />

      <rect x="330" y="112" width="124" height="46" rx="6" fill={tint.wash} opacity="0.3" />
      <rect x="342" y="124" width="34" height="11" rx="3" fill={tint.accent} opacity="0.5" />
      <rect x="342" y="142" width="72" height="5" rx="2.5" fill={tint.accent} opacity="0.28" />

      {[0, 1, 2, 3, 4].map((i) => (
        <g key={i}>
          <rect
            className={i < 3 ? m("pf-fade") : undefined}
            x={330}
            y={176 + i * 18}
            width={9}
            height={9}
            rx={2}
            fill={i < 3 ? "var(--green)" : "#fff"}
            opacity={i < 3 ? 0.8 : 1}
            stroke={i < 3 ? "none" : "#dcdfda"}
            style={{ transitionDelay: `${620 + i * 90}ms` }}
          />
          <rect
            x={346}
            y={178 + i * 18}
            width={[96, 74, 88, 66, 80][i]}
            height="4.5"
            rx="2.25"
            fill={tint.wash}
            opacity={i < 3 ? 0.7 : 0.45}
          />
        </g>
      ))}

      <rect x="330" y="272" width="124" height="14" rx="7" fill="var(--green)" opacity="0.85" />
    </g>
  );
}

/* 2 — the career map: plates scattered over a field with one route drawn
   across them and a job panel open on the right. The public one, which is
   why its caption says so. */
function MapBody({ tint, m }: { tint: Tint; m: Motion }) {
  /* Plates scattered rather than gridded, because the real map places a job
     by its pay and its study length and nothing lands on a lattice. */
  const ROUTE =
    "M118 76C158 104 150 134 192 140C234 146 206 196 166 208C128 220 196 246 244 238";
  const plates = [
    { x: 96, y: 62, w: 56 },
    { x: 176, y: 84, w: 62 },
    { x: 104, y: 128, w: 50 },
    { x: 202, y: 146, w: 58 },
    { x: 118, y: 194, w: 64 },
    { x: 216, y: 218, w: 52 },
    { x: 92, y: 246, w: 58 },
  ];
  return (
    <g>
      {/* the field, with its faint axis grid */}
      <rect x="76" y="40" width="244" height="248" rx="8" fill="#fff" stroke={SHEET} />
      <g opacity="0.55">
        {[0, 1, 2, 3, 4].map((i) => (
          <line key={`h${i}`} x1="76" y1={82 + i * 42} x2="320" y2={82 + i * 42} stroke={SHEET} />
        ))}
        {[0, 1, 2, 3].map((i) => (
          <line key={`v${i}`} x1={124 + i * 50} y1="40" x2={124 + i * 50} y2="288" stroke={SHEET} />
        ))}
      </g>

      {/* The route somebody has walked across it, drawn rather than found
          already there. `pf-draw` normalises the curve with `pathLength={1}`,
          so the same dash length works whatever the frame is scaled to. This
          is the one drawing on the wall whose animation *is* its subject —
          the map exists to say that a route from here to a job can be
          traced. */}
      <path
        className={m("pf-draw")}
        d={ROUTE}
        pathLength={1}
        fill="none"
        stroke={tint.wash}
        strokeWidth="7"
        strokeLinecap="round"
        opacity="0.6"
        style={{ transitionDelay: "220ms" }}
      />

      {plates.map((p, i) => (
        <g key={p.x + p.y} className={m("pf-fade")} style={{ transitionDelay: `${120 + i * 70}ms` }}>
          <rect
            x={p.x}
            y={p.y}
            width={p.w}
            height="19"
            rx="6"
            fill="#fff"
            stroke={i === 3 ? tint.accent : tint.wash}
            strokeWidth={i === 3 ? 2 : 1.4}
          />
          <rect x={p.x + 8} y={p.y + 7} width={p.w - 20} height="5" rx="2.5" fill={tint.wash} opacity={i === 3 ? 1 : 0.8} />
        </g>
      ))}

      {/* You are here — and it arrives *after* the route finishes drawing,
          which is the whole sentence: the line is walked, then the pin lands
          at the end of it. `pf-pop` rather than a fade, because a 9px dot
          fading in is not an arrival. */}
      <g className={m("pf-pop")} style={{ transitionDelay: "1000ms", transformOrigin: "244px 238px" }}>
        <circle cx="244" cy="238" r="10" fill="var(--green)" opacity="0.2" />
        <circle cx="244" cy="238" r="4.5" fill="var(--green)" />
      </g>

      {/* the open job panel */}
      <rect x="332" y="40" width="136" height="248" rx="8" fill="#fff" stroke={SHEET} />
      <path d="M332 48a8 8 0 0 1 8-8h120a8 8 0 0 1 8 8v44H332z" fill={tint.wash} opacity="0.5" />
      <rect x="346" y="56" width="72" height="8" rx="4" fill="#fff" opacity="0.95" />
      <rect x="346" y="72" width="46" height="5" rx="2.5" fill="#fff" opacity="0.7" />

      <Lines x={346} y={106} widths={[108, 88, 100, 74]} fill={tint.wash} opacity={0.6} step={11} h={4.5} />

      {/* the pay row and the automation-exposure block, the two answers the
          panel leads with */}
      <rect x="346" y="164" width="108" height="30" rx="6" fill={tint.wash} opacity="0.35" />
      <rect x="356" y="172" width="30" height="9" rx="3" fill={tint.accent} opacity="0.55" />
      <rect x="356" y="185" width="62" height="4" rx="2" fill={tint.accent} opacity="0.3" />

      <Lines x={346} y={206} widths={[96, 80]} fill={tint.wash} opacity={0.45} step={11} h={4.5} />

      {[0, 1, 2].map((i) => (
        <g key={i}>
          <rect x={346} y={238 + i * 15} width="7" height="7" rx="2" fill={tint.accent} opacity="0.45" />
          <rect x={360} y={239.5 + i * 15} width={[86, 68, 78][i]} height="4.5" rx="2.25" fill={tint.wash} opacity="0.55" />
        </g>
      ))}
    </g>
  );
}

/* 3 — the dashboard: one banner, four counters, the week so far and today's
   route. The shape every hub in this app has, which is the point — the
   drawing is claiming a layout, not a feature. Its week of bars is the
   natural `pf-rise`, one per day, so the chart builds itself off its own
   baseline the way the answer-key chart in feature-grid.tsx does. */
function BoardBody({ tint, m }: { tint: Tint; m: Motion }) {
  const week = [22, 34, 16, 44, 29, 48, 38];
  return (
    <g>
      {/* the banner, with the day's primary action in it */}
      <rect x="76" y="40" width="392" height="62" rx="8" fill={tint.wash} opacity="0.45" />
      <rect x="92" y="56" width="104" height="9" rx="4.5" fill="#fff" opacity="0.92" />
      <rect x="92" y="74" width="156" height="6" rx="3" fill="#fff" opacity="0.6" />
      <rect x="384" y="60" width="70" height="20" rx="9" fill="var(--green)" opacity="0.9" />
      <rect x="398" y="68" width="42" height="5" rx="2.5" fill="#fff" opacity="0.75" />

      {/* four counters — streak, level, XP, band */}
      {[0, 1, 2, 3].map((i) => {
        const x = 76 + i * 100;
        return (
          <g key={i}>
            <rect x={x} y="112" width="92" height="58" rx="8" fill="#fff" stroke={SHEET} />
            <rect x={x + 14} y="126" width="34" height="5" rx="2.5" fill={tint.wash} />
            <rect
              className={m("pf-grow")}
              x={x + 14}
              y="140"
              width={[36, 26, 32, 22][i]}
              height="15"
              rx="4"
              fill={i === 0 ? "var(--green)" : tint.accent}
              opacity={i === 0 ? 0.85 : 0.4}
              style={{ transitionDelay: `${200 + i * 70}ms`, transformOrigin: `${x + 14}px 0` }}
            />
            <rect x={x + 56} y="145" width="22" height="5" rx="2.5" fill={tint.wash} opacity="0.6" />
          </g>
        );
      })}

      {/* the week, today still the tallest bar */}
      <rect x="76" y="182" width="236" height="106" rx="8" fill="#fff" stroke={SHEET} />
      <rect x="92" y="196" width="62" height="5.5" rx="2.75" fill={tint.wash} />
      <line x1="92" y1="266" x2="296" y2="266" stroke={SHEET} />
      {week.map((h, i) => (
        <g key={i}>
          <rect
            className={m("pf-rise")}
            x={94 + i * 29}
            y={266 - h}
            width="16"
            height={h}
            rx="4"
            fill={i === week.length - 1 ? "var(--green)" : tint.wash}
            opacity={i === week.length - 1 ? 0.85 : 0.8}
            /* A transform on an SVG element resolves its origin against the
               *viewBox*, not the element's own box (`transform-box` defaults
               to `view-box`), so the class's `bottom center` would anchor
               every bar to the foot of the whole frame. 266 is the chart's
               own baseline — the line the bars actually stand on. */
            style={{ transitionDelay: `${360 + i * 80}ms`, transformOrigin: "0px 266px" }}
          />
          <rect x={97 + i * 29} y={272} width="10" height="4" rx="2" fill={tint.wash} opacity="0.5" />
        </g>
      ))}

      {/* today's route, one row per thing the plan asked for */}
      <rect x="324" y="182" width="144" height="106" rx="8" fill="#fff" stroke={SHEET} />
      <rect x="340" y="196" width="52" height="5.5" rx="2.75" fill={tint.wash} />
      {[0, 1, 2, 3].map((i) => (
        <g key={i}>
          <circle
            cx="346"
            cy={222 + i * 20}
            r="5.5"
            fill={i === 0 ? "var(--green)" : "#fff"}
            stroke={i === 0 ? "none" : tint.wash}
            strokeWidth="1.6"
          />
          {i === 0 && (
            <path
              className={m("pf-pop")}
              d="M343.4 222l1.9 2 3.6-4"
              fill="none"
              stroke="#fff"
              strokeWidth="1.5"
              strokeLinecap="round"
              strokeLinejoin="round"
              style={{ transitionDelay: "900ms", transformOrigin: "346px 222px" }}
            />
          )}
          <rect
            x="358"
            y={219 + i * 20}
            width={[88, 68, 80, 60][i]}
            height="5"
            rx="2.5"
            fill={tint.wash}
            opacity={i === 0 ? 0.85 : 0.5}
          />
        </g>
      ))}
    </g>
  );
}

/* 4 — the planner: a month of squares beside today's list. The one screen
   here whose subject is *time*, so the drawing is mostly calendar: five weeks
   of cells, the studied ones filled, today ringed, and the days still to come
   left empty — which is the picture a candidate counting down to a test date
   actually has in their head. */
function PlanBody({ tint, m }: { tint: Tint; m: Motion }) {
  /* 0 empty · 1 studied · 2 today · 3 the test itself, sitting in the last
     week where it is visible from the first glance. */
  const days = [
    1, 1, 1, 0, 1, 1, 0,
    1, 1, 0, 1, 1, 1, 1,
    1, 0, 1, 1, 1, 1, 0,
    1, 1, 1, 2, 0, 0, 0,
    0, 0, 0, 0, 0, 3, 0,
  ];
  return (
    <g>
      {/* the month */}
      <rect x="76" y="40" width="244" height="248" rx="8" fill="#fff" stroke={SHEET} />
      <rect x="90" y="54" width="66" height="8" rx="4" fill={tint.wash} />
      <circle cx="288" cy="58" r="7" fill={tint.wash} opacity="0.5" />
      <circle cx="268" cy="58" r="7" fill={tint.wash} opacity="0.5" />
      {[0, 1, 2, 3, 4, 5, 6].map((i) => (
        <rect key={i} x={92 + i * 32} y="78" width="14" height="4" rx="2" fill={tint.wash} opacity="0.55" />
      ))}

      {days.map((state, i) => {
        const col = i % 7;
        const row = Math.floor(i / 7);
        const x = 88 + col * 32;
        const y = 92 + row * 38;
        return (
          <g
            key={i}
            className={state === 0 ? undefined : m("pf-fade")}
            style={{ transitionDelay: `${140 + i * 16}ms` }}
          >
            <rect
              x={x}
              y={y}
              width="26"
              height="26"
              rx="6"
              fill={state === 1 ? tint.wash : state === 2 ? "var(--green)" : state === 3 ? tint.accent : "#fff"}
              opacity={state === 1 ? 0.7 : state === 0 ? 1 : 0.9}
              stroke={state === 0 ? SHEET : "none"}
            />
            {state === 1 && <rect x={x + 8} y={y + 11} width="10" height="4" rx="2" fill="#fff" opacity="0.8" />}
            {state === 2 && (
              <path
                d={`M${x + 7} ${y + 13}l4 4 8-8`}
                fill="none"
                stroke="#fff"
                strokeWidth="2.4"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            )}
            {state === 3 && <rect x={x + 6} y={y + 11} width="14" height="4" rx="2" fill="#fff" opacity="0.9" />}
          </g>
        );
      })}

      {/* today, and what it asks for */}
      <rect x="332" y="40" width="136" height="248" rx="8" fill="#fff" stroke={SHEET} />
      <rect x="346" y="56" width="58" height="7" rx="3.5" fill={tint.wash} />
      <rect x="346" y="72" width="86" height="5" rx="2.5" fill={tint.wash} opacity="0.55" />

      {[0, 1, 2, 3, 4].map((i) => (
        <g key={i}>
          <rect x="346" y={96 + i * 30} width="108" height="24" rx="6" fill={tint.wash} opacity={i < 2 ? 0.3 : 0.18} />
          <rect
            x="354"
            y={103 + i * 30}
            width="10"
            height="10"
            rx="3"
            fill={i < 2 ? "var(--green)" : "#fff"}
            opacity={i < 2 ? 0.85 : 1}
            stroke={i < 2 ? "none" : tint.wash}
            strokeWidth="1.4"
          />
          {i < 2 && (
            <path
              className={m("pf-pop")}
              d={`M356.5 ${107.5 + i * 30}l2 2.2 3.6-4.2`}
              fill="none"
              stroke="#fff"
              strokeWidth="1.6"
              strokeLinecap="round"
              strokeLinejoin="round"
              style={{ transitionDelay: `${760 + i * 140}ms`, transformOrigin: `359px ${108 + i * 30}px` }}
            />
          )}
          <rect x="372" y={106 + i * 30} width={[62, 48, 56, 44, 58][i]} height="5" rx="2.5" fill={tint.wash} opacity="0.75" />
        </g>
      ))}

      {/* the countdown, which is the only number on this screen that matters */}
      <rect x="346" y="252" width="108" height="7" rx="3.5" fill={tint.wash} opacity="0.35" />
      <rect
        className={m("pf-grow")}
        x="346"
        y="252"
        width="72"
        height="7"
        rx="3.5"
        fill={tint.accent}
        opacity="0.65"
        style={{ transitionDelay: "1080ms", transformOrigin: "346px 0" }}
      />
    </g>
  );
}

/* 5 — the major map: clusters of subjects placed on a field, with the quiz's
   shortlist beside them. Circles rather than plates, because that is what
   distinguishes it from the career map two frames along — one places named
   jobs, the other groups subjects by size, and two drawings of scattered
   rectangles would have read as the same screen shown twice. */
function MajorsBody({ tint, m }: { tint: Tint; m: Motion }) {
  const bubbles = [
    { cx: 128, cy: 86, r: 20 },
    { cx: 188, cy: 68, r: 13 },
    { cx: 238, cy: 98, r: 17 },
    { cx: 112, cy: 148, r: 14 },
    { cx: 170, cy: 140, r: 22, pick: true },
    { cx: 246, cy: 168, r: 12 },
    { cx: 124, cy: 216, r: 18 },
    { cx: 186, cy: 224, r: 11 },
    { cx: 252, cy: 244, r: 15 },
  ];
  return (
    <g>
      <rect x="76" y="40" width="244" height="248" rx="8" fill="#fff" stroke={SHEET} />

      {/* the cluster bands the map groups by */}
      <g opacity="0.5">
        <line x1="76" y1="118" x2="320" y2="118" stroke={SHEET} />
        <line x1="76" y1="192" x2="320" y2="192" stroke={SHEET} />
      </g>

      {bubbles.map((b, i) => (
        <g key={i} className={m("pf-pop")} style={{ transitionDelay: `${120 + i * 55}ms`, transformOrigin: `${b.cx}px ${b.cy}px` }}>
          <circle
            cx={b.cx}
            cy={b.cy}
            r={b.r}
            fill={b.pick ? "var(--green)" : tint.wash}
            opacity={b.pick ? 0.22 : 0.55}
          />
          <circle
            cx={b.cx}
            cy={b.cy}
            r={b.r}
            fill="none"
            stroke={b.pick ? "var(--green)" : tint.accent}
            strokeWidth={b.pick ? 2.4 : 1.2}
            opacity={b.pick ? 0.9 : 0.35}
          />
          <rect x={b.cx - b.r * 0.5} y={b.cy - 2.5} width={b.r} height="5" rx="2.5" fill={tint.accent} opacity="0.4" />
        </g>
      ))}

      {/* the shortlist the quiz hands back */}
      <rect x="332" y="40" width="136" height="248" rx="8" fill="#fff" stroke={SHEET} />
      <rect x="346" y="56" width="62" height="7" rx="3.5" fill={tint.wash} />
      <rect x="346" y="72" width="88" height="5" rx="2.5" fill={tint.wash} opacity="0.5" />

      {[0, 1, 2, 3, 4, 5].map((i) => (
        <g key={i} className={m("pf-fade")} style={{ transitionDelay: `${620 + i * 90}ms` }}>
          <rect x="346" y={96 + i * 30} width="108" height="24" rx="6" fill={tint.wash} opacity={i === 0 ? 0.45 : 0.2} />
          <rect
            x="354"
            y={102 + i * 30}
            width="12"
            height="12"
            rx="3"
            fill={i === 0 ? "var(--green)" : tint.accent}
            opacity={i === 0 ? 0.85 : 0.35}
          />
          <rect x="374" y={106 + i * 30} width={[64, 52, 60, 46, 56, 42][i]} height="5" rx="2.5" fill={tint.wash} opacity="0.8" />
        </g>
      ))}

      <rect x="346" y="268" width="108" height="7" rx="3.5" fill={tint.wash} opacity="0.4" />
    </g>
  );
}

/* 6 — the review card, mid-flip, with its four ratings under it. The only
   drawing on the wall that is a single object rather than a screen full of
   panels, which is exactly what that surface is: one word, one decision, and
   the deck behind it. */
function VocabBody({ tint, m }: { tint: Tint; m: Motion }) {
  const ratings = [
    { x: 150, w: 48, on: false },
    { x: 206, w: 48, on: false },
    { x: 262, w: 48, on: true },
    { x: 318, w: 48, on: false },
  ];
  return (
    <g>
      {/* how much of the deck is left */}
      <rect x="150" y="54" width="216" height="7" rx="3.5" fill={tint.wash} opacity="0.35" />
      <rect
        className={m("pf-grow")}
        x="150"
        y="54"
        width="134"
        height="7"
        rx="3.5"
        fill={tint.accent}
        opacity="0.6"
        style={{ transitionDelay: "260ms", transformOrigin: "150px 0" }}
      />

      {/* the cards still to come, stacked behind */}
      <rect x="168" y="86" width="180" height="132" rx="12" fill="#fff" stroke={SHEET} opacity="0.6" />
      <rect x="159" y="92" width="198" height="134" rx="12" fill="#fff" stroke={SHEET} opacity="0.8" />

      {/* the card being reviewed */}
      <g className={m("pf-pop")} style={{ transitionDelay: "360ms", transformOrigin: "258px 166px" }}>
        <rect x="150" y="98" width="216" height="136" rx="12" fill="#fff" stroke={tint.wash} strokeWidth="2" />
        <rect x="176" y="128" width="112" height="12" rx="6" fill={tint.accent} opacity="0.55" />
        <rect x="176" y="152" width="164" height="6" rx="3" fill={tint.wash} opacity="0.8" />
        <rect x="176" y="166" width="132" height="6" rx="3" fill={tint.wash} opacity="0.6" />
        <line x1="176" y1="190" x2="340" y2="190" stroke={SHEET} />
        <rect x="176" y="202" width="96" height="5" rx="2.5" fill={tint.wash} opacity="0.55" />
      </g>

      {/* Again · Hard · Good · Easy. One is lit, because a review screen is
          only ever one keystroke from the next word. */}
      {ratings.map((r, i) => (
        <g key={i} className={m("pf-fade")} style={{ transitionDelay: `${620 + i * 90}ms` }}>
          <rect
            x={r.x}
            y="250"
            width={r.w}
            height="22"
            rx="8"
            fill={r.on ? "var(--green)" : "#fff"}
            opacity={r.on ? 0.9 : 1}
            stroke={r.on ? "none" : tint.wash}
            strokeWidth="1.6"
          />
          <rect
            x={r.x + 13}
            y="259"
            width={r.w - 26}
            height="4.5"
            rx="2.25"
            fill={r.on ? "#fff" : tint.wash}
            opacity={r.on ? 0.85 : 0.9}
          />
        </g>
      ))}
    </g>
  );
}

const BODIES: Record<Shape, (p: { tint: Tint; m: Motion }) => React.JSX.Element> = {
  exam: ExamBody,
  board: BoardBody,
  plan: PlanBody,
  majors: MajorsBody,
  map: MapBody,
  vocab: VocabBody,
};

function Skeleton({
  shape,
  tint,
  motion,
}: {
  shape: Shape;
  tint: keyof typeof TINTS;
  /** See `Motion`: false renders every part at rest and visible. */
  motion: boolean;
}) {
  const Body = BODIES[shape];
  const t = TINTS[tint];
  const m: Motion = (cls) => (motion ? cls : "");
  return (
    <svg viewBox="0 0 480 300" className="absolute inset-0 h-full w-full" aria-hidden preserveAspectRatio="none">
      <rect x="0" y="0" width="480" height="300" fill="#f7f8f6" />
      <Rail />
      <TopBar tint={t} />
      <Body tint={t} m={m} />
    </svg>
  );
}

/* ══════════════════════════════════════════════════════════════════════════
   The frame
   ══════════════════════════════════════════════════════════════════════════ */

/** The window chrome. Three dots and an address pill printing the route —
 *  which is the cheapest way to say "this is a page on a website you can go
 *  to", and the reason each shot carries its `route` next to its `href`. */
function Chrome({ route }: { route: string }) {
  return (
    <div className="flex items-center gap-1.5 border-b border-neutral-200 bg-[#f6f7f4] px-2.5 py-[7px]">
      <span className="flex shrink-0 gap-[5px]" aria-hidden>
        {["#e0625b", "#e3b341", "#5eb264"].map((c) => (
          <span key={c} className="h-[7px] w-[7px] rounded-full" style={{ backgroundColor: c, opacity: 0.55 }} />
        ))}
      </span>
      <span className="flex min-w-0 flex-1 justify-center">
        <span className="flex max-w-full items-center gap-1 truncate rounded-full bg-white px-2 py-[2px] text-[9.5px] font-medium text-neutral-500 ring-1 ring-neutral-200/90">
          <svg viewBox="0 0 12 12" className="h-[9px] w-[9px] shrink-0" aria-hidden>
            <rect x="2" y="5" width="8" height="6" rx="1.6" fill="currentColor" opacity="0.6" />
            <path
              d="M4 5V3.6a2 2 0 1 1 4 0V5"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.2"
              opacity="0.6"
            />
          </svg>
          {route}
        </span>
      </span>
      {/* Balances the dots so the pill sits on the frame's centre line rather
          than to the right of it. */}
      <span className="w-[31px] shrink-0" aria-hidden />
    </div>
  );
}

/**
 * One framed screen and its caption.
 *
 * The failure handling is `StageObject`'s, for the same reason: `next/image`
 * renders an empty box for a file that is not there, and a landing page that
 * silently loses its evidence is worse than one that never had it. Both doors
 * are covered — `onError` for a load that fails after hydration, a ref check
 * for one that failed before React attached the handler — and either drops
 * back to the drawn screen.
 */
function Frame({
  shot,
  delay = 0,
  armed = false,
}: {
  shot: Shot;
  delay?: number;
  /** Whether the section's reveal is running. False means "just be visible" —
   *  see `useLiveOnView`. */
  armed?: boolean;
}) {
  const [failed, setFailed] = React.useState(false);
  const fail = React.useCallback(() => setFailed(true), []);
  const checkOnAttach = React.useCallback(
    (el: HTMLImageElement | null) => {
      if (el?.complete && el.naturalWidth === 0) fail();
    },
    [fail],
  );

  const real = shot.src && !failed;

  return (
    <figure
      className={`group ${armed ? "pf-lift" : ""}`}
      style={armed ? { transitionDelay: `${delay}ms` } : undefined}
    >
      {/* The hover lift lives on an inner element, not on the figure: the
          figure carries the section's own arrival transform, and a hover
          transform on the same node would fight it — the card would snap to
          its resting position the moment a cursor touched it mid-reveal. */}
      {/* 16px radius and a 5px slab, not the feature card's 26 and 8: a radius
          is read against the box it rounds, and the card's corner on a 340px
          frame eats the rail it is cropping. */}
      <div className="overflow-hidden rounded-[16px] border border-neutral-200 bg-white shadow-[0_5px_0_#d3d6d1,0_14px_22px_-14px_rgba(12,23,17,0.20)] transition-[transform,box-shadow] duration-300 group-hover:-translate-y-0.5 group-hover:shadow-[0_7px_0_#d3d6d1,0_18px_26px_-14px_rgba(12,23,17,0.24)]">
        <Chrome route={shot.route} />
        <div
          className="relative aspect-[16/10] w-full bg-[#f7f8f6]"
          role={real ? undefined : "img"}
          aria-label={real ? undefined : shot.alt}
        >
          {real ? (
            <Image
              ref={checkOnAttach}
              src={shot.src!}
              alt={shot.alt}
              fill
              sizes="(min-width: 640px) 340px, 90vw"
              loading="lazy"
              onError={fail}
              className="object-cover object-top"
            />
          ) : (
            <Skeleton shape={shot.shape} tint={shot.tint} motion={armed} />
          )}
        </div>
      </div>

      {/* Centred under its own picture, the way a plate is captioned. */}
      <figcaption className="mt-3.5 text-center">
        <span className="flex flex-wrap items-center justify-center gap-2">
          <Link
            href={shot.href}
            className="text-[14.5px] font-semibold text-neutral-950 underline decoration-neutral-300 decoration-[1.5px] underline-offset-[5px] transition-colors hover:decoration-[var(--green-deep)]"
          >
            {shot.label}
          </Link>
          {/* Says what it is while it is what it is, and goes when `src` does
              its job — nothing to remember, nothing to delete.

              Beside the caption rather than painted onto the frame: a chip
              inside the screen is a chip *in the product*, which is the one
              thing it must not read as, and the corner it wanted was the one
              the drawn avatar already occupies. */}
          {!real && (
            <span className="rounded-full bg-white px-[7px] py-[2px] text-[8.5px] font-semibold uppercase tracking-[0.14em] text-neutral-400 ring-1 ring-neutral-200">
              Preview
            </span>
          )}
        </span>
        <p className="mx-auto mt-1.5 max-w-[34ch] text-[12.5px] leading-[1.55] text-neutral-500">
          {shot.caption}
        </p>
      </figcaption>
    </figure>
  );
}

/* ══════════════════════════════════════════════════════════════════════════
   The strip

   Six frames in one row the reader moves themselves. Three separate ways in,
   because a horizontal scroller that only answers to one of them is broken
   for whoever has a different pointer:

     drag     mouse only. Touch is left alone — the browser's own
              flick-and-momentum is better than anything re-implemented here,
              and hijacking `pointermove` on a touch screen also steals the
              *vertical* swipe, which is how a phone reader gets past the
              section at all.
     arrows   one frame per press, for a trackpad with no horizontal gesture
              and for anyone who would rather press than drag.
     keyboard the row is focusable, so arrow keys scroll it natively.

   It is **not** a marquee. `university-marks.tsx` does auto-scroll its logo
   row, and the difference is what the row is for: a logo is recognised in
   passing, a screenshot has to be *read*, and text that slides out from under
   a reader mid-sentence is the one thing this section cannot afford. The same
   reasoning is written down in `showcase.tsx` ("a panel that moves under
   someone mid-sentence is hostile"), and it is the reason nothing here moves
   until it is pushed.
   ══════════════════════════════════════════════════════════════════════════ */

/** How far one press of an arrow travels: exactly one frame and one gap, read
 *  off the row rather than hard-coded, so the card width stays a Tailwind
 *  concern and cannot drift out of step with this file. */
const GAP = 20;

function useFilmstrip() {
  const ref = React.useRef<HTMLDivElement>(null);
  /* The drag bookkeeping is a ref, not state: it changes on every
     `pointermove` and none of it is rendered. `moved` survives past
     `pointerup` on purpose — the click that ends a drag fires afterwards, and
     it is the only thing that can tell that click apart from a real one. */
  const drag = React.useRef({ active: false, startX: 0, startLeft: 0, moved: 0 });
  const [edges, setEdges] = React.useState({ left: false, right: true });

  const readEdges = React.useCallback(() => {
    const el = ref.current;
    if (!el) return;
    const max = el.scrollWidth - el.clientWidth;
    setEdges({ left: el.scrollLeft > 4, right: el.scrollLeft < max - 4 });
  }, []);

  /* A row that fits its frames has nothing to scroll and must not advertise
     that it does, so the edges are measured once on mount as well as on
     scroll — and again on resize, since a window wide enough to hold all six
     retires the fade and the arrows together. */
  React.useEffect(() => {
    readEdges();
    window.addEventListener("resize", readEdges);
    return () => window.removeEventListener("resize", readEdges);
  }, [readEdges]);

  const step = React.useCallback((dir: -1 | 1) => {
    const el = ref.current;
    if (!el) return;
    const card = el.firstElementChild as HTMLElement | null;
    el.scrollBy({ left: dir * ((card?.offsetWidth ?? 300) + GAP), behavior: "smooth" });
  }, []);

  const onPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    const el = ref.current;
    if (!el || e.pointerType !== "mouse" || e.button !== 0) return;
    drag.current = { active: true, startX: e.clientX, startLeft: el.scrollLeft, moved: 0 };
    /* Snap points fight a drag — the row keeps yanking back to the nearest
       frame under the cursor — so they are switched off for the duration and
       restored on release, which is also when the row settles onto one. */
    el.style.scrollSnapType = "none";
    el.setPointerCapture(e.pointerId);
  };

  const onPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const el = ref.current;
    if (!el || !drag.current.active) return;
    const dx = e.clientX - drag.current.startX;
    drag.current.moved = Math.max(drag.current.moved, Math.abs(dx));
    el.scrollLeft = drag.current.startLeft - dx;
  };

  const onPointerEnd = (e: React.PointerEvent<HTMLDivElement>) => {
    const el = ref.current;
    if (!el || !drag.current.active) return;
    drag.current.active = false;
    el.style.scrollSnapType = "";
    if (el.hasPointerCapture(e.pointerId)) el.releasePointerCapture(e.pointerId);
  };

  /* Every caption is a link and the row is dragged by grabbing whatever is
     under the cursor, so without this a drag that starts on a caption ends in
     a navigation. Six pixels is the threshold: below it the reader meant to
     click. */
  const onClickCapture = (e: React.MouseEvent) => {
    if (drag.current.moved > 6) {
      e.preventDefault();
      e.stopPropagation();
    }
  };

  return {
    ref,
    edges,
    step,
    handlers: {
      onPointerDown,
      onPointerMove,
      onPointerUp: onPointerEnd,
      onPointerCancel: onPointerEnd,
      onClickCapture,
      onScroll: readEdges,
    },
  };
}

/** One of the two round arrows under the strip. Disabled at its own end of
 *  the row rather than hidden: a control that disappears moves the one beside
 *  it, and a reader who has just reached the end is exactly the reader about
 *  to press the other one. */
function StripArrow({
  dir,
  disabled,
  onClick,
}: {
  dir: -1 | 1;
  disabled: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={dir === -1 ? "Previous screens" : "Next screens"}
      className="flex h-9 w-9 items-center justify-center rounded-full border border-neutral-200 bg-white text-neutral-700 shadow-[0_2px_0_#e3e5e0] transition enabled:hover:border-neutral-300 enabled:hover:text-neutral-950 enabled:active:translate-y-[2px] enabled:active:shadow-none disabled:opacity-35"
    >
      <svg viewBox="0 0 16 16" className="h-4 w-4" aria-hidden>
        <path
          d={dir === -1 ? "M10 3L5 8l5 5" : "M6 3l5 5-5 5"}
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    </button>
  );
}

/**
 * Adds `pillars-live` the first time the section scrolls into view, which is
 * what releases the `.pf-lift` reveal in globals.css.
 *
 * Copied from Pillars and FeatureGrid rather than shared, for the reason
 * FeatureGrid's own copy gives: the class name has to be `pillars-live`
 * because the CSS is written against it, and the three sections must arm
 * independently — one shared ref would start this gallery while it is still
 * two screens below the fold.
 *
 * ── The one thing it does that those two do not ────────────────────────────
 * It hands back `armed`, and the frames only take `pf-lift` when that is
 * true. Up there a reveal that never fires costs a diagram its animation and
 * the card is still a card; here `pf-lift` hides the entire piece of evidence
 * the section exists to show, so a page that renders without running this
 * effect — no JS, a hydration failure, a browser with no
 * `IntersectionObserver` — would show a heading over an empty band. Opting
 * in from inside the effect makes *visible* the state that costs nothing to
 * be wrong about.
 *
 * It arms in a *layout* effect, before the browser paints, so the frames
 * never appear and then vanish to animate themselves back in — which is what
 * a reader following `#screens` straight to this section would otherwise see.
 * `useLayoutEffect` warns when it is reached during SSR, so the effect is the
 * ordinary one on the server, where it does not run at all.
 */
const useArmEffect = typeof window === "undefined" ? React.useEffect : React.useLayoutEffect;

function useLiveOnView<T extends HTMLElement>() {
  const ref = React.useRef<T>(null);
  const [armed, setArmed] = React.useState(false);

  useArmEffect(() => {
    const el = ref.current;
    if (!el || typeof IntersectionObserver === "undefined") return;
    setArmed(true);
    const io = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          el.classList.add("pillars-live");
          io.unobserve(el);
        }
      },
      { threshold: 0.12 },
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);

  return { ref, armed };
}

export function Screens() {
  const { ref: liveRef, armed } = useLiveOnView<HTMLElement>();
  /* Destructured rather than kept as one object: reading `strip.ref` inside
     the JSX trips `react-hooks/refs`, which cannot tell a ref *object* being
     handed to React from a ref being read during render. */
  const { ref: stripRef, edges, step, handlers } = useFilmstrip();

  return (
    <section
      id="screens"
      ref={liveRef}
      /* White, like Pillars above it and the feature grid below. The section
         shipped for a day on `#f1f2ed` — the app's own surface colour, which
         separated the two white grids it sits between — and the band was the
         problem it solved: a page reading as three stacked strips of paper
         instead of one. The separation is now spacing and the frames' own
         edges, which is the quieter way to do it and the only one that does
         not cost the page its single ground. */
      className="scroll-mt-16 bg-white py-16 sm:py-24"
    >
      <div className="container-wide">
        {/* The heading keeps a reading measure; the row does not — it runs off
            the right edge of the window. */}
        <div className="mx-auto max-w-[640px]">
          <p className="text-center text-[11px] font-bold uppercase tracking-[0.22em] text-[var(--green-deep)]">
            A look inside
          </p>
          <h2 className="mt-2 text-center text-[clamp(1.45rem,2.6vw,1.95rem)] font-medium leading-[1.15] tracking-[-0.02em] text-neutral-950">
            The screens behind the login
          </h2>
          {/* The sentence the pictures are evidence for, and the reason the
              section exists at all: a visitor cannot open any of this before
              they sign up, so the page has to open it for them. */}
          <p className="mx-auto mt-3 max-w-[50ch] text-center text-[14.5px] leading-[1.65] text-neutral-600">
            Nearly all of Imora is behind a sign-in. Here are six of the screens
            you would be signing into.
          </p>
        </div>

      </div>

      {/* The row sits outside `container-wide` and runs to the window's own
          edge, with its first frame padded in to land on the container's left
          margin — so the strip starts in line with the heading and *leaves*
          the page on the right. A row that stops politely inside the gutter
          looks like it is showing everything it has; one that runs off the
          edge is the reason a reader reaches for it. */}
      <div
        ref={stripRef}
        tabIndex={0}
        role="region"
        aria-label="Screens from inside Imora — scroll sideways"
        {...handlers}
        style={
          {
            "--fade-l": edges.left ? "64px" : "0px",
            "--fade-r": edges.right ? "80px" : "0px",
          } as React.CSSProperties
        }
        className="filmstrip mt-10 flex cursor-grab snap-x snap-mandatory gap-5 overflow-x-auto overscroll-x-contain pb-3 pl-[max(1.5rem,calc((100vw-78rem)/2+1.5rem))] scroll-pl-[max(1.5rem,calc((100vw-78rem)/2+1.5rem))] outline-none active:cursor-grabbing focus-visible:ring-2 focus-visible:ring-[var(--green-deep)]/40"
      >
        {SHOTS.map((shot, i) => (
          /* `snap-start`, not `snap-center`: the row is read left to right, so
             a frame settling against the left edge leaves the next one half
             in view, which is the whole invitation. 80ms apart is close
             enough that six arrivals read as one gesture. */
          /* `scroll-pl-*` on the row matches its `pl-*` exactly, and is not
             optional: a mandatory snap aligns a `snap-start` item with the
             *snapport*, which ignores padding, so without it the browser
             scrolls the row by 156px on load to pin frame one against the
             window edge — the indent that lines the strip up with the heading
             silently undone. */
          <div key={shot.label} className="w-[280px] shrink-0 snap-start sm:w-[320px]">
            <Frame shot={shot} delay={i * 80} armed={armed} />
          </div>
        ))}
        {/* Tail padding as an element rather than `pr-*` on the scroller:
            padding-right on a flex scroll container is dropped by every
            browser but Firefox, so the last caption would otherwise end flush
            against the window. */}
        <div className="w-6 shrink-0" aria-hidden />
      </div>

      <div className="container-wide">
        <div className="mt-6 flex items-center justify-center gap-2.5">
          <StripArrow dir={-1} disabled={!edges.left} onClick={() => step(-1)} />
          <StripArrow dir={1} disabled={!edges.right} onClick={() => step(1)} />
        </div>
      </div>
    </section>
  );
}
