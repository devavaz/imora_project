/* Product tiles for the landing page.

   Each tile is a frozen frame of a real interaction in the app — not an
   illustration. Structure follows the same three layers every time:

     tray (pale tint pulled from the hero panorama)
       └ card (white, the app surface)
           └ the moment (real UI, cropped tight) + a cursor on the next move

   Tints rotate per tile so the page reads as one system: sage lawn, sky,
   warm path. `--green` is the only saturated colour inside a card — the one
   exception is CareerMapTile, which reproduces the career map's own colour
   encoding and says why at its own header. */

import React from "react";
import { COUNTRIES, FlagChip, type CountryCode } from "@/components/admission/country-flags";
import { admissionFor, type AdmissionLink } from "@/data/kasb/admission";
import { TypeArt } from "@/components/drills/productive/type-preview";

/** The one height every tile card is drawn at — see `Tray` for why it is a
    minimum rather than a fixed height. Sized to the tallest tile (the four-row
    destination list) so nothing has to lose a line to fit. */
const TILE_MIN_H = "min-h-[26.5rem]";

/* Tray tints, cut against a white page: each sits ~4 points of lightness below
   it, which is enough to read as a tray and not enough to read as a card. They
   are tied to the page colour — a ground that moves takes these with it. */
const TRAY_TINT = {
  sage: "bg-[#eef4ef]",
  sky: "bg-[#edf2f8]",
  sand: "bg-[#f7f3ea]",
} as const;

/**
 * Strips a tile's own tinted tray, leaving just the white app surface.
 *
 * A tile carries its tray because a feature row has nothing else to sit it on.
 * Inside `Showcase` the panel *is* the tray — it already supplies a tint, and
 * a second one inside it reads as a card inside a card. Rather than give seven
 * tiles a `bare` prop and update every call site, the frame declares it once
 * for its whole subtree.
 *
 * Context and not a prop for a second reason: a tile is free to render `Tray`
 * from anywhere in its own tree, and some do it behind a wrapper. A prop would
 * have to be threaded through each of those by hand.
 */
type BareTrayConfig = { bare: boolean; max: string; shadow: string };

const BareTray = React.createContext<BareTrayConfig>({
  bare: false,
  max: "max-w-[26rem]",
  shadow: "shadow-[0_1px_2px_rgba(12,23,17,0.04),0_8px_24px_-12px_rgba(12,23,17,0.12)]",
});

export function BareTrayFrame({
  max = "max-w-[26rem]",
  shadow = "shadow-[0_1px_2px_rgba(12,23,17,0.04),0_8px_24px_-12px_rgba(12,23,17,0.12)]",
  children,
}: {
  /** Width cap for the card. Passed rather than composed onto the default,
      because two `max-w-*` utilities on one element resolve by stylesheet
      order, not by where they sit in the class string. */
  max?: string;
  shadow?: string;
  children: React.ReactNode;
}) {
  const value = React.useMemo(() => ({ bare: true, max, shadow }), [max, shadow]);
  return <BareTray.Provider value={value}>{children}</BareTray.Provider>;
}

export function Tray({
  tint = "sage",
  children,
}: {
  tint?: keyof typeof TRAY_TINT;
  children: React.ReactNode;
}) {
  const { bare, max, shadow } = React.useContext(BareTray);

  /*
    One height for all seven.

    The cards carry different amounts of evidence — the destination list runs
    to four rows and a source note, the listening frame to three zones — so
    left to their content they ranged 400px to 494px, and a reader scrolling
    the page saw the white surface change size under every headline. That
    reads as seven unrelated screenshots. One height reads as one product.

    `min-h`, not `h`: the cards are capped at 26rem wide on desktop but shrink
    on a phone, where copy rewraps and the tallest tile genuinely needs more
    room. A fixed height would clip it. So they are identical at every width
    this page renders the row at, and grow rather than crop below that.

    And centred, not top-aligned. The tiles hold between 206px and 364px of
    evidence, so a shared height leaves the lightest of them ~190px of slack;
    banked at the bottom that is a hole, and split top and bottom it is
    padding. Centring costs nothing on the tallest tile, which has 36px to
    give either way.
  */
  const card = (
    <div
      className={`flex w-full flex-col justify-center rounded-xl border border-neutral-200/70 bg-white p-5 sm:p-6 ${TILE_MIN_H} ${
        bare ? `${max} ${shadow}` : "max-w-[26rem] shadow-[0_1px_2px_rgba(12,23,17,0.04),0_8px_24px_-12px_rgba(12,23,17,0.12)]"
      }`}
    >
      {children}
    </div>
  );

  if (bare) return card;

  return (
    <div
      /* `z-10` so the row's ghost word passes *behind* the tile rather than
         over it. On the rows where the copy sits second in the DOM the ghost
         would otherwise paint on top of the neighbouring tray, since paint
         order between siblings follows the document, not the layout. */
      className={`tile-tray relative z-10 flex min-h-[25rem] items-center justify-center rounded-2xl p-6 sm:p-10 ${TRAY_TINT[tint]}`}
    >
      {card}
    </div>
  );
}

/* Same pointer in every tile — it's what makes the frame read as "you did
   this", the way Brilliant's does. */
function Cursor({ className, at = 0 }: { className?: string; at?: number }) {
  return (
    <svg
      viewBox="0 0 24 28"
      style={{ "--i": at } as React.CSSProperties}
      className={`tile-cursor pointer-events-none absolute h-7 w-6 drop-shadow-[0_2px_4px_rgba(12,23,17,0.25)] ${className ?? ""}`}
      aria-hidden
    >
      <path
        d="M3 2.5 L3 22.5 L8.4 17.3 L11.6 24.6 L15.4 23 L12.2 15.9 L19.4 15.6 Z"
        fill="#0c1711"
        stroke="#fff"
        strokeWidth="1.7"
        strokeLinejoin="round"
      />
    </svg>
  );
}

/* ── Tile 1 — Reading: the answer, and the line it came from ──────────────
   "Every answer traces back to a line" is a claim about a *link*, and a
   highlight buried inside a paragraph does not draw one. So the evidence
   sentence is lifted out of the passage onto its own rule, and the chosen
   answer carries the same rule — two ends of one trace, rhymed rather than
   connected by a drawn line, because a curve between them would have to be
   hand-placed against text that rewraps at every card width. */
