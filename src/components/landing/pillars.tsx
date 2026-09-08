"use client";

import React from "react";
import Image from "next/image";

/**
 * "What Imora is" — the four decisions the platform carries, as concept cards.
 *
 * ── Why this section exists ────────────────────────────────────────────────
 * Imora is not a test-prep app. A student here makes four decisions in
 * sequence — what band, which country, which application, which job — and the
 * product has a surface for each: /tests and /drills, the 29 country tracks
 * under /admission, the mentoring beside them, and the 51 field maps at
 * /kasb. A visitor cannot infer any of that from the feature rows further
 * down; those prove individual capabilities (marking, karaoke, a shortlist)
 * and say nothing about scope. So this block sits directly under the hero and
 * answers the scope question once, in order, before the rows start proving
 * individual claims.
 *
 * It answers it with four cards and nothing else — no section heading, no
 * standfirst, no step numbers. The order is left to reading order, which is
 * what carries it: the cards run prepare → choose → get in → work, and a
 * reader crosses them in that sequence without being told to. The words that
 * used to say so out loud were a second copy of what the cards already are.
 *
 * ── Why the art is drawn here and not sourced ──────────────────────────────
 * The feature tiles (tiles.tsx, since deleted with the feature rows) froze
 * *real product UI*. These cards are
 * something else — they sit at concept altitude, so each carries a small
 * diagram of the idea itself: a band report, a shortlist narrowing, an
 * application timeline, a career ladder. Drawn inline in CSS because they are
 * a dozen elements each, they must recolour with the brand tokens, and a stock
 * drawing of "admission" would say less than a track with two stages ticked.
 *
 * All four share the `Figure` skeleton below — same caption line, same body
 * height, same footnote — so they read as one instrument panel. They also
 * share one motion vocabulary, `.pf-grow` / `.pf-pop` / `.pf-breathe` in
 * globals.css, started by `useLiveOnView` when the section is scrolled to.
 *
 * Trays reuse the three tints the feature tiles used, so the page keeps
 * reading as one system. `--green` stays the only saturated colour.
 *
 * ── The practice heatmap that used to be card 2 ────────────────────────────
 * Fourteen weeks of practice days, denser towards today, one week missed. It
 * was cut when this section became the journey rather than a feature list:
 * showing up daily is how you cross these four steps, not one of them. The
 * claim it carried lived in the streak feature row (`StreakTile`) until the
 * rows were removed; it is item 8 of the inventory in `ImoraLanding.tsx` and
 * has no surface on the landing today.
 */

/**
 * One tint per card, and the card is filled with it edge to edge rather than
 * wearing it as a tray strip. That single change is what makes the row read
 * from across a page: four near-white cards with hairline borders are one
 * shape repeated, four tinted blocks are four things.
 *
 * A notch deeper than the feature tiles' tray tints (`#eef4ef` and friends),
 * because a colour that works as a 186px band under a white card disappears
 * when it becomes the card. Still pale enough that neutral-950 body copy sits
 * on it at full contrast — the tint is the surface, never the message.
 *
 * ── The base under each card ───────────────────────────────────────────────
 * Each tint carries a second, darker one as a solid 7px slab under the card's
 * bottom edge — the same construction as the page's own CTA button, which is
 * where the shape is borrowed from. It is what turns a flat tinted rectangle
 * into something with a thickness, and thickness is what lets the 3D objects
 * resting on these cards read as objects rather than as stickers on paper.
 *
 * It is a `box-shadow`, not a `border-bottom`, and the difference is
 * load-bearing: a border sits *inside* the element, so `overflow-hidden` would
 * clip the corner objects at the border's inner edge and every one of them
 * would stop short of the card's visual bottom. A shadow is painted outside
 * the box, so the crop stays exactly where it was.
 *
 * The step from face to base is large — roughly a fifth of the tint's
 * lightness, not a tenth. These tints are pale enough that a polite darkening
 * disappears at arm's length, which is what the first pass did: the slab was
 * present in the computed style and invisible on the page. The button this is
 * borrowed from puts a whole shade between its face and its edge, and it has a
 * saturated green to spend; a pale card has to spend proportionally more.
 *
 * The slab colour is the tint darkened *along its own hue* rather than mixed
 * toward grey — a neutral-darkened pale blue reads as dirt on the card, not as
 * its own edge in shadow. Each is paired with a soft ambient shadow beneath,
 * so the card sits on the page instead of being pasted to it.
 *
 * On hover the card lifts 2px and the slab grows 2px, so the base stays put
 * and only the face moves: a key rising off its own travel. A fixed slab would
 * lift with the card and open a gap underneath, which reads as the whole thing
 * peeling off the page.
 */
