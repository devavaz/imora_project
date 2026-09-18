"use client";

import React from "react";

/**
 * "From the first mock to the first job" — the five decisions the platform
 * carries, as one row of illustrated cards.
 *
 * ── Why this section exists ────────────────────────────────────────────────
 * A student here makes five decisions in sequence — what band, what to
 * study, which country, which university, which job — and the product has a
 * surface for each: /tests and /drills, the major map and quiz at /majors,
 * the country tracks under /admission, the cited list at
 * /admission/universities, and the field maps at /job. A visitor cannot
 * infer any of that from the feature grid further down; that one proves
 * individual capabilities and says nothing about scope. So this block sits
 * directly under the hero and answers the scope question once, in order,
 * before the grid starts proving individual claims.
 *
 * ── It was four cards, and the fourth decision was missing ─────────────────
 * "Choose the country" and "get into a university there" were one card:
 * *The country, and the way in*. The inventory comment in `ImoraLanding.tsx`
 * has said the spine is five decisions since launch — get the band, choose
 * the major, choose the country, get in, know the job — and the card that
 * carried two of them carried neither properly.
 *
 * What made the split worth doing now is that the fourth decision finally has
 * a corpus behind it. `content/admission/universities/index.json` was an
 * empty Coming Soon shell; it now holds 325 programme rows across 192
 * universities, and `uni-schema.mjs` refuses a band, fee, deadline or
 * scholarship cited anywhere but the university's own domain. (Its country
 * coverage is deliberately not written down here: it is a different universe
 * from the destination catalogue's, and any two-digit number beside the word
 * "countries" on a landing surface is read by `landing-facts.test.ts` as a
 * claim about that catalogue.)
 * That is 1,940 citations, and it is the one claim in this market that an
 * agency's spreadsheet and a rankings screenshot cannot make.
 *
 * ── One count per card, and the picture does the rest ─────────────────────
 * Every caption here used to run two or three lines and carry three or four
 * figures — 206 papers *and* 2,700+ drills *and* four criteria, on one card.
 * Five cards of that is a wall of text above a wall of text, and a reader
 * scanning a journey does not stop to parse a spec sheet.
 *
 * So the rule is now literal: **one sentence per card, carrying exactly one
 * count.** The title is a noun — the exam, the subject, the country, the
 * university, the job — and the sentence under it says what that step is
 * measured in. One count, because the count is the scope claim; one sentence,
 * because a title alone leaves the reader to guess what 85 majors are *for*,
 * and the pass that cut the captions to a bare figure proved it.
 *
 * `landing-facts.test.ts` pins the five counts that survived and records, at
 * the guards it deleted, which figures left the page with the old captions; if
 * one comes back to a caption, its guard comes back in the same commit.
 *
 * ── The card ──────────────────────────────────────────────────────────────
 * Cut from the same sheet as the six in `feature-grid.tsx`: white face,
 * hairline border, 26px radius, the 8px slab under it, and a rule splitting a
 * stage on top from a title and one line beneath. Nothing about the anatomy
 * differs, and now nothing about it differs between the five cards either —
 * the old wide card set its copy beside the picture instead of under it, and
 * one card built differently from its neighbours is the thing a reader
 * notices instead of the journey.
 *
 * What carries the altitude change against the grid below is **what the
 * stages draw**:
 *
 *   Pillars draws the *corpus*. Every stage here is a census — the library as
 *   a wall of paper, the major map as a ranked shortlist, the year as a
 *   gate you clear or you don't, the universities list as rows with a source
 *   behind every figure, the field as one job fully answered.
 *
 *   The grid below draws *one reading* — a band, a plan, a road half walked —
 *   and clips it, so each card reads as a window onto something bigger.
 *
 * ── The layout: the road ──────────────────────────────────────────────────
 * Five cards in one row, each stepped 30px below the one before it, with a
 * road drawn across the top of them:
 *
 *   ●━━━━━━┓
 *   [ 01 ] ┗━●━━━━━━┓
 *          [ 02 ]   ┗━●━━━━━━┓
 *                   [ 03 ]   ┗━●━━━━━━┓
 *                            [ 04 ]   ┗━●━━━━━━
 *                                     [ 05 ]
 *
 * The section is called "the journey" and its heading is "from the first mock
 * to the first job", and until now the only thing carrying that was the word
 * "journey" and five numbered eyebrows. A bento says "here are five things";
 * a road going downhill says "here is the order, and it runs one way". The
 * stagger is not decoration — it is the road's slope, and the reason each card
 * sits lower than the last.
 *
 * Each cell carries its own segment: a lane, a dashed centre line, a milestone
 * disc holding the step number in that card's accent, and — on all but the
 * last — a ramp rotated 47° that lands exactly on the next card's lane
 * (a 42px bar across a 28px gap and a 30px drop: 42·cos47 ≈ 28.6,
 * 42·sin47 ≈ 30.7). Built per cell in CSS rather than as one SVG behind the
 * grid, so it needs no measuring pass, renders on the server, and reflows with
 * the grid instead of being redrawn on top of it.
 *
 * Below `xl` the ramp and the stagger are off and the cards fall to two
 * columns and then one, in journey order; every card keeps its own lane and
 * milestone, which is what stops a stacked card from looking like a card with
 * a stray disc over it.
 *
 * `xl`, not `lg`, and that is the row's real cost. Five columns need about
 * 1200px: at `lg`'s 1024 they are 173px wide, which is narrower than the
 * title. Between 1024 and 1280 the grid is two columns — the same two-column
 * fallback a phone climbs through — and the stair only appears once there is
 * room for it to mean anything.
 *
 * ── What the row costs ────────────────────────────────────────────────────
 * Five columns inside `container-wide` is a **211px card and a 209×186 stage**,
 * and that number is the constraint every drawing in this file is built to
 * rather than something the drawings are scaled down to fit. An earlier pass
 * drew each stage at 288–330px and shrank it into a `scale(0.72)` box, which
 * put the product's own 11px type on the page at 8px; the stages are composed
 * at the width they are shown at now, so the type is the type.
 *
 * The stage is 186px, against the 212–300 it once was. The complaint that
 * produced that pass was that the cards read as illustrations with captions
 * attached; cutting the picture back and stepping the row is what turns them
 * into five steps again.
 */

/**
 * One tint per card, in three parts.
 *
 * `stage` is the ground behind the picture — the card's hue at about a
 * twentieth, which is as far as it can go before it starts fighting the copy
 * below the rule. `wash` is the illustration's body colour, the same hue
 * carried far enough from `stage` to read as a drawn object resting on it.
 * `accent` is line weight and fine detail.
 *
 * There used to be two more. `bg` painted the whole card in the tint and
 * `slab` was an 8px base beneath it, darkened along the tint's own hue. Both
 * went when the card became a white sheet (see this file's header): the
 * colour moved inside the stage, where it still tells four cards apart
 * without making the card the loudest shape on the page.
 *
 * The green is deliberately *not* in here. Every picture marks what is
 * resolved in `var(--green)`, the brand's own, so that one mark means the
 * same thing in all four cards rather than four different colours each
 * meaning "done" locally.
 */