export function ReadingDecisionTile() {
  return (
    <Tray tint="sage">
      {/* passage excerpt — deliberately dimmed. It is the haystack. */}
      <div className="reading-serif text-[13px] leading-[1.7] text-neutral-400">
        <p>
          Foraging bees orient themselves using sunlight together with polarised
          light patterns across the sky.
        </p>
      </div>

      {/* The needle, lifted onto its own rule. */}
      <p className="tile-mark reading-serif mt-2 border-l-[3px] border-[var(--green)] py-1 pl-3 text-[13px] leading-[1.7] text-neutral-900">
        When heavy cloud obscures the sun, workers navigate instead by landmarks
        memorised on earlier flights.
      </p>

      <div className="reading-serif mt-2 text-[13px] leading-[1.7] text-neutral-400">
        <p>Over one season the Würzburg team tracked three hundred marked individuals.</p>
      </div>

      <div className="mt-5 border-t border-neutral-100 pt-5">
        <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-neutral-400">
          Question 7
        </p>
        <p className="mt-1.5 text-[14.5px] font-medium leading-snug text-neutral-900">
          Bees can still find their way on overcast days.
        </p>

        {/* The three options land left to right; the pointer presses the one
            the lifted line proves, a beat after they settle. */}
        <div className="relative mt-4 flex flex-wrap gap-2">
          <span
            style={{ "--i": 0 } as React.CSSProperties}
            className="tile-rise relative rounded-full bg-[var(--green-tint)] px-3.5 py-1.5 text-[12.5px] font-semibold text-[var(--green-deep)] ring-2 ring-[var(--green)]"
          >
            True
            <Cursor className="-bottom-5 left-8" at={2} />
          </span>
          <span
            style={{ "--i": 1 } as React.CSSProperties}
            className="tile-rise rounded-full border border-neutral-200 px-3.5 py-1.5 text-[12.5px] font-medium text-neutral-500"
          >
            False
          </span>
          <span
            style={{ "--i": 2 } as React.CSSProperties}
            className="tile-rise rounded-full border border-neutral-200 px-3.5 py-1.5 text-[12.5px] font-medium text-neutral-500"
          >
            Not given
          </span>
        </div>

        {/* The trace, named. The rule colour is the link. */}
        <p
          style={{ "--i": 3 } as React.CSSProperties}
          className="tile-rise mt-3.5 flex items-center gap-2 text-[11px] text-neutral-400"
        >
          <span className="h-2.5 w-[3px] shrink-0 rounded-full bg-[var(--green)]" aria-hidden />
          Traced to the marked line in the passage
        </p>
      </div>
    </Tray>
  );
}

/* ── Tile 2 — Listening: karaoke transcript + the gap being filled ─────────
   The played-through part of the waveform and the spoken-so-far words share
   one playhead, so the frame reads as a single moment in the audio: the
   answer word is being said right now, and it's going into the gap. */

// Fixed heights — a real envelope, and stable across server/client renders.
const WAVE = [
  3, 5, 4, 7, 9, 6, 11, 8, 13, 10, 15, 12, 9, 14, 17, 12, 8, 11, 6, 9,
  13, 16, 11, 7, 10, 5, 8, 12, 15, 9, 6, 10, 7, 4, 8, 5, 9, 6, 4, 3,
];
const PLAYED = 22; // playhead index — also where the karaoke line stops

const LINE = [
  { w: "The", spoken: true },
  { w: "guided", spoken: true },
  { w: "tour", spoken: true },
  { w: "sets", spoken: true },
  { w: "off", spoken: true },
  { w: "from", spoken: true },
  { w: "the", spoken: true },
  { w: "north", now: true },
  { w: "entrance", spoken: false },
  { w: "at", spoken: false },
  { w: "half", spoken: false },
  { w: "past", spoken: false },
  { w: "nine.", spoken: false },
];

export function ListeningKaraokeTile() {
  return (
    <Tray tint="sky">
      {/* transport */}
      <div className="flex items-center gap-3">
        <span
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[var(--green)]"
          aria-hidden
        >
          <svg viewBox="0 0 24 24" className="ml-0.5 h-3.5 w-3.5 fill-white">
            <path d="M6 3.5 L20 12 L6 20.5 Z" />
          </svg>
        </span>
        {/* The pin is the row's promise — "the exact second the answer went
            past you" — so the clock is placed *on* the bar it refers to rather
            than parked in the corner where it is just a duration. Positioned
            off the same PLAYED index that ends the green, so the mark cannot
            drift away from the playhead it labels. */}
        <span className="relative flex h-9 flex-1 items-end gap-[3px]" aria-hidden>
          <span
            style={{ "--i": WAVE.length, left: `${(PLAYED / WAVE.length) * 100}%` }as React.CSSProperties}
            className="tile-pop absolute -top-1 z-10 -translate-x-1/2 whitespace-nowrap rounded-full bg-[var(--green-deep)] px-1.5 py-px font-mono text-[9.5px] font-semibold tabular-nums text-white"
          >
            0:38
          </span>
          {WAVE.map((h, i) => (
            <span
              key={i}
              /* Only the played bars carry `--i`: the sweep is the playhead
                 travelling, so the grey tail ahead of it must already be
                 standing there rather than growing in behind. */
              style={
                { height: `${h * 2}px`, ...(i < PLAYED ? { "--i": i } : null) } as React.CSSProperties
              }
              className={`w-[3px] shrink-0 rounded-full ${
                i < PLAYED ? "tile-wave bg-[var(--green)]" : "bg-neutral-200"
              }`}
            />
          ))}
        </span>
        <span className="shrink-0 font-mono text-[11px] tabular-nums text-neutral-300">
          1:12
        </span>
      </div>

      {/* karaoke line — lit word by word as it plays */}
      <p className="mt-5 text-[14.5px] leading-[1.9]">
        {LINE.map((t, i) => (
          <span
            key={i}
            /* Spoken words light in the order they were said. The unspoken tail
               is already grey on the page — it is not "not yet animated", it is
               audio that has not happened. */
            style={t.spoken || t.now ? ({ "--i": i } as React.CSSProperties) : undefined}
            className={
              t.now
                ? "tile-word rounded bg-[var(--green-tint)] px-1 py-0.5 font-semibold text-[var(--green-deep)]"
                : t.spoken
                  ? "tile-word text-neutral-900"
                  : "text-neutral-300"
            }
          >
            {t.w}{" "}
          </span>
        ))}
      </p>

      {/* The two controls the row's copy promises, and the two the dictation
          screen actually has (`podcast/[id]/dictation-practice.tsx` seeks to a
          line's own start time and drops playbackRate to 0.75). The lightest
          tile on the page had ~190px of slack against the shared card height;
          filling it with the feature the headline already claims is a better
          answer than padding, and it stops "replay any line" being a sentence
          with nothing under it. */}
      <div
        style={{ "--i": 10 } as React.CSSProperties}
        className="tile-rise mt-4 flex items-center gap-2"
      >
        <span className="inline-flex items-center gap-1.5 rounded-full border border-neutral-200 px-2.5 py-1 text-[11px] font-medium text-neutral-600">
          <svg viewBox="0 0 24 24" className="h-3 w-3 stroke-current" fill="none" strokeWidth="2.5" aria-hidden>
            <path d="M4 13a8 8 0 1 0 2-5.3" strokeLinecap="round" />
            <path d="M4 4v5h5" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
          Replay line
        </span>
        <span className="rounded-full border border-neutral-200 px-2.5 py-1 text-[11px] font-medium tabular-nums text-neutral-600">
          0.75&times;
        </span>
      </div>

      {/* the gap taking the word that's being said */}
      <div className="mt-5 border-t border-neutral-100 pt-5">
        <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-neutral-400">
          Question 3
        </p>
        <p className="mt-2 flex flex-wrap items-center gap-x-1.5 gap-y-2 text-[14.5px] leading-snug text-neutral-900">
          Tour departs from the
          <span
            /* Lands after the word is said upstairs — the answer arriving
               *because* of the audio is the whole frame. */
            style={{ "--i": 8 } as React.CSSProperties}
            className="tile-rise inline-flex min-w-[5.5rem] items-center rounded-md border-2 border-[var(--green)] bg-white px-2 py-1 text-[13.5px] font-semibold text-neutral-900"
          >
            north
            <span className="ml-px h-[15px] w-[1.5px] animate-pulse bg-neutral-900" />
          </span>
          entrance.
        </p>
      </div>
    </Tray>
  );
}