const CARD_TINT = {
  sky: "bg-[#e7effa] shadow-[0_8px_0_#b0c9ea,0_20px_30px_-16px_rgba(24,44,84,0.30)] hover:shadow-[0_10px_0_#b0c9ea,0_24px_34px_-16px_rgba(24,44,84,0.32)]",
  sage: "bg-[#e5f2ea] shadow-[0_8px_0_#a8d3bd,0_20px_30px_-16px_rgba(18,64,40,0.30)] hover:shadow-[0_10px_0_#a8d3bd,0_24px_34px_-16px_rgba(18,64,40,0.32)]",
  sand: "bg-[#f9f1e1] shadow-[0_8px_0_#e0cb9b,0_20px_30px_-16px_rgba(84,64,20,0.28)] hover:shadow-[0_10px_0_#e0cb9b,0_24px_34px_-16px_rgba(84,64,20,0.30)]",
  lilac: "bg-[#efeafa] shadow-[0_8px_0_#c6b6ea,0_20px_30px_-16px_rgba(56,40,96,0.30)] hover:shadow-[0_10px_0_#c6b6ea,0_24px_34px_-16px_rgba(56,40,96,0.32)]",
} as const;

/**
 * One skeleton for all four diagrams: a caption line (what it is, and the one
 * number that matters), a body box of fixed height, and a single footnote.
 *
 * Secondary text on these panels bottoms out at `neutral-500`, never 400.
 * `neutral-400` on white is 2.5:1 — below the 4.5 AA floor, which has no
 * large-text relaxation at the 9.5-10px these labels are set at, and this is
 * the line that says what each diagram *is* plus the one carrying its figures.
 * The hierarchy still reads: emphasis is `neutral-800` at 15:1 against
 * secondary's 4.7:1, a 3x separation, and the de-emphasised states (a skill
 * under target, a stage not started) carry their meaning in the bar and the
 * ring as well as in the ink.
 * Same rhythm, same height, so the four cards read as one instrument panel
 * rather than three unrelated charts — the body is `h-[84px]` for exactly that
 * reason, and each diagram centres itself inside it.
 */
function Figure({
  label,
  stat,
  footnote,
  children,
}: {
  label: string;
  stat: string;
  footnote: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <figure className="w-full">
      <figcaption className="flex items-baseline justify-between gap-3">
        <span className="text-[10px] font-semibold uppercase tracking-[0.16em] text-neutral-500">
          {label}
        </span>
        <span className="text-[12.5px] font-semibold tabular-nums text-[var(--green-deep)]">
          {stat}
        </span>
      </figcaption>

      <div className="flex h-[84px] flex-col justify-center">{children}</div>

      <p className="border-t border-neutral-100 pt-2 text-[10px] font-medium leading-tight text-neutral-500">
        {footnote}
      </p>
    </figure>
  );
}

/* ── Card 1 — the score report ─────────────────────────────────────────────
   The four skills that produce the overall band, each measured against the 7.0
   the universities asked for. A skill still short of target stays neutral
   rather than green — the gap is the information, and here it is Writing,
   which is where it usually is. */