const TINTS = {
  sky: { stage: "#f4f8fe", wash: "#c3d8f1", accent: "#4f7fc2" },
  coral: { stage: "#fdf5f2", wash: "#f4cbba", accent: "#d97a52" },
  sage: { stage: "#f4faf6", wash: "#c1e1d0", accent: "#3f8f66" },
  lilac: { stage: "#f8f6fd", wash: "#d9caf2", accent: "#8467c9" },
  /* The universities card. Warm amber rather than a fifth cool hue: it sits
     between the green country card and the lilac job card, and paper is what
     the drawing is made of — a row of figures with a source under each. */
  sand: { stage: "#fdf9f2", wash: "#f0dcb8", accent: "#b5842f" },
} as const;

/* ══════════════════════════════════════════════════════════════════════════
   The five stages — `feature-grid.tsx`'s card, one section up

   Every card here is built the way "Everything under one login" builds its
   six: **a drawn panel of real product UI, anchored to the top and cut off by
   the card's rule, with an object resting on its bottom-right corner and
   breaking the frame.** Both, not either — that file's own words, and the
   reasoning is worth restating because this section has now tried the
   alternatives and they are worse:

     · The panel alone is what a competitor cannot claim. It is the product,
       at the product's own type sizes.
     · The object alone is what makes a row of white sheets read from across a
       room. A drawing framed inside the padding is an icon; an object
       breaking the edge is a photograph of a thing.

   ── The objects are drawn now, not rendered ───────────────────────────────
   They used to be `public/landing/pillars/*.png` — commissioned clay renders,
   shipped as WebP, one per card and one card still waiting for its file. They
   are inline SVG as of this pass, and the three reasons are worth keeping:

     · **A render cannot be re-tinted.** Card 02 sat objectless for four
       commits because filling it meant commissioning a coral book-and-cap to
       match four existing hues. A drawn object takes the card's `accent` as a
       prop and is finished the moment it is written.
     · **They sat on top of the panel instead of on it.** At the width five
       columns actually hand out (~211px) a 124px render covered the right half
       of every row it landed beside — the globe ate two destinations, the
       passport ate the source chips. A drawn object is composed against the
       panel it rests on, so the overlap is chosen rather than discovered.
     · **Nothing to build, nothing to ship.** No `build-landing-art.mjs` pass,
       no 128KB of WebP, no `onError` path for a file that has not landed yet.

   What is deliberately *kept* from the renders, because it is what made them
   read as objects rather than icons: a soft ground shadow under every one, a
   lit face over a darker edge so each has a thickness, and two sparkles off
   the upper-left. That family resemblance is the whole reason they still sit
   beside `public/landing/features/*` without looking like a different set.

   ── One green mark per object ─────────────────────────────────────────────
   `var(--green)` means *settled* everywhere in this section — a paper sat, a
   band cleared, a figure cited — so every object carries exactly one green
   mark and nothing else on it is green: the filled answer bubbles, the
   tassel, the near pin, the seal on the steps, the bars in the badge. Five
   different shapes, one meaning. An object with two green marks is an object
   saying "settled" about something the caption never claimed.

   ── What a pillar panel draws ─────────────────────────────────────────────
   One reading, two rows deep, and then it is cropped: a question mid-answer,
   a shortlist, a band scale with two countries plotted on it. Not a census —
   the count is the caption's job, and `landing-facts.test.ts` pins it there.

   And **no two panels are the same shape**. That is the rule this pass added,
   and it is the one the old five broke: all five were a header strip over two
   list rows, so five cards with five different subjects drew one picture five
   times. They are a form, a chart, a scale, a record and a fact sheet now —
   the same variety `feature-grid.tsx` gets from a gauge, a fan and a plot,
   and for the same reason. Six of one template is a stamp, not a set.
   ══════════════════════════════════════════════════════════════════════════ */

/**
 * The sheet a stage's drawing sits on.
 *
 * Ruled on three sides with no bottom border, because the card's own rule is
 * the fourth: a panel with four borders inside a frame that also has one reads
 * as a box in a box. Anchored to the top and left to run off the foot, so the
 * card's rule crops it.
 */
function Panel({ children }: { children: React.ReactNode }) {
  return (
    <div className="absolute inset-x-4 top-4 rounded-t-xl border border-b-0 border-neutral-200 bg-white shadow-[0_1px_0_rgba(12,23,17,0.02)]">
      {children}
    </div>
  );
}

/** A panel's own header strip: what screen this is, and one thing about it. */
function PanelHead({ title, aside }: { title: string; aside?: React.ReactNode }) {
  return (
    <div className="flex items-center gap-2 border-b border-neutral-200 px-3 py-2">
      <span className="truncate text-[11px] font-bold tracking-[-0.01em] text-neutral-900">
        {title}
      </span>
      <span className="ml-auto shrink-0">{aside}</span>
    </div>
  );
}

/** A pill in the card's own accent — the panel's one piece of colour. */
function Chip({
  children,
  accent,
  green = false,
}: {
  children: React.ReactNode;
  accent: string;
  green?: boolean;
}) {
  return (
    <span
      className="shrink-0 rounded-[5px] px-1.5 py-[2px] text-[9.5px] font-bold tabular-nums"
      style={
        green
          ? { backgroundColor: "#e9f6e2", color: "#3d7a2e" }
          : { backgroundColor: `${accent}18`, color: accent }
      }
    >
      {children}
    </span>
  );
}