/* ── Tile 3 — Study plan: the route *re-cut* after a missed day ───────────
   A checklist is the one thing on this page any note app could draw, and it
   is not what the row claims. The claim is that the plan re-plans itself, so
   the frame has to catch it in the act: the card names the day that was
   missed, and the task it moved is carried on the live row, tagged with where
   it came from. Two cleared tasks above it are what makes the recut legible —
   a plan that only shows what is next is not visibly a plan at all. */

function Check() {
  return (
    <span
      className="flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-[var(--green)]"
      aria-hidden
    >
      <svg viewBox="0 0 24 24" className="h-2.5 w-2.5 stroke-white" fill="none" strokeWidth="3.5">
        <path d="M5 12.5 L10 17.5 L19 7" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    </span>
  );
}

export function StudyPlannerTile() {
  return (
    <Tray tint="sand">
      <div className="flex items-baseline justify-between gap-3">
        <p className="text-[13.5px] font-semibold text-neutral-900">Today&rsquo;s route</p>
        <span className="shrink-0 rounded-full bg-neutral-100 px-2 py-0.5 text-[10.5px] font-medium tabular-nums text-neutral-500">
          134 days to test day
        </span>
      </div>

      {/* The recut, stated before the list it explains. Without this line the
          card is a to-do list; with it, the list is the output of a decision. */}
      <p
        style={{ "--i": 0 } as React.CSSProperties}
        className="tile-rise mt-2 flex items-center gap-1.5 text-[11px] font-medium text-[var(--green-deep)]"
      >
        <svg viewBox="0 0 24 24" className="h-3 w-3 shrink-0 stroke-current" fill="none" strokeWidth="2.5" aria-hidden>
          <path d="M20 11A8 8 0 1 0 18 16.5" strokeLinecap="round" />
          <path d="M20 5v6h-6" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
        Re-planned this morning — you missed Tuesday
      </p>

      <div className="mt-3 flex items-center gap-2.5">
        <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-neutral-100">
          <span className="tile-x block h-full w-1/2 rounded-full bg-[var(--green)]" />
        </span>
        <span className="shrink-0 text-[10.5px] font-semibold tabular-nums text-neutral-400">
          2/4
        </span>
      </div>

      <ul className="mt-4 space-y-2">
        {[
          ["Reading · Matching Headings", "20m"],
          ["Vocabulary review", "10m"],
        ].map(([title, time], i) => (
          <li
            key={title}
            style={{ "--i": i + 1 } as React.CSSProperties}
            className="tile-rise flex items-center gap-2.5 px-0.5"
          >
            <Check />
            <span className="flex-1 text-[13px] text-neutral-400 line-through decoration-neutral-300">
              {title}
            </span>
            <span className="text-[11px] tabular-nums text-neutral-300">{time}</span>
          </li>
        ))}

        {/* The live one — it carries both halves of the claim: the task the
            missed day pushed here, and the reason the plan picked it. */}
        <li
          style={{ "--i": 3 } as React.CSSProperties}
          className="tile-rise relative rounded-lg bg-[var(--green-tint)] p-3 ring-2 ring-[var(--green)]"
        >
          <div className="flex items-center gap-2.5">
            <span className="flex-1">
              <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
                <span className="text-[13px] font-semibold text-neutral-900">
                  Listening · Note Completion
                </span>
                <span className="rounded-full bg-white/70 px-1.5 py-px text-[9.5px] font-bold uppercase tracking-[0.08em] text-[var(--green-deep)]">
                  moved from Tue
                </span>
              </span>
              <span className="mt-0.5 block text-[11px] font-medium text-[var(--green-deep)]">
                Your weakest — band 5.5 across 3 sessions
              </span>
            </span>
            <span className="relative shrink-0 rounded-full bg-[var(--green)] px-3 py-1 text-[11.5px] font-semibold text-white">
              Start
              <Cursor className="-bottom-5 left-6" at={3} />
            </span>
          </div>
        </li>

        <li
          style={{ "--i": 4 } as React.CSSProperties}
          className="tile-rise flex items-center gap-2.5 px-0.5 pt-0.5"
        >
          <span className="h-4 w-4 shrink-0 rounded-full border-[1.5px] border-neutral-200" aria-hidden />
          <span className="flex-1 text-[13px] text-neutral-400">Writing Task 2</span>
          <span className="text-[11px] tabular-nums text-neutral-300">40m</span>
        </li>
      </ul>
    </Tray>
  );
}