function BandReport() {
  const TARGET = 7;
  const skills = [
    { name: "Listening", band: 8 },
    { name: "Reading", band: 7.5 },
    { name: "Writing", band: 6.5 },
    { name: "Speaking", band: 7 },
  ];
  // Bands below 4 never appear in practice, so the track starts at 4 — a 0-9
  // scale would squash every real difference into the top third of the bar.
  const pct = (b: number) => ((b - 4) / 5) * 100;

  /* The grid's own geometry, as numbers rather than as a Tailwind arbitrary
     class, because the target axis is positioned from the same three values.
     Written twice they drift and the line stops measuring the tracks. */
  const LABEL_W = 52;
  const VALUE_W = 26;
  const COL_GAP = 8;

  return (
    <Figure
      label="Band report"
      stat="7.5 ▲ 2.0"
      footnote={
        <>
          {/* The swatch is the axis itself, at the size it is drawn. */}
          <span
            className="mr-1.5 inline-block h-2.5 w-0 translate-y-[2px] border-l border-dashed border-neutral-900/30"
            aria-hidden
          />
          target 7.0 — Writing is 0.5 short
        </>
      }
    >
      {/*
        A grid rather than four flex rows, because the target is now one axis
        drawn across all four tracks instead of a tick repeated inside each.
        That is the readability change: with a per-track tick the eye has to
        check four separate marks to see who clears the line, and with one line
        it is a single glance. It can only be one line if every track starts
        and ends on the same x, which is what the fixed label and value columns
        buy — hence the grid.
      */}
      <div
        className="relative grid items-center gap-y-[7px]"
        style={{ gridTemplateColumns: `${LABEL_W}px 1fr ${VALUE_W}px`, columnGap: COL_GAP }}
      >
        {skills.map((s, i) => {
          const clear = s.band >= TARGET;
          return (
            <React.Fragment key={s.name}>
              <span className="text-[10px] font-medium text-neutral-500">{s.name}</span>

              {/* The breathe sits on the track, not on the fill inside it: the
                  track clips its children, so a glow on the fill would be cut
                  off at the bar's own edge and never seen. */}
              <div
                className={`relative h-[7px] overflow-hidden rounded-full bg-neutral-100 ${
                  clear ? "" : "pf-breathe-dim"
                }`}
              >
                <div
                  className={`pf-grow h-full rounded-full ${
                    clear ? "bg-[var(--green)]" : "bg-neutral-300"
                  }`}
                  style={{ width: `${pct(s.band)}%`, transitionDelay: `${i * 90}ms` }}
                />

                {/*
                  The shortfall, drawn as the distance still to cover rather
                  than left as the absence of a bar. This is the card's whole
                  claim — a band score *with the reasons* — and an empty track
                  states a number where a hatched run states a gap.

                  It arrives at 980ms, after all four bars have settled, so the
                  figure is read in two beats: here is where you are, and then,
                  here is what is missing. Fired together they are one picture
                  and the gap is just more bar.
                */}
                {!clear && (
                  <span
                    className="pf-fade absolute top-0 h-full"
                    style={{
                      left: `${pct(s.band)}%`,
                      width: `${pct(TARGET) - pct(s.band)}%`,
                      transitionDelay: "980ms",
                      backgroundImage:
                        "repeating-linear-gradient(45deg, rgba(109,184,2,0.60) 0 2px, transparent 2px 4px)",
                    }}
                    aria-hidden
                  />
                )}
              </div>

              <span
                className={`text-right text-[10.5px] font-semibold tabular-nums ${
                  clear ? "text-neutral-800" : "text-neutral-500"
                }`}
              >
                {s.band.toFixed(1)}
              </span>
            </React.Fragment>
          );
        })}

        {/*
          The axis is an absolute overlay inset to the track column, NOT a grid
          item spanning it. A grid item placed at column 2 rows 1-4 *occupies*
          those cells, and auto-placement skips occupied cells — so the twelve
          label/track/value items flowed into columns 1 and 3 over six rows and
          the figure came apart. Nothing about it looked like a stacking bug,
          which is what made it worth a comment.

          It is inset by the same constants the columns are built from, so the
          line cannot drift off the tracks it measures. Last in the DOM so it
          paints over every fill.
        */}
        <div
          className="pointer-events-none absolute inset-y-0"
          style={{ left: LABEL_W + COL_GAP, right: VALUE_W + COL_GAP }}
          aria-hidden
        >
          <span
            className="absolute inset-y-0 border-l border-dashed border-neutral-900/30"
            style={{ left: `${pct(TARGET)}%` }}
          />
        </div>
      </div>
    </Figure>
  );
}

/* ── Card 2 — the shortlist, narrowing ─────────────────────────────────────
   The step nobody sells: 29 country tracks is not an answer, it is a menu,
   and the work is cutting it down. So the diagram is a narrowing rather than
   a list — the band and the family budget do most of the cutting, and the
   last bar is the decision the whole platform exists to make well.

   The counts are real: `ADMISSION_PACKAGES` ships 29 country tracks.
   `landing-facts.test.ts` pins the top of the funnel against that catalogue. */