/** The green disc that means the same thing in all five drawings: settled. */
function Tick({ size = 14 }: { size?: number }) {
  return (
    <svg viewBox="0 0 16 16" style={{ width: size, height: size }} className="shrink-0" aria-hidden>
      <circle cx="8" cy="8" r="8" fill="var(--green)" />
      <path
        d="M4.6 8.2l2.3 2.3 4.5-5"
        fill="none"
        stroke="#fff"
        strokeWidth="1.9"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

/* ══════════════════════════════════════════════════════════════════════════
   The object kit

   Four pieces every object is built from, so five drawings made at five
   different sittings still read as one commission. They are shared here for
   that reason and no other — each is three lines, and inlining them would
   have the ground shadow under the globe drawn to a different opacity than
   the one under the cap within a week.
   ══════════════════════════════════════════════════════════════════════════ */

/**
 * The frame every object is drawn in: 120×120 user units, positioned by the
 * caller against the stage's bottom-right and cropped by it.
 *
 * `h-auto` with a square `viewBox` is what lets `w-[104px]` be the only size
 * anyone has to think about. The drop shadow is the one the renders carried
 * and is kept light on purpose: each object draws its own ground ellipse, and
 * a heavy CSS shadow under that reads as a second shadow stacked on the
 * first.
 *
 * `pf-lift` rather than `pf-pop` — these are 100px objects, and `pf-pop`
 * scales from 0.55, which at this size reads as the card zooming rather than
 * as a thing being set down.
 */
function StageObject({
  className,
  delay = 260,
  children,
}: {
  className: string;
  delay?: number;
  children: React.ReactNode;
}) {
  return (
    <svg
      viewBox="0 0 120 120"
      aria-hidden
      style={{ transitionDelay: `${delay}ms` }}
      className={`pf-lift pointer-events-none absolute z-10 h-auto select-none drop-shadow-[0_8px_14px_rgba(12,23,17,0.08)] ${className}`}
    >
      {children}
    </svg>
  );
}

/**
 * The ground an object rests on.
 *
 * A radial fade rather than a flat ellipse or an SVG blur: flat reads as a
 * sticker's die-cut edge, and `filter: blur()` on five inline SVGs costs a
 * rasterised layer each for a shape three stops of a gradient draw exactly.
 * `id` is spelled per object because these render once each on the page.
 */
function Ground({ id, cx = 60, cy = 103, rx = 42, ry = 8 }: {
  id: string;
  cx?: number;
  cy?: number;
  rx?: number;
  ry?: number;
}) {
  return (
    <>
      <radialGradient id={id}>
        <stop offset="0" stopColor="#0c1711" stopOpacity="0.20" />
        <stop offset="0.55" stopColor="#0c1711" stopOpacity="0.07" />
        <stop offset="1" stopColor="#0c1711" stopOpacity="0" />
      </radialGradient>
      <ellipse cx={cx} cy={cy} rx={rx} ry={ry} fill={`url(#${id})`} />
    </>
  );
}

/** The two sparkles off an object's upper-left. Inherited straight from the
 *  clay renders, and the one piece of their vocabulary that is pure
 *  decoration — which is why there are two of them and not five. */
function Sparks({ accent }: { accent: string }) {
  return (
    <g fill={accent} aria-hidden>
      <path
        d="M0-7C.6-2.4 2.4-.6 7 0 2.4.6.6 2.4 0 7-.6 2.4-2.4.6-7 0-2.4-.6-.6-2.4 0-7Z"
        transform="translate(13 30)"
        opacity="0.45"
      />
      <path
        d="M0-7C.6-2.4 2.4-.6 7 0 2.4.6.6 2.4 0 7-.6 2.4-2.4.6-7 0-2.4-.6-.6-2.4 0-7Z"
        transform="translate(27 14) scale(0.62)"
        opacity="0.3"
      />
    </g>
  );
}

/** A map pin, drawn from its tip so the caller positions where it *points*. */
function Pin({ x, y, fill, scale = 1 }: { x: number; y: number; fill: string; scale?: number }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${scale})`}>
      <path d="M-8.5-17 0 0l8.5-17Z" fill={fill} />
      <circle cx="0" cy="-26" r="14" fill={fill} />
      <circle cx="0" cy="-26" r="5.5" fill="#fff" />
    </g>
  );
}

/* ══ 01 · Prepare ══════════════════════════════════════════════════════════
   `/tests`

   **The panel is a form.** The computer-delivered player, because it is the
   only part of this area a competitor cannot also claim and the only part
   that can be *shown*: the part banner, a bold stem, the answer box with its
   #568cc3 ring, and the navigator strip under it. A candidate who has sat the
   CD exam recognises it; one who has not learns there is something to
   recognise. The proportions are `feature-grid.tsx`'s `ExamStage`, which
   measured them off the real page.

   **The object is the stack** — three answer sheets with a pencil across
   them, one bubble filled green per row. The panel says what a paper looks
   like; the stack says there are 206 of them, which is the caption's claim
   and the reason this card's object is a quantity rather than a thing. */
function ExamStage({ accent }: { accent: string }) {
  return (
    <Panel>
      <PanelHead title="Part 2" aside={<Chip accent={accent}>14 of 40</Chip>} />
      <div className="px-3 pb-2.5 pt-2">
        <div className="pf-fade text-[10.5px] font-bold leading-[1.35] text-neutral-900">
          Write ONE WORD ONLY for each answer.
        </div>
        <div
          className="pf-fade mt-2 flex w-[60%] items-center gap-1.5 rounded-[6px] border-[1.6px] bg-white px-2 py-[6px]"
          style={{ borderColor: "#568cc3", transitionDelay: "160ms" }}
        >
          <span className="text-[10px] font-semibold text-neutral-800">14</span>
          <span className="h-[7px] flex-1 rounded-full" style={{ backgroundColor: `${accent}33` }} />
        </div>
        <div className="mt-2.5 flex w-[56%] gap-1">
          {[1, 1, 2, 0, 0].map((state, i) => (
            <span
              key={i}
              className="pf-pop h-[14px] flex-1 rounded-[3px] border"
              style={{
                transitionDelay: `${300 + i * 70}ms`,
                backgroundColor: state === 1 ? "#e9f6e2" : "#fff",
                borderColor: state === 2 ? "#568cc3" : "#e5e5e5",
              }}
            />
          ))}
        </div>
      </div>
    </Panel>
  );
}

/** Three answer sheets and the pencil that filled them. */
function ExamObject({ accent }: { accent: string }) {
  return (
    <>
      <Ground id="po1-g" cx={54} cy={97} rx={42} ry={7} />
      {/* three sheets, each turned far enough off the one under it to be
          counted. The first pass offset them by 5° and they read as one sheet
          with a thick border. */}
      <rect
        x="12"
        y="30"
        width="74"
        height="58"
        rx="9"
        fill="#d5e3f6"
        stroke="#b3caea"
        strokeWidth="1.4"
        transform="rotate(-15 50 60)"
      />
      <rect
        x="16"
        y="25"
        width="76"
        height="62"
        rx="9"
        fill="#eaf2fc"
        stroke="#c0d4ee"
        strokeWidth="1.4"
        transform="rotate(-7 54 57)"
      />
      <g transform="rotate(3 56 54)">
        <rect
          x="20"
          y="18"
          width="78"
          height="70"
          rx="9"
          fill="#fff"
          stroke="#a8c3e4"
          strokeWidth="1.6"
        />
        <rect x="29" y="28" width="25" height="5" rx="2.5" fill={accent} opacity="0.5" />
        <rect x="59" y="28" width="13" height="5" rx="2.5" fill={accent} opacity="0.2" />
        {[0, 1, 2].map((row) =>
          [0, 1, 2, 3].map((col) => {
            const on = [1, 0, 2][row] === col;
            return (
              <circle
                key={`${row}-${col}`}
                cx={31 + col * 13}
                cy={45 + row * 11}
                r="4"
                fill={on ? "var(--green)" : "#fff"}
                stroke={on ? "var(--green)" : "#c3d8f1"}
                strokeWidth="1.5"
              />
            );
          }),
        )}
      </g>
      {/* the pencil, laid across the sheet it filled and sticking out past the
          left edge of it — a pencil drawn entirely inside the paper's
          silhouette is a coloured bar. */}
      <g transform="rotate(-12 54 84)">
        <rect x="14" y="80" width="62" height="9" rx="2.5" fill={accent} />
        <rect x="14" y="80" width="62" height="3.2" rx="1.6" fill="#fff" opacity="0.42" />
        <path d="M76 80 90 84.5 76 89Z" fill="#f4e6cb" />
        <path d="M85.5 83.4 90 84.5 85.5 85.6Z" fill="#2f3a44" />
        <rect x="5" y="79" width="10" height="11" rx="3" fill="#dce8f8" />
        <rect x="12.5" y="79" width="3" height="11" fill={accent} opacity="0.45" />
      </g>
      <Sparks accent={accent} />
    </>
  );
}

/* ══ 02 · Choose ═══════════════════════════════════════════════════════════
   `/majors`

   **The panel is a chart.** The quiz's answer: the shortlist it returns,
   ranked, with each subject's fit as a bar and the years it takes to pay
   beside it. A ranked list is the only picture of "choose" that shows the
   choosing rather than the menu, and a bar is the only one of the five panels
   that carries a value the eye reads before the number does.

   **The object is the cap.** This is the card that had no render for four
   commits — see the block header for why that is over. */
function MajorStage({ accent }: { accent: string }) {
  return (
    <Panel>
      <PanelHead title="Your best matches" aside={<Chip accent={accent}>Top 6</Chip>} />

      {/* The top match, fully specified: the subject, how long it takes to
          pay, the fit as a bar and as a figure. */}
      <div className="pf-fade border-b border-neutral-100 px-3 py-[7px]" style={{ transitionDelay: "140ms" }}>
        <div className="flex items-center gap-1.5">
          <span className="min-w-0 flex-1 truncate text-[10.5px] font-semibold text-neutral-800">
            Software engineering
          </span>
          <span className="shrink-0 text-[9.5px] font-semibold tabular-nums text-neutral-400">
            4 yrs
          </span>
        </div>
        <div className="mt-1.5 flex items-center gap-1.5">
          <span className="h-[6px] flex-1 overflow-hidden rounded-full bg-neutral-100">
            <span
              className="pf-grow block h-full w-[94%] rounded-full bg-[var(--green)]"
              style={{ transitionDelay: "260ms" }}
            />
          </span>
          <span className="w-[24px] shrink-0 text-right text-[9.5px] font-bold tabular-nums text-neutral-500">
            94%
          </span>
        </div>
      </div>

      {/* The runner-up, and it carries no figures on purpose. Its row is where
          the cap rests, and a percentage half under a mortarboard reads as a
          number that failed to render rather than as depth. A shorter bar says
          "ranked below the one above" without printing anything the object can
          eat. */}
      <div className="pf-fade px-3 py-[7px]" style={{ transitionDelay: "300ms" }}>
        <span className="block truncate text-[10.5px] font-semibold text-neutral-800">
          Data science
        </span>
        <span className="mt-1.5 block h-[6px] w-[62%] overflow-hidden rounded-full bg-neutral-100">
          <span
            className="pf-grow block h-full w-[88%] rounded-full"
            style={{ backgroundColor: accent, opacity: 0.5, transitionDelay: "420ms" }}
          />
        </span>
      </div>
    </Panel>
  );
}

/** A mortarboard, board over cup, with the tassel carrying the green. */
function MajorObject({ accent }: { accent: string }) {
  return (
    <>
      <Ground id="po2-g" cx={56} cy={96} rx={38} ry={7} />
      <linearGradient id="po2-board" x1="0.2" y1="0" x2="0.7" y2="1">
        <stop offset="0" stopColor="#fdeae0" />
        <stop offset="1" stopColor="#f2c3ae" />
      </linearGradient>
      {/* the cup, lit on top and darker where the board shades it */}
      <path d="M34 54h46v16c0 7.5-9.5 12.5-23 12.5s-23-5-23-12.5Z" fill="#e6a683" />
      <path d="M34 54h46v6.5c0 5.5-9.5 9.5-23 9.5s-23-4-23-9.5Z" fill="#f2bfa4" />
      {/* the board: a face over its own thickness */}
      <path d="M8 49 56 68l48-19v6L56 74 8 55Z" fill="#c9714a" />
      <path
        d="M56 30 104 49 56 68 8 49Z"
        fill="url(#po2-board)"
        stroke={accent}
        strokeWidth="1.4"
        strokeLinejoin="round"
      />
      <circle cx="56" cy="49" r="4" fill={accent} />
      {/* the tassel, over the right edge */}
      <path
        d="M56 49c26 4 36 13 37 26"
        fill="none"
        stroke={accent}
        strokeWidth="3"
        strokeLinecap="round"
      />
      <circle cx="93" cy="75" r="4" fill="var(--green)" />
      <path d="M93 74 88 92h10Z" fill="var(--green)" />
      <Sparks accent={accent} />
    </>
  );
}

/* ══ 03 · Compare ══════════════════════════════════════════════════════════
   `/admission`

   **The panel is a scale**, and this is the card that changed most in the
   redesign. It used to be two rows — Italy, then the UK, each with the band
   it asks for — which is a *list of gates* and says nothing about the reader.
   The argument the card exists to make is that a destination list is useless
   until it is measured against the score you have today, so the destinations
   are now plotted on the band axis itself: the track fills green to 6.5, the
   marker stands on it, Italy sits behind the marker and the UK ahead of it.

   One destination cleared and one short is the whole point of the drawing,
   not a blemish on it — a scale with everything behind the marker is a scale
   nobody needs to read.

   **The object is the globe**, two pins in it, the near one green. */
function CountryStage({ accent }: { accent: string }) {
  /* 5.0 → 7.5 across the track, so a band's position is one expression and
     the axis labels below cannot drift from the marks above them. */
  const at = (band: number) => `${((band - 5) / 2.5) * 100}%`;
  const you = 6.5;

  return (
    <Panel>
      <PanelHead
        title="Destinations"
        aside={
          <span className="rounded-full bg-neutral-100 px-1.5 py-[2px] text-[9.5px] font-extrabold tabular-nums text-neutral-900">
            You {you}
          </span>
        }
      />
      <div className="px-3 pb-3 pt-2.5">
        <div className="relative h-[42px]">
          {/* the two destinations, standing on the bands they ask for */}
          {[
            { name: "Italy", band: 6.0, ok: true },
            { name: "UK", band: 7.0, ok: false },
          ].map((d, i) => (
            <span
              key={d.name}
              className="pf-fade absolute top-0 flex -translate-x-1/2 flex-col items-center"
              style={{ left: at(d.band), transitionDelay: `${260 + i * 130}ms` }}
            >
              <span
                className="whitespace-nowrap rounded-[5px] px-1.5 py-[2px] text-[9px] font-bold"
                style={
                  d.ok
                    ? { backgroundColor: "#e9f6e2", color: "#3d7a2e" }
                    : { backgroundColor: "#fdf1dd", color: "#a06a12" }
                }
              >
                {d.name} {d.band.toFixed(1)}
              </span>
              <span
                className="h-[9px] w-[1.5px]"
                style={{ backgroundColor: d.ok ? "var(--green)" : "#e3b45f" }}
              />
            </span>
          ))}

          {/* the track, filled to the band the reader is carrying */}
          <span
            className="absolute inset-x-0 top-[30px] h-[7px] rounded-full"
            style={{ backgroundColor: `${accent}1f` }}
          />
          <span
            className="pf-grow absolute left-0 top-[30px] h-[7px] rounded-full bg-[var(--green)]"
            style={{ width: at(you), transitionDelay: "140ms" }}
          />
          {/* the marker, standing where the reader is */}
          <span
            className="pf-pop absolute top-[26px] h-[15px] w-[15px] -translate-x-1/2 rounded-full border-[3px] border-white bg-[var(--green)] shadow-[0_1px_3px_rgba(12,23,17,0.25)]"
            style={{ left: at(you), transitionDelay: "520ms" }}
          />
        </div>
      </div>
    </Panel>
  );
}

/** A globe, two pins standing in it. */
function CountryObject({ accent }: { accent: string }) {
  return (
    <>
      <Ground id="po3-g" cx={54} cy={96} rx={36} ry={7} />
      <radialGradient id="po3-globe" cx="0.34" cy="0.28" r="0.88">
        <stop offset="0" stopColor="#ecfbf2" />
        <stop offset="0.5" stopColor="#c6e5d5" />
        <stop offset="1" stopColor="#8fc7a9" />
      </radialGradient>
      <clipPath id="po3-clip">
        <circle cx="54" cy="54" r="37" />
      </clipPath>
      <circle cx="54" cy="54" r="37" fill="url(#po3-globe)" />
      <g clipPath="url(#po3-clip)" fill={accent} opacity="0.4">
        <path d="M18 34c10-7 21-4 26 2 5 7-2 13-10 14-8 1-16-1-19-6-2-4 0-8 3-10Z" />
        <path d="M48 67c11-6 26-3 32 4 5 7 1 15-9 17-13 3-28-2-30-10-1-5 2-9 7-11Z" />
        <path d="M70 25c9-2 17 2 18 8 1 7-6 11-14 10-7-1-11-6-9-12 1-3 3-5 5-6Z" />
      </g>
      <g clipPath="url(#po3-clip)" fill="none" stroke="#fff" strokeOpacity="0.5" strokeWidth="1.4">
        <ellipse cx="54" cy="54" rx="37" ry="14" />
        <ellipse cx="54" cy="54" rx="15" ry="37" />
      </g>
      <circle
        cx="54"
        cy="54"
        r="37"
        fill="none"
        stroke={accent}
        strokeOpacity="0.25"
        strokeWidth="1.6"
      />
      <Pin x={38} y={38} fill={accent} scale={0.5} />
      <Pin x={72} y={58} fill="var(--green)" scale={0.64} />
      <Sparks accent={accent} />
    </>
  );
}

/* ══ 04 · Apply ════════════════════════════════════════════════════════════
   `/admission/universities`

   **The panel is a record with its sources open** — one row from the
   universities list, and under it the three figures a reader actually
   compares on, each tied to the university's own page. That link is what
   `uni-schema.mjs` refuses a record without, and it is the one claim in this
   market an agency's spreadsheet cannot make.

   The row names no university and prints no fee on purpose. The card's claim
   is that these figures are *cited*, and a cited figure drawn on a marketing
   surface has to be a real one kept in step with the corpus; the shape of the
   row makes the same claim and cannot go stale. The count in the caption is
   the figure, and it is pinned.

   **The object is the building**, with the green seal resting on its steps. */
function UniversityStage({ accent }: { accent: string }) {
  return (
    <Panel>
      <PanelHead
        title="Universities"
        aside={
          <span className="rounded-full bg-neutral-100 px-1.5 py-[2px] text-[8px] font-bold uppercase tracking-[0.08em] text-neutral-500">
            bachelor&rsquo;s
          </span>
        }
      />
      <div className="px-3 pb-2.5 pt-2.5">
        <div className="pf-fade flex items-center gap-1.5">
          <span className="h-[8px] w-[44%] rounded-full bg-neutral-200" />
          <Chip accent={accent}>Band 5.5</Chip>
        </div>
        {/* The sources, high in the panel on purpose. They sat under the
            figures at first, which put them exactly where the object rests —
            and a source chip reading "Deadl…" under a building's pediment is
            the one thing this card must not draw. The grey figures below take
            the crop instead: they are the part that carries no claim. */}
        <div className="mt-2 flex items-center gap-1">
          {["Band", "Fee", "Deadline"].map((f, i) => (
            <span
              key={f}
              className="pf-pop flex shrink-0 items-center gap-[3px] whitespace-nowrap rounded-[5px] bg-[#eef8e9] px-1 py-[2px] text-[8px] font-bold text-[#3d7a2e]"
              style={{ transitionDelay: `${240 + i * 110}ms` }}
            >
              <LinkGlyph />
              {f}
            </span>
          ))}
        </div>
        <div className="mt-2.5 flex w-[72%] items-center gap-1.5">
          {[38, 24, 30].map((w, i) => (
            <span
              key={i}
              className="pf-grow h-[6px] rounded-full"
              style={{
                width: `${w}%`,
                backgroundColor: `${accent}30`,
                transitionDelay: `${520 + i * 90}ms`,
              }}
            />
          ))}
        </div>
      </div>
    </Panel>
  );
}

/** The link mark on a source chip. Drawn open, with a gap between the halves,
 *  because at 9px the closed figure-eight the icon sets use is a smudge. */
function LinkGlyph() {
  return (
    <svg viewBox="0 0 12 12" className="h-[8px] w-[8px] shrink-0" aria-hidden>
      <path
        d="M5 7a2.2 2.2 0 0 0 3.1 0l1.6-1.6a2.2 2.2 0 0 0-3.1-3.1L5.8 3.1M7 5a2.2 2.2 0 0 0-3.1 0L2.3 6.6a2.2 2.2 0 0 0 3.1 3.1l.8-.8"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
      />
    </svg>
  );
}

/** A faculty front — pediment, four columns, steps — with the cited seal. */
function UniversityObject({ accent }: { accent: string }) {
  return (
    <>
      <Ground id="po4-g" cx={55} cy={95} rx={42} ry={7} />
      <linearGradient id="po4-ped" x1="0.2" y1="0" x2="0.6" y2="1">
        <stop offset="0" stopColor="#fffaf0" />
        <stop offset="1" stopColor="#f1ddb5" />
      </linearGradient>
      <rect x="10" y="82" width="90" height="8.5" rx="3.5" fill="#e2cc9f" />
      <rect
        x="17"
        y="74"
        width="76"
        height="8.5"
        rx="3"
        fill="#fbf2df"
        stroke="#e0c99c"
        strokeWidth="1.2"
      />
      {[0, 1, 2, 3].map((i) => (
        <rect
          key={i}
          x={24 + i * 16}
          y="46"
          width="9.5"
          height="29"
          rx="3.5"
          fill="#fffaf0"
          stroke="#e2cda1"
          strokeWidth="1.2"
        />
      ))}
      <rect
        x="17"
        y="39"
        width="76"
        height="8.5"
        rx="3"
        fill="#f4e2bc"
        stroke="#e0c99c"
        strokeWidth="1.2"
      />
      <path
        d="M55 12 99 39H11Z"
        fill="url(#po4-ped)"
        stroke="#d9be8c"
        strokeWidth="1.4"
        strokeLinejoin="round"
      />
      <circle cx="55" cy="29" r="4.4" fill={accent} opacity="0.4" />
      {/* the seal, resting on the steps */}
      <circle cx="88" cy="72" r="13" fill="var(--green)" />
      <path
        d="M82 72.4 86.2 76.5l8-8.7"
        fill="none"
        stroke="#fff"
        strokeWidth="2.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <Sparks accent={accent} />
    </>
  );
}

/* ══ 05 · Work ═════════════════════════════════════════════════════════════
   `/job`

   **The panel is a fact sheet** — the two questions a school leaver here
   actually opens a job page with, does it need a diploma and can it be done
   from Tashkent, answered, with the third starting under the crop. Research
   looks like answers to questions, which is why this is a detail sheet and
   not the field map. No pay figure: `PAY_SOURCED` is false and salary never
   appears on a marketing surface.

   **The object is the case**, its badge carrying the green as three rising
   bars rather than a tick — the tick is already the panel's mark twice over,
   and the same shape three times on one card stops meaning anything. */
function JobStage({ accent }: { accent: string }) {
  const facts = [
    { q: "Diploma", a: "Not required" },
    { q: "Work from", a: "Remote" },
  ];

  return (
    <Panel>
      <PanelHead title="Frontend Developer" aside={<Chip accent={accent}>IT</Chip>} />
      {facts.map((f, i) => (
        <div
          key={f.q}
          className="pf-fade flex items-center gap-2 border-b border-neutral-100 px-3 py-[9px] last:border-b-0"
          style={{ transitionDelay: `${140 + i * 150}ms` }}
        >
          <span className="w-[52px] shrink-0 text-[8px] font-bold uppercase tracking-[0.08em] text-neutral-400">
            {f.q}
          </span>
          <span className="min-w-0 flex-1 truncate text-[10.5px] font-semibold text-neutral-800">
            {f.a}
          </span>
          <Tick size={13} />
        </div>
      ))}
    </Panel>
  );
}

/** A case, handle up, with the growth badge on its corner. */
function JobObject({ accent }: { accent: string }) {
  return (
    <>
      <Ground id="po5-g" cx={54} cy={94} rx={40} ry={7} />
      <linearGradient id="po5-case" x1="0.2" y1="0" x2="0.6" y2="1">
        <stop offset="0" stopColor="#f1ebfc" />
        <stop offset="1" stopColor="#d5c5f0" />
      </linearGradient>
      <path
        d="M40 42v-8a7 7 0 0 1 7-7h14a7 7 0 0 1 7 7v8"
        fill="none"
        stroke={accent}
        strokeWidth="5"
        strokeLinecap="round"
      />
      <rect
        x="12"
        y="40"
        width="84"
        height="50"
        rx="11"
        fill="url(#po5-case)"
        stroke={accent}
        strokeOpacity="0.4"
        strokeWidth="1.6"
      />
      <path d="M12 57h84v13H12Z" fill={accent} opacity="0.16" />
      <rect
        x="46"
        y="56"
        width="16"
        height="15"
        rx="4"
        fill="#fff"
        stroke={accent}
        strokeOpacity="0.45"
        strokeWidth="1.5"
      />
      {/* the badge: three rising bars, not a tick — the panel already ticks twice */}
      <circle cx="88" cy="48" r="13" fill="var(--green)" />
      <rect x="82" y="50" width="3.8" height="5.6" rx="1.6" fill="#fff" />
      <rect x="86.6" y="46.6" width="3.8" height="9" rx="1.6" fill="#fff" />
      <rect x="91.2" y="42.8" width="3.8" height="12.8" rx="1.6" fill="#fff" />
      <Sparks accent={accent} />
    </>
  );
}

/* ══════════════════════════════════════════════════════════════════════════
   The five decisions
   ══════════════════════════════════════════════════════════════════════════ */

/**
 * `step`/`stepLabel` print as each card's eyebrow — "01 · Prepare" — so the
 * order of the journey is stated rather than left to the grid's own
 * geometry, which a phone's single-column stack cannot carry anyway. The five
 * labels are verbs and read as one sentence down the row: prepare, choose,
 * compare, apply, work.
 *
 * `caption` is the one line of copy a card gets, and it carries **exactly one
 * count**. `landing-facts.test.ts` re-derives each of them from the corpus it
 * counts (the books directory, `MAJORS`, `ADMISSION_PACKAGES`, the
 * universities index, `FIELDS`) and fails the build if a figure here drifts.
 * Retype one only against the data it names, never round one for rhythm, and
 * do not add a second figure to a line — five cards each shouting three
 * numbers is the wall of text this pass removed.
 */
type PillarSpec = {
  step: string;
  stepLabel: string;
  title: string;
  caption: string;
  tint: keyof typeof TINTS;
  /**
   * What a screen reader is told the stage shows.
   *
   * It lives on the card rather than inside each `<svg>` because the drawing
   * is `aria-hidden` and the frame around it carries `role="img"` — the same
   * split `feature-grid.tsx` uses. Say what the picture *is a picture of*,
   * never what it looks like: "the practice library" reads as information,
   * "a grid of rectangles" reads as a bug report.
   */
  label: string;
};

/**
 * The titles are five nouns and nothing else.
 *
 * They used to be sentences — "The subject the degree is in", "The country,
 * and the way in", "The job the degree is for" — which read well one at a
 * time and, stacked five deep with a paragraph under each, read as an essay.
 * The eyebrow already says which step this is and the caption already says
 * how much of it there is; the title only has to name the thing being
 * decided. Read down the row they are the journey: the exam, the subject, the
 * country, the university, the job.
 */
const PILLARS: PillarSpec[] = [
  {
    step: "01",
    stepLabel: "Prepare",
    title: "The exam",
    label:
      "A study desk with a half-filled answer sheet, a pencil and headphones, over the list of full mock tests waiting",
    caption: "206 practice papers, on the screen you meet on test day.",
    tint: "sky",
  },
  {
    step: "02",
    stepLabel: "Choose",
    title: "The subject",
    label:
      "The major shortlist: the subjects a quiz returns, ranked, with how long each takes to pay",
    caption: "85 majors, ranked by years to a first paycheck.",
    tint: "coral",
  },
  {
    step: "03",
    stepLabel: "Compare",
    title: "The country",
    label:
      "Four destinations with the language bar each one sets, read against the band you have today",
    caption: "33 destinations, measured against the band you have today.",
    tint: "sage",
  },
  {
    step: "04",
    stepLabel: "Apply",
    title: "The university",
    label:
      "The universities list: entry band, tuition and deadline for each, with the university's own page cited behind every figure",
    caption: "192 universities, with every figure cited.",
    tint: "sand",
  },
  {
    step: "05",
    stepLabel: "Work",
    title: "The job",
    label:
      "One job from the career map, answered: the diploma it needs, where it can be done from, the English it asks for",
    caption: "800+ jobs across 55 fields, researched one by one.",
    tint: "lilac",
  },
];

/* ══════════════════════════════════════════════════════════════════════════
   Card parts

   The sheet, its rule, and the two registers either side of it. Every one of
   these is `feature-grid.tsx`'s construction, copied rather than
   approximated — see this file's header for why the two sections now share
   one card, and that file's `FeatureCard` for the reasoning behind each
   property. Two sections building the same edge two different ways is what
   makes a page look assembled rather than designed.

   Four compositions share these atoms rather than one `<PillarCard>` taking
   a `layout` prop: the slots differ in what goes above what, and a single
   component reordering itself through three booleans is harder to read than
   four short JSX blocks that each say plainly what they draw.
   ══════════════════════════════════════════════════════════════════════════ */

/**
 * The sheet.
 *
 * White face, hairline border, 26px radius, and the 8px slab under it. The
 * slab is `#d3d6d1` — the page's own ink laid over white at about a fifth,
 * which is `feature-grid.tsx`'s number and is chosen for the reason that file
 * records: a politer darkening is present in the computed style and invisible
 * on the page.
 *
 * It replaced four tinted slabs, each with a coloured slab of its own hue.
 * The tints did not die with them — they moved *inside*, to the stage ground
 * and the drawing on it (see `TINTS`), which is where a colour can still tell
 * the four cards apart without making the card itself the loudest shape on
 * the page.
 *
 * `overflow-hidden` is load-bearing twice: it crops each stage at its rule,
 * and it is why the slab is a `box-shadow` and never a `border-bottom` — a
 * border sits inside the element, so the clip would cut it at its own inner
 * edge and every card would stop short of its visual bottom.
 *
 * On hover the face lifts 2px while the slab grows 2px, so the base stays put
 * and only the sheet moves. A fixed slab rises with the card and opens a gap
 * underneath, which reads as the whole thing peeling off the page.
 */
function Card({
  className = "",
  children,
}: {
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <article
      className={`pillar-stage-in relative isolate flex flex-col overflow-hidden rounded-[26px] border border-neutral-200 bg-white shadow-[0_8px_0_#d3d6d1,0_20px_30px_-16px_rgba(12,23,17,0.22)] transition-[transform,box-shadow] duration-300 hover:-translate-y-0.5 hover:shadow-[0_10px_0_#d3d6d1,0_24px_34px_-16px_rgba(12,23,17,0.26)] ${className}`}
    >
      {children}
    </article>
  );
}

/**
 * The stage: the register above the rule, and the only place a picture goes.
 *
 * `flex-1` over a `min-h`, not a fixed height, and it is the stage rather than
 * the copy that takes the slack: the foot below the rule is an eyebrow, a
 * one-word title and one line, so every pixel a card gains goes to the
 * picture. That is the whole shape of this pass — the drawing grew because
 * the copy shrank.
 *
 * The three cards on the top row are narrower than the two below, so the
 * stages are not one shared frame the way `feature-grid.tsx`'s six are.
 *
 * The ground is the card's tint at about a twentieth — enough that five cards
 * side by side still read as five different things, far too little to fight
 * the copy under it. `role="img"` plus a label, because the `<svg>` inside is
 * `aria-hidden`: one sentence per picture, not a described shape tree.
 */
function Stage({
  p,
  className = "",
  children,
}: {
  p: PillarSpec;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <div
      role="img"
      aria-label={p.label}
      className={`relative flex-1 overflow-hidden border-b border-neutral-200 ${className}`}
      style={{ backgroundColor: TINTS[p.tint].stage }}
    >
      {children}
    </div>
  );
}

/** The register below the rule.
 *
 *  Tighter than `feature-grid.tsx`'s padding, which this used to copy exactly.
 *  That padding was sized for a three-line body; this foot holds one line, and
 *  a one-line paragraph inside a 28px frame reads as a caption that has lost
 *  its paragraph rather than as a deliberate single line. */
function Body({ className = "", children }: { className?: string; children: React.ReactNode }) {
  return <div className={`px-[22px] pb-[22px] pt-[18px] ${className}`}>{children}</div>;
}

/** The journey's order, stated rather than left to the grid's geometry — which
 *  a phone's single-column stack cannot carry anyway. */
function Eyebrow({ p }: { p: PillarSpec }) {
  return (
    <span className="block text-[10px] font-bold uppercase tracking-[0.16em] text-neutral-500">
      {p.step} · {p.stepLabel}
    </span>
  );
}

/* h3, not h2: the section heading above is this grid's h2, so a card title at
   the same level would tell a screen reader the page has five peers here
   rather than one section with five cards.

   Sized for the column the row of five actually gives it: 20px is the largest
   size that keeps all five titles — "The university" is the long one — on a
   single line at the width the row hands out. */
function Title({ children }: { children: React.ReactNode }) {
  return (
    <h3 className="mt-2 text-[20px] font-semibold leading-[1.18] tracking-[-0.022em] text-neutral-950">
      {children}
    </h3>
  );
}

/** One sentence, one count. See the `PILLARS` header for why that is a rule
 *  and not a preference.
 *
 *  Set at 14px on `neutral-600`, which is a step quieter than the 14.5px
 *  `neutral-700` the three-line captions used: this line is support under a
 *  title that now carries the card, and copy that reads as loudly as the thing
 *  it supports is copy the eye has to decide about. */
function Caption({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return (
    <p className={`mt-2 text-[13.5px] leading-[1.5] text-neutral-600 ${className}`}>{children}</p>
  );
}

/**
 * Adds `pillars-live` to the section the first time it comes into view, which
 * is what starts the illustration animations (see `.pf-*` in globals.css).
 *
 * It has to be view-triggered rather than run-on-mount: the section sits below
 * the fold, so a mount animation would finish before anyone scrolled to it and
 * every picture would be found already at rest. Observing once and
 * unobserving also means nothing replays on every scroll past.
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

/**
 * The road, drawn per cell.
 *
 * One 30px strip above every card: a lane, a dashed centre line down it, the
 * milestone disc, and — on all but the last card — the ramp down to the next
 * one. See this file's header for the geometry and for why it is five CSS
 * pieces rather than one SVG laid over the grid.
 *
 * The disc takes the card's own accent, which is the one place in this section
 * those five hues appear at full strength: everywhere else they are the stage
 * ground at a twentieth, or line weight inside a drawing. Five saturated marks
 * descending across a white section is the section's loudest gesture and it is
 * spent on the one thing the block exists to say — that these are five steps
 * and they go in this order.
 *
 * `var(--green)` is deliberately not used here. Inside the drawings that green
 * means "resolved" — a paper sat, a bar cleared, a figure cited — and a green
 * milestone would read as "this step is done".
 */
function RoadSegment({ p, first, last }: { p: PillarSpec; first: boolean; last: boolean }) {
  /* The road starts at the first milestone and stops at the last. A lane
     running the full width of the end cells leaves a stub of road hanging off
     each side of the section, which reads as a drawing that was cropped rather
     than a route with a beginning and an end. */
  const lane = { left: first ? "50%" : 0, right: last ? "50%" : 0 };
  const line = {
    left: first ? "calc(50% + 24px)" : "24px",
    right: last ? "calc(50% + 24px)" : "24px",
  };

  return (
    <div className="relative mb-3 h-[30px]" aria-hidden>
      {/* the lane */}
      <span className="absolute top-[12px] h-[7px] rounded-full bg-[#dedad0]" style={lane} />

      {/* the centre line, inset so it never runs out from under a milestone */}
      <span
        className="absolute top-[14.5px] h-[2px]"
        style={{
          ...line,
          backgroundImage:
            "repeating-linear-gradient(to right, #ffffff 0 9px, transparent 9px 19px)",
        }}
      />

      {/* the ramp: 42px at 47° lands on the next card's lane, 28px right and
          30px down. Off below `xl`, where there is no next card beside this
          one to land on. */}
      {last ? null : (
        <span className="absolute left-full top-[12px] hidden h-[7px] w-[42px] origin-left rotate-[47deg] rounded-full bg-[#dedad0] xl:block" />
      )}

      {/* the milestone */}
      <span
        className="absolute left-1/2 top-0 flex h-[30px] w-[30px] -translate-x-1/2 items-center justify-center rounded-full text-[11px] font-extrabold tabular-nums text-white ring-[3px] ring-white"
        style={{ backgroundColor: TINTS[p.tint].accent }}
      >
        {p.step}
      </span>
    </div>
  );
}

/**
 * The panel and the object for each card, in `PILLARS`' own order.
 *
 * Kept beside the grid rather than on `PillarSpec`, because the data is what a
 * writer edits and neither of these is copy.
 *
 * **Placement is shared, and only the tilt is per card.** The old renders each
 * needed their own offset and width — a monitor standing up, a globe, a
 * passport lying flat are three different silhouettes, and one corner rule
 * stamped all three into the same square. These five are composed to the same
 * 120×120 window on purpose (see `StageObject`), so one placement is correct
 * for all of them by construction, and five hand-tuned offsets would only be
 * five things to re-tune the next time the row changes width.
 *
 * What the placement has to clear is the panel above it. Five columns inside
 * `container-wide` is a 211px card, so `w-[108px]` sunk to `-bottom-4 -right-3`
 * puts the first ink at about x=124, y=106 — under and right of where every
 * panel's live content stops. That is why each panel ends its last *labelled*
 * row around 100px and leaves a grey strip beneath: the strip is what the
 * object is allowed to rest on.
 *
 * Below `xl` the row falls to two columns and then one, so a card is 290 to
 * 610px wide with the same 186px stage — a 108px object in the corner of that
 * reads as a sticker someone forgot to scale. It steps up to 150px, which is
 * the same *fraction* of the stage it occupies in the five-column row.
 *
 * `delay` staggers the five objects behind their own panels rather than with
 * them: the panel is what the card is about, and an object arriving first
 * reads as the illustration announcing the product instead of the other way
 * round.
 */
const OBJECT_AT =
  "-bottom-6 -right-5 w-[150px] xl:-bottom-4 xl:-right-3 xl:w-[108px]";

const STAGES: ReadonlyArray<{
  Draw: (p: { accent: string }) => React.ReactElement;
  Obj: (p: { accent: string }) => React.ReactElement;
  /** A degree or two, so five objects in a row do not sit to attention. */
  tilt: string;
  delay: number;
}> = [
  { Draw: ExamStage, Obj: ExamObject, tilt: "-rotate-[4deg]", delay: 360 },
  { Draw: MajorStage, Obj: MajorObject, tilt: "rotate-[3deg]", delay: 400 },
  { Draw: CountryStage, Obj: CountryObject, tilt: "rotate-[2deg]", delay: 440 },
  { Draw: UniversityStage, Obj: UniversityObject, tilt: "-rotate-[3deg]", delay: 480 },
  { Draw: JobStage, Obj: JobObject, tilt: "rotate-[3deg]", delay: 520 },
];

/**
 * The row.
 *
 * `--stair` is set per card from its index and applied as top padding at `xl`
 * only, which is what steps the row down. Padding rather than margin so the
 * ramp above the card has a box to sit in, and a CSS variable rather than five
 * literals so the slope is one number: change 30 here and the ramp's `rotate`
 * and `w` in `RoadSegment` change with it.
 *
 * Below `xl` it is two columns and then one, in journey order, with the road's
 * ramp off — see this file's header.
 */
function PillarGrid() {
  return (
    <div className="mt-12 grid grid-cols-1 items-start gap-5 sm:grid-cols-2 xl:grid-cols-5 xl:gap-x-7">
      {PILLARS.map((p, i) => {
        const { Draw, Obj, tilt, delay } = STAGES[i];
        return (
          <div
            key={p.step}
            className="xl:pt-[var(--stair)]"
            style={{ "--stair": `${i * 30}px` } as React.CSSProperties}
          >
            <RoadSegment p={p} first={i === 0} last={i === PILLARS.length - 1} />
            {/* One height for all five, set by the longest caption, so the
                feet run parallel to the road instead of staggering a second
                time. `xl:` only — the road is the reason this height exists,
                and below `xl` there is no road, so the same number is just
                sixty pixels of dead air under a one-line caption. `items-start` on the grid is the other half: without it
                every cell stretches to the tallest one, which on a stepped row
                is the *last* cell, and card 01 grows a hundred and twenty
                pixels of dead air under its copy. */}
            <Card className="xl:min-h-[344px]">
              <Stage p={p} className="min-h-[186px] flex-none">
                <Draw accent={TINTS[p.tint].accent} />
                <StageObject className={`${OBJECT_AT} ${tilt}`} delay={delay}>
                  <Obj accent={TINTS[p.tint].accent} />
                </StageObject>
              </Stage>
              <Foot p={p} />
            </Card>
          </div>
        );
      })}
    </div>
  );
}

/** The foot every card shares: which step, what it is, how much of it there
 *  is. Identical on all five — the old wide card set its copy beside the
 *  picture, and one card built differently from its neighbours is the thing a
 *  reader notices instead of the journey. */
function Foot({ p }: { p: PillarSpec }) {
  return (
    <Body>
      <Eyebrow p={p} />
      <Title>{p.title}</Title>
      <Caption>{p.caption}</Caption>
    </Body>
  );
}

export function Pillars() {
  const liveRef = useLiveOnView<HTMLElement>();

  return (
    <section
      id="platform-overview"
      ref={liveRef}
      /* Bottom padding is not spacing taste — it is the room each card's own
         base needs. Every card carries `0 8px 0 <slab>, …`, so its paint
         reaches past its own box; a section with no bottom padding lets that
         paint fall into whatever comes next. */
      className="scroll-mt-16 bg-white pt-16 pb-14 sm:pt-24 sm:pb-20"
    >
      <div className="container-wide">
        <p className="text-center text-[11px] font-bold uppercase tracking-[0.22em] text-[var(--green-deep)]">
          The journey
        </p>
        <h2 className="mx-auto mt-2 max-w-2xl text-center text-[clamp(1.7rem,3.1vw,2.35rem)] font-medium leading-[1.12] tracking-[-0.02em] text-neutral-950">
          From the first mock to the first job
        </h2>
        {/* The standfirst names the shape of what follows, which the heading
            cannot: "from the first mock to the first job" says where the
            journey starts and ends and nothing about it being five steps, in
            order, each with a surface behind it. It stays one line — the
            cards say the rest. */}
        <p className="mx-auto mt-3 max-w-xl text-center text-[15px] leading-[1.55] text-neutral-500">
          Five decisions, in the order you actually make them — and what Imora
          carries for each one.
        </p>

        <PillarGrid />
      </div>
    </section>
  );
}