/* ── Tile 4 — Streak and XP: what the streak is actually made of ───────────
   Tick-boxes for a week said nothing an app-store screenshot couldn't: the
   streak number and a row of checks are the same claim twice. So the middle
   band is a real XP histogram — effort visibly varies day to day and the run
   holds anyway, which is the honest picture of a study habit — and the log
   underneath names actual IELTS sessions, so the card can only belong to
   this product.

   No cursor. The move already happened; the +XP chip on today's bar is the
   thing in motion. */

// Sun–Sat XP. Uneven on purpose — a flat week would look fabricated.
const XP_WEEK: { d: string; xp: number }[] = [
  { d: "S", xp: 60 },
  { d: "M", xp: 95 },
  { d: "T", xp: 40 },
  { d: "W", xp: 75 },
  { d: "T", xp: 110 },
  { d: "F", xp: 65 },
  { d: "S", xp: 50 }, // today, still climbing
];
const XP_MAX = 110;
const TODAY = XP_WEEK.length - 1;

const LOG = [
  { when: "Today", what: "Listening · Note Completion", xp: 50, live: true },
  { when: "Fri", what: "Reading · True/False/Not Given", xp: 65 },
  { when: "Thu", what: "Cambridge 18 · full mock", xp: 110 },
];

export function StreakTile() {
  return (
    <Tray tint="sage">
      <div className="flex items-start justify-between gap-4">
        <div className="flex items-center gap-2.5">
          <svg viewBox="0 0 24 24" className="h-9 w-9 shrink-0" aria-hidden>
            <path
              d="M13.5 2c.3 3.2-1.4 4.6-2.9 6C9 9.5 7.5 11 7.5 14a6.5 6.5 0 0 0 13 0c0-3.4-2-5.3-3.4-7.2-.4 1-1.1 1.8-2 2.3.4-2.9-.6-5.6-1.6-7.1Z"
              fill="url(#flame)"
            />
            <defs>
              <linearGradient id="flame" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0" stopColor="#ffb020" />
                <stop offset="1" stopColor="#f6631e" />
              </linearGradient>
            </defs>
          </svg>
          <span>
            <span className="flex items-baseline gap-1.5">
              <span className="text-[27px] font-bold leading-none tracking-tight tabular-nums text-neutral-900">
                12
              </span>
              <span className="text-[13px] font-medium text-neutral-500">day streak</span>
            </span>
            <span className="mt-1 block text-[11px] text-neutral-400">
              47 drills · 3 mock tests
            </span>
          </span>
        </div>
        {/* A level badge states a fact; a level *bar* states a direction. The
            row claims levels mark how far you have come, which only reads if
            the card also shows how far is left. */}
        <span className="shrink-0 text-right">
          <span className="rounded-full bg-[var(--green-tint)] px-2.5 py-1 text-[10.5px] font-bold text-[var(--green-deep)]">
            Level 5
          </span>
          <span className="mt-2 flex items-center justify-end gap-1.5">
            <span className="block h-1 w-12 overflow-hidden rounded-full bg-neutral-100">
              <span className="tile-x block h-full w-[70%] rounded-full bg-[var(--green)]" />
            </span>
            {/* Real arithmetic, not a plausible-looking number: `levels.ts` puts
                level 5 at 1,600 XP and level 6 at 2,500, so the band is 900
                wide and 70% along leaves 270 to run. A landing page inventing
                a curve the product does not use is the same class of error as
                inventing a fee. */}
            <span className="whitespace-nowrap text-[9.5px] font-medium tabular-nums text-neutral-400">
              270 XP to go
            </span>
          </span>
        </span>
      </div>

      {/* XP per day — the streak, shown as the work behind it */}
      <div className="relative mt-6 flex h-[72px] items-end gap-1.5">
        {XP_WEEK.map((day, i) => (
          <span key={i} className="flex h-full flex-1 flex-col items-center justify-end gap-1.5">
            {/* The chip is the one thing on this card still in motion, so it
                lands after the whole week has been drawn under it. */}
            {i === TODAY && (
              <span
                style={{ "--i": XP_WEEK.length } as React.CSSProperties}
                className="tile-pop mb-0.5 rotate-[-6deg] whitespace-nowrap rounded-full bg-[var(--green)] px-2 py-0.5 text-[10px] font-bold text-white shadow-[0_4px_12px_-2px_var(--brand-glow)]"
              >
                +50
              </span>
            )}
            <span
              className="tile-y w-full rounded-[3px]"
              style={
                {
                  height: `${(day.xp / XP_MAX) * 100}%`,
                  background: i === TODAY ? "var(--green)" : "#a5e3c0",
                  "--i": i,
                } as React.CSSProperties
              }
            />
          </span>
        ))}
      </div>
      <div className="mt-1.5 flex gap-1.5">
        {XP_WEEK.map((day, i) => (
          <span
            key={i}
            className={`flex-1 text-center text-[10px] ${
              i === TODAY ? "font-bold text-[var(--green-deep)]" : "font-medium text-neutral-400"
            }`}
          >
            {day.d}
          </span>
        ))}
      </div>

      {/* what those bars actually were */}
      <ul className="mt-5 space-y-2 border-t border-neutral-100 pt-4">
        {LOG.map((s, i) => (
          <li
            key={s.what}
            style={{ "--i": XP_WEEK.length + 1 + i } as React.CSSProperties}
            className="tile-rise flex items-baseline gap-3"
          >
            <span className="w-9 shrink-0 text-[10.5px] font-semibold uppercase tracking-wide text-neutral-400">
              {s.when}
            </span>
            <span
              className={`flex-1 truncate text-[12.5px] ${
                s.live ? "font-semibold text-neutral-900" : "text-neutral-500"
              }`}
            >
              {s.what}
            </span>
            <span
              className={`shrink-0 text-[11.5px] font-semibold tabular-nums ${
                s.live ? "text-[var(--green-deep)]" : "text-neutral-400"
              }`}
            >
              +{s.xp}
            </span>
          </li>
        ))}
      </ul>
    </Tray>
  );
}