function DestinationShortlist() {
  /* 29 is the catalogue count — `ADMISSION_PACKAGES` filtered to those with a
     country — and `landing-facts.test.ts` pins it. It read 24 here with the
     caption saying 23 for months after the catalogue grew, because the number
     and its noun sit in two separate elements and the count guard scans for
     them adjacent. The guard now checks this diagram directly. */
  const stages = [
    { label: "countries", n: "29", width: 100 },
    { label: "fit your band", n: "6", width: 44 },
    { label: "you apply to", n: "1", width: 12, final: true },
  ];

  return (
    <Figure
      label="Shortlist"
      stat="29 → 1"
      /* The other three panels close on a fact; this one closed on a second
         promise, under a chip already saying "Universities soon". Two adverts
         for a hole on the smallest card, and the panel's own slot spent on
         neither the funnel above it nor anything that exists today.

         The seven is the striking true thing about this catalogue and the page
         already stands behind it in the destinations feature row: a band is
         not the gate everywhere, and a reader who cannot reach 6.5 has been
         told the door is shut when it is not. Pinned below against the
         packages, like every other number on this section. */
      footnote="7 of the 29 aren’t gated on IELTS"
    >
      {/*
        Centred, and that is the whole diagram. Left-aligned these were three
        bars of different lengths, which is a chart of three unrelated
        quantities; centred they are one taper, and a taper is the shape of the
        work this card describes — cutting a menu down. `pf-grow-c` grows each
        from the middle out for the same reason: a left-origin reveal slides
        three bars rightwards into place and narrows nothing.

        Number and label stay pinned narrow so the taper takes the remainder.
        At four cards across the first version gave the label 104px and the bar
        the 78px left over, which drew the funnel in less space than the words
        describing it.
      */}
      <div className="flex flex-col gap-[9px]">
        {stages.map((st, i) => (
          <div key={st.label} className="flex items-center gap-2">
            <span
              className={`w-[17px] shrink-0 text-right text-[10px] font-bold leading-none tabular-nums ${
                st.final ? "text-[var(--green-deep)]" : "text-neutral-500"
              }`}
            >
              {st.n}
            </span>
            <div className="h-[13px] flex-1">
              <div
                className={`pf-grow-c mx-auto h-full rounded-[3px] ${
                  st.final ? "bg-[var(--green)] pf-breathe" : "bg-neutral-200"
                }`}
                style={{ width: `${st.width}%`, transitionDelay: `${i * 150}ms` }}
              />
            </div>
            <span className="w-[72px] shrink-0 text-[9.5px] leading-tight text-neutral-500">
              {st.label}
            </span>
          </div>
        ))}
      </div>
    </Figure>
  );
}

/* ── Card 3 — the track that runs past the test ────────────────────────────
   Horizontal, because this one is a timeline and the dates matter as much as
   the stages: two behind you, one open, one still ahead. */
function AdmissionTrack() {
  const stages = [
    { label: "Band 7.0", when: "Jun 4", state: "done" },
    { label: "Shortlist", when: "Jul 18", state: "done" },
    { label: "Essays", when: "Now", state: "active" },
    { label: "Visa", when: "Oct", state: "next" },
  ] as const;

  /*
    The rail fills over 760ms from the first node to the third, and each node
    is delayed to the moment the rail actually reaches it — 0, half, all of it.
    Before, the rail and the nodes ran on unrelated staggers and the last dot
    lit before the line got there, which is four things animating rather than
    one thing happening. Causality is most of what separates a diagram that
    looks expensive from one that looks busy, and it costs only arithmetic.
  */
  const RAIL_START = 120;
  const RAIL_MS = 760;
  const arrival = [0, 0.5, 1].map((f) => RAIL_START + f * RAIL_MS);

  return (
    <Figure
      label="Application"
      stat="2 of 4 done"
      footnote="Statement draft due 14 Sept"
    >
      {/* Four equal columns put the dots at 12.5 / 37.5 / 62.5 / 87.5%, which
          is what lets the rail and its green half be positioned in percentages
          instead of being threaded between the nodes. */}
      <ol className="relative grid list-none grid-cols-4">
        {/* Behind you and underway: a solid rail as far as the open stage. */}
        <span
          className="pointer-events-none absolute left-[12.5%] right-[37.5%] top-[8px] h-[2px] -translate-y-1/2 rounded-full bg-neutral-100"
          aria-hidden
        />
        {/* Still ahead: dashed. "Not yet" is information the reader wants on a
            deadline chart, and a solid rail to a stage nobody has started says
            the opposite of what the dot on the end of it says. */}
        <span
          className="pointer-events-none absolute left-[62.5%] right-[12.5%] top-[8px] -translate-y-1/2 border-t-2 border-dashed border-neutral-200"
          aria-hidden
        />
        <span
          className="pf-grow pointer-events-none absolute left-[12.5%] top-[8px] h-[2px] w-1/2 -translate-y-1/2 rounded-full bg-[var(--green)]"
          style={{ transitionDelay: `${RAIL_START}ms` }}
          aria-hidden
        />

        {stages.map((s, i) => (
          <li key={s.label} className="relative flex flex-col items-center">
            <span
              className={`pf-pop flex h-4 w-4 items-center justify-center rounded-full text-[9px] font-bold leading-none ${
                s.state === "done"
                  ? "bg-[var(--green)] text-white"
                  : s.state === "active"
                    ? "pf-breathe bg-white text-transparent ring-[3px] ring-[var(--green)]"
                    : "bg-white text-transparent ring-2 ring-neutral-200"
              }`}
              /* The future node has no rail to wait for, so it follows the
                 last arrival rather than leading it. */
              style={{ transitionDelay: `${arrival[i] ?? RAIL_START + RAIL_MS + 140}ms` }}
            >
              {s.state === "done" ? "✓" : ""}
            </span>
            <span
              className={`mt-2.5 text-[11px] leading-tight ${
                s.state === "next" ? "text-neutral-500" : "font-medium text-neutral-800"
              }`}
            >
              {s.label}
            </span>
            <span
              className={`mt-0.5 text-[10px] tabular-nums ${
                s.state === "active" ? "font-semibold text-[var(--green-deep)]" : "text-neutral-500"
              }`}
            >
              {s.when}
            </span>
          </li>
        ))}
      </ol>
    </Figure>
  );
}
/* ── Card 4 — the job the degree is for ────────────────────────────────────
   A career map is a landscape, not a road, and the tile in the feature rows
   below shows it as one. At concept altitude the point is simpler and it is
   the one a seventeen-year-old is actually asking: the first job is reachable
   without a degree, and there is a named rung above it, and another above
   that. So three rungs, rising.

   ── Everything on it is read off the map, not written for the card ────────
   The rungs are `frontend-dasturchi` → `fullstack-dasturchi` → `jamoa-lideri`,
   a real chain in IT_EDGES. The year notes are the map's own y-axis labels
   (`BANDS` in layout.ts — the axis those three jobs are actually plotted
   against), not a plausible-looking "+2 yrs" typed here; and "no degree" is
   the bottom job's `degree` flag. All three are green because all three are
   `kind: "remote"`, which is the most striking single fact about IT in this
   data and the reason the field leads the hub.

   An earlier draft of this card invented the years and painted Team lead blue.
   Both were wrong, neither was checkable by eye, and `landing-facts.test.ts`
   now pins the ids, the kinds, the band labels and the degree flag — along
   with `FIELDS.length` and the job count in the caption. */
function CareerLadder() {
  // Bottom-up: y is the rung's height in the 84px body, x walks right so the
  // climb reads as a climb rather than a stack. `id` and `kind` are carried so
  // the test can check the card against the map rather than against itself.
  const rungs = [
    { id: "frontend-dasturchi", kind: "remote", label: "Frontend dev", note: "0–1 yrs · no degree", x: 4, y: 4 },
    { id: "fullstack-dasturchi", kind: "remote", label: "Fullstack", note: "2–4 yrs", x: 26, y: 34 },
    { id: "jamoa-lideri", kind: "remote", label: "Team lead", note: "5+ yrs", x: 48, y: 64 },
  ] as const;

  /*
    The field the chain is picked out of.

    /kasb is a landscape of plates, not a ladder, and three dots on a line lost
    the one thing that makes it a map: that the three are a route chosen from
    many. These are unlabelled and make no claim about any particular job —
    they are the "800+" in the footnote, drawn. Hand-placed rather than
    generated so they clear the rung labels, which run right from each dot, and
    fixed rather than random so the server and the client agree.
  */
  const FIELD = [
    [6, 80], [15, 92], [4, 57], [17, 69], [80, 88],
    [90, 70], [76, 52], [92, 41], [66, 17], [81, 9], [93, 25],
  ] as const;

  /* One hue, because all three jobs are `kind: "remote"`. The tile in the
     feature rows carries the three-colour encoding; repeating it here with a
     colour the data does not support was the bug this replaced. */
  const DOT = "var(--green)";

  /* The field settles, then the route is drawn through it, then each rung
     lands as the line reaches it — the same causal chain the application track
     runs on. Read in that order it is an argument: here are the jobs, here is
     a way up, here are its steps. */
  const DRAW_START = 380;
  const DRAW_MS = 900;

  return (
    <Figure label="Career map" stat="55 fields" footnote="800+ jobs · pay, entry, English">
      <div className="relative h-[76px]">
        {FIELD.map(([x, y], i) => (
          <span
            key={`${x}-${y}`}
            className="pf-fade absolute h-[3px] w-[3px] rounded-full bg-neutral-200"
            style={{ left: `${x}%`, bottom: `${y}%`, transitionDelay: `${i * 26}ms` }}
            aria-hidden
          />
        ))}

        {/* The rise, drawn *before* the rungs so it paints under their dots.
            A `-z-10` on the SVG instead put it behind the card's own white
            background and it vanished — an absolutely positioned sibling with
            no stacking context to sit in has nothing to be "above" but the
            page. Percent geometry only, and the same x/y the rungs use, so the
            line and the dots cannot drift when the card resizes.

            `pathLength="1"` normalises the path so `pf-draw` needs one dash
            length regardless of the box it is stretched into. */}
        <svg
          viewBox="0 0 100 100"
          preserveAspectRatio="none"
          className="absolute inset-0 h-full w-full"
          aria-hidden
        >
          <path
            className="pf-draw"
            style={{ transitionDelay: `${DRAW_START}ms` }}
            pathLength="1"
            d="M5 92 L27 62 L49 32"
            fill="none"
            stroke="#cfd8cc"
            strokeWidth="1.5"
            strokeLinecap="round"
            vectorEffect="non-scaling-stroke"
          />
        </svg>

        {rungs.map((r, i) => (
          <div
            key={r.label}
            className="pf-pop absolute flex items-center gap-1.5"
            style={{
              left: `${r.x}%`,
              bottom: `${r.y}%`,
              transitionDelay: `${DRAW_START + (i / (rungs.length - 1)) * DRAW_MS}ms`,
            }}
          >
            <span
              className="h-2 w-2 shrink-0 rounded-full"
              style={{ background: DOT }}
              aria-hidden
            />
            <span className="whitespace-nowrap text-[10.5px] font-medium leading-none text-neutral-800">
              {r.label}
            </span>
            <span className="whitespace-nowrap text-[9.5px] leading-none text-neutral-500">
              {r.note}
            </span>
          </div>
        ))}
      </div>
    </Figure>
  );
}