/* ── Tile 5 — AI marking: the four reasons, on the scale they're scored on ─
   Every AI grader on the internet draws four progress bars. Bars are the
   wrong mark for a band: a bar's length is measured from zero, and band 0 is
   not a thing anybody is ever given — so three quarters of each bar carries
   no information, and four bars of near-identical length is exactly the shape
   that hides the one finding on the card.

   So: one shared 5–9 axis, one dot per criterion, and a guide line at the
   overall band. Now the card's subject is a *distance* — the amber dot
   sitting visibly left of the guide, which is the sentence "this is the one
   dragging your band down" drawn rather than written. Dispersion is the
   information a band breakdown actually carries, and it is the thing four
   bars cannot show.

   Two colours here, and only here: green for the criteria carrying the band,
   amber for the one costing it.

   The quoted rewrite at the bottom is the part no competitor can fake — it
   proves the marking read *this* essay, not a generic rubric. */

const AMBER = "#e39412";

/** The axis the dots live on. Below 5 no band breakdown is ever returned and
    above 9 nothing exists, so the scale is the real one rather than 0–9. */
const BAND_MIN = 5;
const BAND_MAX = 9;
const OVERALL = 7.0;

/** Position on the shared axis, as a percentage. */
function bandX(band: number): number {
  return ((band - BAND_MIN) / (BAND_MAX - BAND_MIN)) * 100;
}

const CRITERIA: { name: string; band: number; weak?: boolean }[] = [
  { name: "Task Response", band: 7.5 },
  { name: "Coherence & Cohesion", band: 7.0 },
  { name: "Lexical Resource", band: 6.0, weak: true },
  { name: "Grammatical Range", band: 7.5 },
];

export function AiMarkingTile() {
  return (
    <Tray tint="sand">
      <div className="flex items-start justify-between gap-4">
        <div>
          <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-neutral-400">
            Writing Task 2
          </p>
          <p className="mt-1.5 text-[13px] font-medium text-neutral-500">
            Marked against the official descriptors
          </p>
        </div>
        <div className="shrink-0 text-right">
          <span className="block text-[32px] font-bold leading-none tracking-tight tabular-nums text-neutral-900">
            {OVERALL.toFixed(1)}
          </span>
          <span className="mt-1.5 block text-[10.5px] font-medium text-neutral-400">
            Overall band
          </span>
        </div>
      </div>

      {/* The plot. Four lanes over one axis, so a criterion is read by where
          it sits rather than by how long it is.

          A grid rather than four flex rows precisely so the guide line can be
          one element: it is a single grid item in the lane column spanning
          every row, which is the only way to draw a datum across four lanes
          without hand-computing where the column starts. */}
      <div className="mt-6 grid grid-cols-[7.75rem_1fr_1.75rem] items-center gap-x-3 gap-y-2.5">
        {/* The overall band, drawn through every lane. It is what the four
            dots average to, so it belongs behind them as a datum — not in the
            legend, where the reader would have to hold it in their head to see
            which criterion is short of it. */}
        <span
          /* Spelled out rather than `row-end-[-1]`: a negative grid line in an
             arbitrary Tailwind value does not survive to CSS, and the datum
             silently collapsed onto the first lane. */
          style={{ gridColumnStart: 2, gridRow: `1 / ${CRITERIA.length + 1}` }}
          className="pointer-events-none relative h-full"
          aria-hidden
        >
          <span
            className="absolute inset-y-0 w-px border-l border-dashed border-neutral-300"
            style={{ left: `${bandX(OVERALL)}%` }}
          />
        </span>

        {CRITERIA.map((c, i) => (
          <React.Fragment key={c.name}>
            <span
              className={`col-start-1 text-[11.5px] leading-tight ${
                c.weak ? "font-semibold text-neutral-900" : "text-neutral-500"
              }`}
              style={{ gridRowStart: i + 1 }}
            >
              {c.name}
            </span>

            {/* The lane. A hairline is the scale; the dot is the score. `--i`
                puts the weak one last in the sequence — the finding arrives
                after the survey, not in the middle of it. */}
            <span className="relative col-start-2 h-4" style={{ gridRowStart: i + 1 }}>
              <span
                className="absolute inset-x-0 top-1/2 h-px -translate-y-1/2 bg-neutral-100"
                aria-hidden
              />
              <span
                className="tile-pop absolute top-1/2 h-[9px] w-[9px] -translate-x-1/2 -translate-y-1/2 rounded-full ring-[2.5px] ring-white"
                style={
                  {
                    left: `${bandX(c.band)}%`,
                    background: c.weak ? AMBER : "var(--green)",
                    "--i": c.weak ? CRITERIA.length : i,
                  } as React.CSSProperties
                }
              />
            </span>

            <span
              className="tile-rise col-start-3 text-right text-[11.5px] font-semibold tabular-nums"
              style={
                {
                  gridRowStart: i + 1,
                  color: c.weak ? AMBER : "#0c1711",
                  "--i": c.weak ? CRITERIA.length : i,
                } as React.CSSProperties
              }
            >
              {c.band.toFixed(1)}
            </span>
          </React.Fragment>
        ))}

        {/* The scale, named once at the foot rather than per lane. */}
        <span className="relative col-start-2 h-3" style={{ gridRowStart: CRITERIA.length + 1 }}>
          {[5, 6, 7, 8, 9].map((b) => (
            <span
              key={b}
              className="absolute top-0 -translate-x-1/2 text-[9px] font-medium tabular-nums text-neutral-300"
              style={{ left: `${bandX(b)}%` }}
            >
              {b}
            </span>
          ))}
        </span>
      </div>

      {/* the fix, quoted from the essay that was just submitted */}
      <div
        style={{ "--i": CRITERIA.length + 1 } as React.CSSProperties}
        className="tile-rise mt-4 rounded-lg bg-neutral-50 p-3.5"
      >
        <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-neutral-400">
          Costing you lexical resource
        </p>
        <p className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-[13px] leading-relaxed">
          <span className="text-neutral-400 line-through decoration-neutral-300">
            a very big problem
          </span>
          <span className="text-neutral-300" aria-hidden>
            →
          </span>
          <span className="font-semibold text-[var(--green-deep)]">a pressing concern</span>
        </p>
      </div>
    </Tray>
  );
}