const PILLARS: {
  title: string;
  body: string;
  tint: keyof typeof CARD_TINT;
  art: React.ReactNode;
  /**
   * The 3D object that bleeds off the card's bottom-right corner. Transparent
   * PNG, ~1200px square, dropped in `public/landing/pillars/` under exactly
   * this name — see the README there for the render brief.
   *
   * A missing file costs nothing: `alt=""` means a failed load renders as
   * nothing at all rather than a broken-image glyph, so the section ships
   * correctly with none, some or all four in place and the art can land one at
   * a time.
   *
   * This used to be an `onError` handler setting `display: none`. That is
   * worse than doing nothing — the style is permanent once set, so a single
   * transient failure (a cold optimizer, a CDN blip) blanks the object for the
   * rest of the page's life, and it cannot come back on retry. Empty alt gets
   * the same result for a genuinely missing file and self-heals for a
   * temporary one.
   */
  artSrc: string;
  /**
   * How wide this card runs, on a 12-column grid.
   *
   * 7/5 then 5/7, which is a brick rhythm rather than a checkerboard: the wide
   * card changes sides between the rows, so the eye is handed down the page
   * diagonally instead of dropping straight through two equal columns. Four
   * identical rectangles is the layout saying the four steps are
   * interchangeable, and they are not — this is a journey, and its first and
   * last steps (what you practise on, and the job it was all for) are the two
   * carrying the longest bodies and the most to show.
   *
   * The narrow card is ~500px at `container-wide`, well clear of the ~272px
   * floor at which a heading, a paragraph, a fact strip, a UI panel and an
   * object stop coexisting — which is what ruled out four across.
   */
  span: string;
  /**
   * Where this particular object sits, and how big it is, at each width.
   *
   * The objects used to be `hidden sm:block` — so under 640px, which is most
   * of this product's traffic, all four cards were plain tinted blocks and the
   * art shipped to nobody who was going to see it. They render at every width
   * now, at roughly the share of the card they take on desktop (~35%), which
   * on a phone is 104-132px.
   *
   * Below `lg` every card is full width, so the card-width differences that do
   * half the work up there are gone; what still separates them on a phone is
   * width and tilt.
   *
   * ── Why the phone uses a different construction ───────────────────────────
   * On desktop the object breaks the card's corner and the panel gives up a
   * strip of its right side to make room (`panelPad`). That trade is not
   * available on a phone: measured against the real type at 375px, reserving
   * even 54px leaves the application track 43.8px a column against a 47px
   * "Band 7.0", and the career map 185px against the 188px "Team lead 5+ yrs"
   * needs. At 360px there is no reservation those two can afford at all.
   *
   * So below `sm` there is no reservation. Each panel keeps its full width and
   * the object stands on a shelf beneath it — the card's `pb-[104px]` — with
   * every object sized so its visible height is 96px and it clears the panel
   * by 8px. Collision-free by construction rather than by arithmetic that has
   * to be redone every time a label is reworded.
   *
   * The cost is ~70px of card height per card on a phone, which is the price
   * of the art being there at all; it was `hidden sm:block` before, so it
   * shipped to nobody on the device most of this traffic arrives on.
   *
   * It is per card rather than one shared rule because the four renders are
   * four different *shapes* — a portrait document, a sphere, a wallet lying
   * flat, a laptop with an arrow climbing off it — and a single width plus a
   * single corner offset stamps all four into the same square. Four cards
   * carrying the same silhouette in the same slot read as one asset repeated,
   * which is what the objects were added to avoid.
   *
   * So each is placed against its own drawing: the sphere is the smallest
   * because a circle has no negative space and reads heavier than an irregular
   * object of equal width; the wallet is the widest and sunk deepest because
   * it is a thing lying on a desk that the card's edge crops; the laptop is
   * pushed furthest right so the arrow climbing out of it is what breaks the
   * edge. Only the globe does not bleed off the bottom at all — one object
   * that floats is what makes the other three read as cropped rather than as
   * the layout's default.
   */
  artClass: string;
  /**
   * The panel's right inset, coupled to `artClass`'s width. **Change one and
   * change the other.**
   *
   * Every diagram right-aligns a value (a band, a count, a "5+ yrs"), and the
   * object is allowed to land on the panel's corner but never on those. The
   * arithmetic is: the object's width visible inside the card is its width
   * minus its right offset, and this pad is that minus the overlap wanted —
   * ~50px, enough that the object is clearly resting on the panel rather than
   * beside it — proportionally less on a phone, where every pixel taken off
   * the panel is one the diagram inside it needs.
   */
  panelPad: string;
  facts: string[];
}[] = [
  {
    title: "The exam, exactly",
    body: "206 real exam papers on a rebuilt test-day screen — 76 of them Cambridge, the rest from fourteen partner books — 2,700+ drills cut by question type, and AI that marks writing and speaking against all four official criteria.",
    tint: "sky",
    art: <BandReport />,
    artSrc: "/landing/pillars/01-prepare.png",
    span: "lg:col-span-7",
    artClass: "-bottom-8 -right-4 w-[128px] -rotate-[5deg] sm:-bottom-8 sm:-right-9 sm:w-[224px]",
    panelPad: "sm:pr-[136px]",
    facts: ["200+ full mocks", "2,700+ drills", "4 skills marked"],
  },
  {
    title: "Where that band can go",
    body: "Twenty-nine destinations, each with its real fee range, its language gate and its deadline — plus the primer that teaches you to cut a menu down to a shortlist on evidence rather than a ranking screenshot.",
    tint: "sage",
    art: <DestinationShortlist />,
    artSrc: "/landing/pillars/02-choose.png",
    span: "lg:col-span-5",
    artClass: "-bottom-2 -right-3 w-[104px] sm:-bottom-1 sm:-right-6 sm:w-[152px]",
    panelPad: "sm:pr-[84px]",
    /* Was "Universities soon". The feature grid below now shows the
       universities table as a live surface, so a "soon" chip four screens
       above it is the page contradicting itself. The primer is this card's
       own second half — the body already argues it — and nothing in the grid
       restates it. */
    facts: ["29 countries", "Fees + deadlines", "Shortlist primer"],
  },
  {
    title: "The part after the band",
    body: "A score is a ticket, not an admission. Country tracks and a mentor take you through the shortlist, the statement, the scholarship forms and the visa interview.",
    tint: "sand",
    art: <AdmissionTrack />,
    artSrc: "/landing/pillars/03-get-in.png",
    span: "lg:col-span-5",
    artClass: "-bottom-11 -right-2 w-[140px] rotate-[4deg] sm:-bottom-12 sm:-right-5 sm:w-[196px]",
    panelPad: "sm:pr-[120px]",
    /* Was ["Country tracks", "1-on-1 strategy", "Scholarship + visa"]. The
       feature grid below names the Admission Center's three surfaces by their
       real labels — Package Courses, 1-on-1 Strategy, Universities — so this
       card keeps the *stages* its own body walks through and leaves the
       surface names to the grid. Enforced by `landing-facts.test.ts`. */
    facts: ["Statement + essays", "Scholarship forms", "Visa interview"],
  },
  {
    title: "The job the degree is for",
    body: "Fifty-five fields mapped job by job: what a day in it is, whether it needs a diploma, how long to a first salary, and the English level it actually asks for — because that is the number the exam upstairs was always about.",
    tint: "lilac",
    art: <CareerLadder />,
    artSrc: "/landing/pillars/04-work.png",
    span: "lg:col-span-7",
    artClass: "-bottom-6 -right-5 w-[120px] -rotate-[2deg] sm:-bottom-6 sm:-right-12 sm:w-[238px]",
    panelPad: "sm:pr-[138px]",
    facts: ["55 fields", "800+ jobs", "Entry + English"],
  },
];

/**
 * Adds `pillars-live` to the section the first time it comes into view, which
 * is what starts the diagram animations (see `.pf-*` in globals.css).
 *
 * It has to be view-triggered rather than run-on-mount: the section sits below
 * the fold, so a mount animation would finish before anyone scrolled to it and
 * every card would be found already at rest. Observing once and unobserving
 * also means the bars don't replay on every scroll past.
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
      { threshold: 0.2 }
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);
  return ref;
}

export function Pillars() {
  const liveRef = useLiveOnView<HTMLElement>();

  return (
    <section
      id="platform-overview"
      ref={liveRef}
      /*
        The bottom padding is not spacing taste — it is the room the cards'
        own base needs. Each card carries `0 8px 0 <slab>, 0 20px 30px -16px
        <ambient>`, growing to 10px and 24px on hover, so its paint reaches
        ~42px below its box. This section had no bottom padding at all, so
        that paint fell outside it and the next section — Testimonials, which
        is `relative isolate overflow-hidden bg-white` and therefore its own
        stacking context laid over anything reaching into it — covered the
        slab along the whole bottom row.

        A shadow that leaves its section is the section's bug, not the next
        one's: fix it here rather than by pushing Testimonials down, or the
        same thing happens to whatever is moved in next.
      */
      className="scroll-mt-16 bg-white pt-24 pb-12 sm:pt-32 sm:pb-20"
    >
      <div className="container-wide">
        {/* Two across, not four. Each card carries a heading, a paragraph, a
            fact strip, a UI panel *and* an object bleeding off its corner —
            at a quarter of `container-wide` (~272px) there is room for about
            two of those five. Two up gives everything room at the size it was
            drawn for, and the four still cross in reading order, which is the
            only thing the single row was protecting.

            Two *uneven* across: twelve columns split 7/5 then 5/7, per each
            card's `span`. Equal halves made the section four instances of one
            template, which is the read the objects in the corners were added
            to break and could not — a card's own width is a louder signal than
            what is drawn on it. Uneven columns also do the art's work for it:
            a 500px card cannot carry the 700px card's object at the same size,
            so the four objects have to differ. */}
        <div className="grid grid-cols-1 gap-x-6 gap-y-10 lg:grid-cols-12">
          {PILLARS.map((p) => (
            <article
              key={p.artSrc}
              className={`relative isolate flex flex-col overflow-hidden rounded-[26px] p-7 pb-[104px] transition-[transform,box-shadow] duration-300 hover:-translate-y-0.5 sm:p-9 sm:pb-10 ${p.span} ${CARD_TINT[p.tint]}`}
            >
              <h2 className="text-[clamp(1.3rem,2vw,1.6rem)] font-medium leading-[1.2] tracking-[-0.015em] text-neutral-950">
                {p.title}
              </h2>
              {/* Held to ~46 characters so the paragraph never runs under the
                  object in the corner — the art is placed against a measure,
                  not against whatever width the grid happens to give. */}
              <p className="mt-3 max-w-[46ch] text-[14.5px] leading-[1.6] text-neutral-600">
                {p.body}
              </p>

              <ul className="flex list-none flex-wrap gap-x-2 gap-y-2 pt-5">
                {p.facts.map((f) => (
                  <li
                    key={f}
                    className="rounded-full bg-white/70 px-2.5 py-1 text-[11.5px] font-medium text-neutral-700"
                  >
                    {f}
                  </li>
                ))}
              </ul>

              {/* The UI panel sits on the tint like a screenshot pinned to a
                  board, pushed to the card foot by mt-auto so the four panels
                  share a baseline however long the paragraphs run.

                  The right inset is per card and tuned against that card's
                  object — see `panelPad`. */}
              <div className={`mt-auto w-full pt-8 ${p.panelPad}`}>
                <div className="rounded-2xl bg-white p-4 shadow-[0_1px_2px_rgba(12,23,17,0.04),0_18px_44px_-22px_rgba(12,23,17,0.30)]">
                  {p.art}
                </div>
              </div>

              {/* The object. Two thirds of it hangs outside the card, which is
                  what sells the depth — a drawing framed inside the padding is
                  an icon, one breaking the edge is a photograph of a thing.
                  `overflow-hidden` on the article does the cropping, so the
                  PNG needs no matte of its own.

                  The drop-shadow is deliberately light. These renders already
                  carry their own soft contact shading, and the heavier shadow
                  this started with read as a second one stacked under the
                  first — a sticker stuck onto a sticker.

                  Decorative: empty alt and aria-hidden, because every claim it
                  illustrates is already written above it in text. */}
              <Image
                src={p.artSrc}
                alt=""
                aria-hidden
                width={800}
                height={800}
                sizes="240px"
                loading="lazy"
                className={`pointer-events-none absolute z-10 h-auto select-none drop-shadow-[0_12px_20px_rgba(12,23,17,0.10)] ${p.artClass}`}
              />
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}