/* ── Tile 6 — Destinations: what the band actually opens ───────────────────
   The one frame that makes prep and admission the same product. Every
   /admission country track carries the same three-cell strip — annual fee,
   the exam score asked for, the deadline — precisely so a student can read
   down a column and compare destinations. This is that strip, four countries
   deep, read against one band.

   Türkiye at 6.0 and Korea at 5.5 are open at the band shown; Germany asks
   6.5 and is dimmed with the half-band it is short. That gap is the whole
   tile: a score is not a certificate, it is a door list, and the half-band
   between two of these rows is a different life.

   ── Where the figures come from ──────────────────────────────────────────
   `admissionFor()` — the same frozen join `/kasb` uses to send a salary row
   to its admission package, re-derived from `ADMISSION_PACKAGES` by
   `npm run kasb:admission-map` and pinned against drift by `kasb.test.ts`.
   Nothing here is a second copy of a fee or a cut-off, so the landing cannot
   quote last year's numbers after a package is updated.

   Reading the exam name off the row rather than printing "IELTS" is not
   pedantry: seven of the twenty-three destinations are gated on German,
   JLPT, HSK or TOEFL instead. `landing-facts.test.ts` holds the four rows
   below to IELTS-gated countries, because the band comparison at the top of
   the card is only meaningful for those.

   ── What the flags cost ──────────────────────────────────────────────────
   `COUNTRIES` names all 23 flag components in one object, so importing
   `FlagChip` ships every flag, not the four drawn here — measured at ~13KB
   gzipped for the chunk that carries them, against 339KB gzipped for the
   whole landing. Taken on purpose: the alternative is a second set of flags
   drawn for this tile, and the file's own header explains why one country
   must never have two geometries. If a perf pass ever needs it back, the fix
   is per-country named exports there, not a private copy here. */

const READER_BAND = 6.0;

/** Uzbek deadline months, glossed for the English page. `15-iyul` keeps its
    day: the gloss splits on the hyphen rather than matching whole strings. */
const MONTH_EN: Record<string, string> = {
  yanvar: "Jan",
  fevral: "Feb",
  mart: "Mar",
  aprel: "Apr",
  may: "May",
  iyun: "Jun",
  iyul: "Jul",
  avgust: "Aug",
  sentyabr: "Sep",
  oktyabr: "Oct",
  noyabr: "Nov",
  dekabr: "Dec",
};

function deadlineEn(uz: string): string {
  const [a, b] = uz.split("-");
  const month = MONTH_EN[(b ?? a).toLowerCase()];
  if (!month) return uz;
  return b ? `${month} ${a}` : month;
}

/** The four rows, in the order the band opens them. Türkiye and Korea are the
    cheapest doors an Uzbek student can actually walk through, Italy is the one
    the cursor takes, Germany is the one half a band away. */
const DESTINATIONS: CountryCode[] = ["tr", "kr", "it", "de"];

export function CountryCompareTile() {
  /* Sorted by what each destination asks for, which turns the list into a
     scale: the reader's band is then a single line drawn across it, and every
     row is either above that line or below it. A list in arbitrary order can
     only say "this one is open, this one is not", four times over; a sorted
     one says "here is where you stand", once. */
  const rows = DESTINATIONS.map((code) => {
    const link = admissionFor(code);
    return { code, name: COUNTRIES[code].name, link };
  })
    .filter((r): r is { code: CountryCode; name: string; link: AdmissionLink } => !!r.link)
    .sort((a, b) => Number(a.link.langValue) - Number(b.link.langValue));

  const open = rows.filter((r) => Number(r.link.langValue) <= READER_BAND).length;

  return (
    <Tray tint="sky">
      <div className="flex items-baseline justify-between gap-4">
        <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-neutral-400">
          Your band
        </p>
        <p className="text-[10.5px] font-medium text-neutral-400">23 destinations</p>
      </div>
      <p className="mt-1 flex items-baseline gap-2">
        <span className="text-[27px] font-bold leading-none tracking-tight tabular-nums text-neutral-900">
          {READER_BAND.toFixed(1)}
        </span>
        <span className="text-[12.5px] font-medium text-neutral-500">
          opens {open} of these {rows.length}
        </span>
      </p>

      <ul className="mt-5 space-y-px border-t border-neutral-100 pt-1">
        {rows.map((r, i) => {
          const isOpen = Number(r.link.langValue) <= READER_BAND;
          const short = (Number(r.link.langValue) - READER_BAND).toFixed(1);
          /* The waterline sits between the last row the band opens and the
             first it does not. Half a band is the whole headline of this row,
             so it is drawn as a distance the eye crosses rather than as two
             numbers the reader has to subtract. */
          const waterline = i === open;
          return (
            <React.Fragment key={r.code}>
              {waterline && (
                <li
                  style={{ "--i": rows.length } as React.CSSProperties}
                  className="tile-rise relative flex items-center gap-2 py-1.5"
                  aria-hidden
                >
                  <span className="h-px flex-1 bg-[var(--green)]/40" />
                  <span className="shrink-0 text-[9.5px] font-bold uppercase tracking-[0.1em] text-[var(--green-deep)]">
                    Your band reaches to here
                  </span>
                  <span className="h-px w-4 bg-[var(--green)]/40" />
                </li>
              )}
              <li
                style={{ "--i": i } as React.CSSProperties}
                className={`tile-rise relative flex items-center gap-3 rounded-lg px-1.5 py-2.5 ${
                  isOpen ? "" : "opacity-55"
                }`}
              >
                <FlagChip code={r.code} className="h-[15px] w-[22px] shrink-0" />

                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[13.5px] font-medium leading-tight text-neutral-900">
                    {r.name}
                  </span>
                  <span className="mt-0.5 block text-[11px] leading-tight text-neutral-400">
                    {r.link.tuition} a year · apply by {deadlineEn(r.link.deadline)}
                  </span>
                </span>

                {/* The exam cell is the only thing that changes state down the
                    column, so it carries all of the colour. A closed row states
                    the distance, not the requirement — "+0.5" is actionable;
                    "6.5" is a number the reader has to subtract for themselves. */}
                {isOpen ? (
                  <span className="relative shrink-0 rounded-full bg-[var(--green-tint)] px-2.5 py-1 text-[11px] font-semibold tabular-nums text-[var(--green-deep)]">
                    {r.link.langLabelEn} {r.link.langValue}
                    {/* The last row the band opens is the one the cursor takes. */}
                    {i === open - 1 && <Cursor className="-bottom-5 left-7" at={3} />}
                  </span>
                ) : (
                  <span className="shrink-0 rounded-full border border-neutral-200 px-2.5 py-1 text-[11px] font-semibold tabular-nums text-neutral-500">
                    +{short} to open
                  </span>
                )}
              </li>
            </React.Fragment>
          );
        })}
      </ul>

      <p className="mt-3 border-t border-neutral-100 pt-3 text-[10px] leading-tight text-neutral-400">
        Published 2025/26 ranges. Each track carries the fee, the scholarship
        route and the visa step in full.
      </p>
    </Tray>
  );
}

/* ── Tile 7 — The career map: the job at the end of the degree ─────────────
   A fragment of one /kasb field. The map's encodings survive the crop intact
   because they are the content: height is years of experience, an edge is a
   move people actually make, and colour says where you can sit — remote from
   Tashkent, in the country you moved to, or only by moving again.

   The branch shown is the data branch of the IT map, chosen because it is the
   one that spans all three colours honestly: a support desk you can walk into
   locally, analyst and engineer work you can do remotely from Uzbekistan, and
   an ML job that in this data is reachable only by leaving. A crop that showed
   three green nodes would carry the legend without carrying its point.

   ── Why this tile carries three colours ──────────────────────────────────
   Everywhere else on this page `--green` is the only saturated hue and amber
   appears once, in AiMarkingTile, to mark the criterion dragging a band down.
   Here colour is not decoration or emphasis — it is the map's data channel,
   the same one KIND_META paints in the product. A one-colour crop would be a
   map that has stopped saying anything, so the encoding comes across whole.

   ── Why nothing here is a number ─────────────────────────────────────────
   Two traps, and the first one caught this tile in draft. Job answers are
   *researched*, and the research is merged over the field module at load
   (`content.ts`) — so the "~10 months" written in `it.ts` is pre-research
   prose the product itself no longer prints (the merged answer is "14–24
   months self-study or 3–4 years Bachelor's"). Quoting a field module by eye
   is how a landing page ends up contradicting the page it links to. Second,
   every job carries a pay row, but `PAY_SOURCED` is still false and /kasb
   labels those figures as samples on its own hub; a sample figure is fine
   inside a product that says so and reads as a promise on a landing page.

   So the plate shows only what is structured and exact — the degree flag and
   the `kind` enum — plus one sentence quoted verbatim from the researched
   English note, which is the tile's whole argument for why an IELTS platform
   is the right place to be reading a career map at all.
   `landing-facts.test.ts` pins the quote against the merged content. */

const KIND_COLOR = {
  /* KIND_META in src/data/kasb/layout.ts, resolved to literals — the landing
     is outside the themed token scope those `var(--color-*)` names live in. */
  remote: "var(--green)",
  local: "#4a90d9",
  abroad: "#e39412",
} as const;

type NodeKind = keyof typeof KIND_COLOR;

/** Percent coordinates in the crop box. Rows are years: 0, ~2, ~5.

    Ids are the map's own job ids, not labels invented for the tile, so
    `landing-facts.test.ts` can prove every node drawn here is still a job in
    the IT field, still carries the colour drawn against it, and that every
    edge is a move the map actually makes.

    Two nodes per row, not three. Three fitted the desktop card and collided at
    the ~247px the card gets on a phone, where the labels are `nowrap` and the
    plates centre on their own x. Two rows of two with a converging cap reads
    the same and cannot overlap at any width this page renders at.

    Labels are the English gloss: the map itself names jobs in Uzbek and has no
    English name for them, but this page is English and a half-translated node
    would read as a bug rather than as authenticity. */
const MAP_NODES: { id: string; label: string; kind: NodeKind; x: number; y: number }[] = [
  { id: "texnik-yordam", label: "Tech support", kind: "local", x: 20, y: 86 },
  { id: "data-analitik", label: "Data analyst", kind: "remote", x: 72, y: 86 },
  { id: "devops-muhandis", label: "DevOps", kind: "remote", x: 18, y: 50 },
  { id: "data-engineer", label: "Data engineer", kind: "remote", x: 74, y: 50 },
  { id: "ml-muhandis", label: "ML engineer", kind: "abroad", x: 58, y: 13 },
];

/** Every edge here is in IT_EDGES — no invented progressions. */
const MAP_EDGES: [string, string][] = [
  ["texnik-yordam", "devops-muhandis"],
  ["data-analitik", "data-engineer"],
  ["data-engineer", "ml-muhandis"],
];

const NODE_AT = Object.fromEntries(MAP_NODES.map((n) => [n.id, n]));

/** The node the cursor has opened, and the plate under the map. */
const SELECTED = "data-analitik";

export function CareerMapTile() {
  return (
    <Tray tint="sand">
      <div className="flex items-baseline justify-between gap-3">
        <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-neutral-400">
          IT · 21 jobs
        </p>
        <ul className="flex list-none items-center gap-2.5">
          {(
            [
              ["remote", "Remote"],
              ["local", "In country"],
              ["abroad", "Move"],
            ] as const
          ).map(([kind, label]) => (
            <li key={kind} className="flex items-center gap-1 text-[9.5px] font-medium text-neutral-400">
              <span
                className="h-1.5 w-1.5 rounded-full"
                style={{ background: KIND_COLOR[kind] }}
                aria-hidden
              />
              {label}
            </li>
          ))}
        </ul>
      </div>

      {/* The crop. `overflow-visible` on the SVG is deliberate: edges are drawn
          between node centres in the same percent space the plates are placed
          in, so a line leaving the box at the top must not be clipped mid-run.

          The left rail names what height has always meant here. Without it the
          map reads as a diagram of unrelated jobs; with it, every edge is a
          climb and the reader can see what the climb costs in years — which is
          the actual question somebody picking a field is asking. */}
      <div className="relative mt-4 h-[152px] pl-9">
        <span
          className="pointer-events-none absolute inset-y-0 left-0 w-9 text-[9px] font-medium tabular-nums text-neutral-300"
          aria-hidden
        >
          {[
            { y: 13, label: "5+ yrs" },
            { y: 50, label: "~2 yrs" },
            { y: 86, label: "0 yrs" },
          ].map((t) => (
            <span
              key={t.label}
              className="absolute left-0 -translate-y-1/2 whitespace-nowrap"
              style={{ top: `${t.y}%` }}
            >
              {t.label}
            </span>
          ))}
        </span>
        <svg
          viewBox="0 0 100 100"
          preserveAspectRatio="none"
          className="absolute inset-0 h-full w-full overflow-visible"
          aria-hidden
        >
          {MAP_EDGES.map(([from, to], i) => {
            const a = NODE_AT[from];
            const b = NODE_AT[to];
            return (
              <line
                key={`${from}-${to}`}
                x1={a.x}
                y1={a.y}
                x2={b.x}
                y2={b.y}
                stroke="#d8dbd6"
                strokeWidth="1"
                vectorEffect="non-scaling-stroke"
                /* Normalising every edge to 100 units lets one dash length
                   draw them all in step — without it a long move would still
                   be drawing while a short one had finished, and the map would
                   read as ranked rather than connected. */
                pathLength="100"
                style={{ "--i": i } as React.CSSProperties}
                className="tile-edge"
              />
            );
          })}
        </svg>

        {MAP_NODES.map((n, i) => {
          const selected = n.id === SELECTED;
          return (
            <span
              key={n.id}
              /* Nodes follow their own edges in, and the opened one comes last.
                 `tile-rise` is not used here: these are centred with a
                 translate, and a second transform on the same element would
                 overwrite it — so the entrance is opacity only. */
              className={`tile-node absolute -translate-x-1/2 -translate-y-1/2 whitespace-nowrap rounded-full border bg-white px-2 py-[3px] text-[10px] font-medium leading-none ${
                selected
                  ? "border-transparent font-semibold text-neutral-900 shadow-[0_2px_8px_-2px_rgba(12,23,17,0.25)] ring-2 ring-[var(--green)]"
                  : "border-neutral-200 text-neutral-500"
              }`}
              style={
                {
                  left: `${n.x}%`,
                  top: `${n.y}%`,
                  "--i": selected ? MAP_NODES.length : i,
                } as React.CSSProperties
              }
            >
              <span
                className="mr-1 inline-block h-1.5 w-1.5 rounded-full align-middle"
                style={{ background: KIND_COLOR[n.kind] }}
                aria-hidden
              />
              {n.label}
              {selected && <Cursor className="-bottom-6 left-6" at={MAP_NODES.length} />}
            </span>
          );
        })}
      </div>

      {/* The plate the selected node opens. */}
      <div
        style={{ "--i": MAP_NODES.length + 2 } as React.CSSProperties}
        className="tile-rise mt-4 rounded-lg bg-neutral-50 p-3.5"
      >
        <p className="text-[13px] font-semibold leading-tight text-neutral-900">
          Data analyst
        </p>
        <ul className="mt-2.5 flex list-none gap-6">
          {[
            { k: "Degree", v: "Not required" },
            { k: "Work from", v: "Uzbekistan, remote" },
          ].map((f) => (
            <li key={f.k}>
              <span className="block text-[9.5px] font-semibold uppercase tracking-[0.12em] text-neutral-400">
                {f.k}
              </span>
              <span className="mt-0.5 block text-[11.5px] font-medium leading-tight text-neutral-800">
                {f.v}
              </span>
            </li>
          ))}
        </ul>
        <p className="mt-3 border-t border-neutral-200/70 pt-2.5 text-[9.5px] font-semibold uppercase tracking-[0.12em] text-neutral-400">
          On the English it needs
        </p>
        <p className="mt-1 text-[12px] leading-snug text-neutral-700">
          &ldquo;the idea that B1 English is enough is a myth&rdquo;
        </p>
      </div>
    </Tray>
  );
}

/*
  Every Writing question type, as the hub actually draws them.

  The one tile whose "real UI" is a *grid* rather than a single moment, and
  deliberately so: the claim is coverage — every shape the paper can set — and
  coverage is the one thing a single cropped screen cannot show. So the frame
  is six of the twelve type cards at card scale, and the reader counts.

  It also carries the distinction the tab itself is built on. The top four are
  Task 1, drawn as charts because Task 1 prints a picture; the bottom two are
  Task 2, drawn as pages of prose because Task 2 prints a question and asks
  for writing. Both halves are the same components the drill hub renders —
  `TypeArt` is imported, not redrawn — so this cannot drift from the product
  the way a screenshot would.
*/
const SHOWN_TYPES: ReadonlyArray<[slug: string, label: string]> = [
  ["bar-chart", "Bar chart"],
  ["line-graph", "Line graph"],
  ["pie-chart", "Pie chart"],
  ["map", "Map"],
  ["opinion", "Opinion"],
  ["problem-solution", "Problem & solution"],
];

export function WritingTypesTile() {
  return (
    <Tray tint="sky">
      <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-neutral-400">
        Writing · choose a type
      </p>

      <div className="mt-3.5 grid grid-cols-2 gap-2.5">
        {SHOWN_TYPES.map(([slug, label], i) => (
          <div
            key={slug}
            style={{ "--i": i } as React.CSSProperties}
            className="tile-rise overflow-hidden rounded-lg border border-neutral-200/80 bg-white"
          >
            <div className="flex h-[52px] items-center justify-center border-b border-neutral-100 bg-neutral-50/60 px-3 py-2">
              <TypeArt slug={slug} />
            </div>
            <p className="truncate px-2.5 py-1.5 text-[11.5px] font-medium text-neutral-700">{label}</p>
          </div>
        ))}
      </div>

      {/* The count is the point of the tile, so it is stated rather than
          implied by six cards. Pinned in `landing-facts.test.ts` against the
          type lists themselves. */}
      <p className="mt-4 border-t border-neutral-100 pt-4 text-[12px] leading-relaxed text-neutral-500">
        <span className="font-semibold text-neutral-900">7 Task 1 visuals</span> and{" "}
        <span className="font-semibold text-neutral-900">5 Task 2 question types</span>, each with its
        own deck.
      </p>
    </Tray>
  );
}
