"use client";

import React from "react";

/**
 * "Everything under one login" — the six areas, as feature cards.
 *
 * ── The shape ──────────────────────────────────────────────────────────────
 * Each card is a white sheet with a hairline border, split by a rule into two
 * halves that do different jobs:
 *
 *   stage   the top ~55%. A piece of the product drawn large — a navigator,
 *           a band gauge, a plan — and *clipped* by the rule, so it reads as
 *           a window onto something bigger rather than a thumbnail set in a
 *           box. The clipping is the whole trick: a list that runs off the
 *           bottom says "there is more of this", a list that ends says "that
 *           is all there is".
 *   body    a title and one sentence, held to a measure, with a rendered
 *           object resting in the corner beside them and breaking the card's
 *           edge.
 *
 * Both, not either.
 * The drawing is why the card says something a competitor could not also say;
 * the object is why a wall of six white sheets reads from across a room. They
 * are kept in *separate registers* on purpose (see the note on the object
 * below): stacked in one frame these particular six collide, because the
 * renders were commissioned from the same briefs as the drawings. A render
 * that 404s simply leaves its drawing standing alone.
 *   body    a title, one sentence, and the app's own primary button
 *           (`.btn-solid`) going to the area.
 *
 * ── Pillars wears this card too now ──────────────────────────────────────
 * This card used to be the *answer* to Pillars: that section was four tinted
 * slabs with a soft illustration on each, so this one went white and ruled on
 * the argument that a reader who has just met a row of tinted slabs needs the
 * next section to look different before it can read as a different altitude.
 *
 * Pillars is cut from this same sheet as of this pass — white face, hairline,
 * 26px radius, 8px slab, a rule over a title and one line — so that argument
 * no longer describes the page. What separates the two sections now is what
 * their stages *draw*, which was always the half doing the real work:
 *
 *   Pillars draws the **corpus** — a wall of paper, eighty-five tiles, a year
 *   of deadlines, a field of jobs. Quantity as texture, shown whole.
 *
 *   This grid draws **one reading** — a band, a plan, a road half walked —
 *   and clips it at the rule, so each card is a window onto something bigger.
 *
 * That split is the live rule, and the section below enforces it from this
 * side: no stage here prints a corpus count. See `pillars.tsx`'s header for
 * the same reasoning from the other end.
 *
 * ── Six areas, not twelve features ────────────────────────────────────────
 * A card is an **area**, and the sentence under it names what is inside. A
 * grid of mechanics has no natural place to stop — the first cut here was
 * eight cards proving one mechanic each and still missed the writing drills,
 * the drawn plans and the universities list — while a visitor scanning a
 * landing page is asking "what is in here", not "list your endpoints".
 *
 * ── What the stages may say ───────────────────────────────────────────────
 * Pillars owns the headline counts (papers, drills, destinations, majors,
 * fields, jobs — see `landing-facts.test.ts`), and this grid stays off them.
 * What a stage shows is *product state*: a band, a plan, a road half walked.
 * Every figure drawn inside a stage is a plausible single reading, never a
 * claim about the corpus, which is what lets it be an illustration rather
 * than a statistic that has to be pinned to a file.
 */

/* ── Stage ─────────────────────────────────────────────────────────────────
   Fixed height, clipped, ruled underneath. The height is the one number the
   six stages share; everything drawn inside is positioned against it and
   may run past its foot on purpose. */
function Stage({ children, label }: { children: React.ReactNode; label: string }) {
  return (
    <div
      className="relative h-[268px] overflow-hidden border-b border-neutral-200"
      role="img"
      aria-label={label}
    >
      {children}
    </div>
  );
}

/* ── The object on the stage ───────────────────────────────────────────────
   Both, not either: a drawn panel of real product UI, with a rendered object
   resting on its corner and breaking the frame. Pillars used to build the
   same pairing one section up and no longer does — its four stages are inline
   SVG and carry no render, so this grid is the only place a commissioned
   object still lands. The drawing is what a
   competitor cannot claim (the exam stage is a reproduction measured off the
   real player); the object is what makes a wall of six white sheets read from
   across a room. Neither does the other's job.

   It lands in the stage's **bottom-right**, and that is not a free choice:
   every drawn stage anchors from the top (`absolute inset-x-* top-*`) and
   runs off the foot of the 268px frame on purpose, so the bottom-right is the
   one region already being cropped. The object covers nothing the drawing was
   still saying.

   Two thirds of it hangs outside the frame. A drawing framed inside the
   padding is an icon; one breaking the edge is a photograph of a thing. The
   wrapper's `overflow-hidden` does the cropping, so the render needs no matte.

   A 404 leaves an empty box, so the failure is caught two ways: `onError` for a load that
   fails after hydration, and a ref check for one that failed before React
   attached the handler. Either way the object is dropped and the drawn stage
   stands alone — six cards with no renders yet is a state the page survives
   looking finished, which is what let these land one at a time.

   Decorative: empty alt and `aria-hidden`. The frame around it already
   carries the stage's `role="img"` and label. */
function StageObject({ src, className }: { src: string; className: string }) {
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
    /* Straight from `/public`, not through `next/image`.
       `scripts/media/build-landing-art.mjs` already writes this file at 512px
       — 3x the 168px the widest `artClass` draws — so the optimizer has
       nothing left to win and costs a round trip per object on a cold CDN,
       which is what had these arriving after the section did. 265KB of PNG
       became 20KB of WebP; six of them, 1.36MB → 116KB.

       Eager, because these are what the section *is*: lazy meant the six
       cards painted empty and the objects dropped in behind the reader as
       they scrolled. `fetchPriority="low"` keeps that promise off the hero's
       critical path — they queue behind the LCP image and still land long
       before anyone reaches the grid. */
    // eslint-disable-next-line @next/next/no-img-element
    <img
      ref={checkOnAttach}
      src={src}
      alt=""
      aria-hidden
      width={512}
      height={341}
      loading="eager"
      fetchPriority="low"
      decoding="async"
      onError={fail}
      /* Light on purpose. These renders carry their own soft contact
         shading, and a heavier shadow reads as a second one stacked under
         the first — a sticker stuck onto a sticker. */
      className={`pointer-events-none absolute z-10 h-auto select-none drop-shadow-[0_12px_20px_rgba(12,23,17,0.10)] ${className}`}
    />
  );
}

/* ══ 1 · Mock exams ════════════════════════════════════════════════════════
   `/tests`, `src/components/exam/CdExamShell.tsx`

   The stage is the computer-delivered player, because it is the only part of
   this area a competitor cannot also claim and the only part that can be
   *shown*. It is a reproduction, not an illustration — the shell was
   measured off 2x screenshots of the real Inspera page, so these are its
   proportions: the header rule, the #f1f2ed part banner, a bold stem, the
   square answer box with its #568cc3 ring, and the navigator with the
   answered-tick row above the cells. A candidate who has sat the CD exam
   recognises the strip; one who has not learns there is something to
   recognise. */
function ExamStage() {
  /* Answered / current / untouched. A real navigator mid-paper is mostly
     answered with a ragged tail, never a tidy half-and-half. */
  const cells = [1, 1, 1, 1, 2, 0, 0];
  return (
    <Stage label="The computer-delivered exam screen, mid-paper">
      <div className="absolute inset-x-7 top-6 rounded-t-xl border border-b-0 border-[#d0d0d0] bg-white shadow-[0_1px_0_rgba(0,0,0,0.02)]">
        <div className="flex items-center gap-2 border-b border-[#c1c1c1] px-3 py-2">
          <span className="h-2.5 w-2.5 rounded-[3px] bg-neutral-800" aria-hidden />
          <span className="h-2 w-16 rounded-full bg-neutral-200" aria-hidden />
          <span className="ml-auto text-[11px] font-semibold tabular-nums text-neutral-500">32:14</span>
          <span className="h-3 w-3 rounded-[3px] bg-neutral-200" aria-hidden />
          <span className="h-3 w-3 rounded-[3px] bg-neutral-200" aria-hidden />
        </div>
        <div className="border-b border-[#d5d5d5] bg-[#f1f2ed] px-3 py-1.5 text-[11px] font-semibold text-neutral-700">
          Part 2 &middot; Questions 11&ndash;17
        </div>
        <div className="px-3.5 pb-3 pt-3">
          <p className="text-[12px] font-bold text-neutral-900">Questions 11&ndash;17</p>
          <p className="mt-1 text-[11px] leading-[1.5] text-neutral-600">
            Complete the notes below. Write <span className="font-bold">ONE WORD ONLY</span> for
            each answer.
          </p>
          <div className="mt-3 flex items-center gap-2">
            <span className="text-[12px] font-semibold tabular-nums text-neutral-800">15</span>
            <span className="text-[12px] text-neutral-700">Meet at the</span>
            <span className="flex h-[22px] w-[92px] items-center border border-[#568cc3] bg-white px-1.5 text-[12px] font-bold text-neutral-900 ring-2 ring-[#568cc3]/70">
              north gate
            </span>
          </div>
        </div>
        <div className="border-t border-[#e6e6e6] px-3 pb-3 pt-2">
          <div className="flex gap-1">
            {cells.map((state, i) => (
              <span
                key={i}
                className={`h-[3px] flex-1 rounded-full ${state === 1 ? "bg-[var(--green)]" : "bg-neutral-200"}`}
                aria-hidden
              />
            ))}
          </div>
          <div className="mt-1.5 flex gap-1">
            {cells.map((state, i) => (
              <span
                key={i}
                className={`flex h-[24px] flex-1 items-center justify-center rounded-[3px] border text-[11px] font-semibold tabular-nums ${
                  state === 2
                    ? "border-[#568cc3] bg-white text-neutral-900 ring-1 ring-[#568cc3]"
                    : "border-[#dddddd] bg-[#fafafa] text-neutral-500"
                }`}
              >
                {11 + i}
              </span>
            ))}
          </div>
        </div>
      </div>
    </Stage>
  );
}

/* ══ 2 · Drills ════════════════════════════════════════════════════════════
   `/drills`, `/drills/listening`, `/drills/writing`, `/drills/speaking`

   Four rows because there are four hubs, and the card's body makes the same
   claim in words — a reader who takes it from the sentence finds it confirmed
   by the picture, and one who scans the picture first reads it before the
   sentence.

   It replaced a single listening site plan. That drawing was accurate about
   one drill and silent about the other three sections, and sitting next to a
   card titled "Writing & Speaking Marking" it actively taught the wrong
   thing: that the productive skills are graded but never drilled.

   **The unit is printed per row and it differs** — "by question type", "by
   task", "by part". That is the honest structure rather than a tidier
   parallel: Writing is cut by Task 1 / Task 2 type and Speaking by the
   examiner's own three parts, so a row claiming "Speaking by question type"
   would be a sentence no screen in the product could back up. The differing
   units are also the evidence that these are four real hubs and not one hub
   with a filter on it.

   Type names are the real ones (`drills-wire.ts`, `task-types.ts`,
   `kinds.ts`). No row carries a count: the corpus totals are Pillars' to
   print, and `landing-facts.test.ts` enforces that split.

   Both axes are clipped, which is the stage grammar doing the work the
   numbers are not allowed to. The panel runs off the foot of the frame like
   every other stage, and each row's chips run off its right edge — together
   they say "there is more of this in every one of these" without claiming a
   figure that would have to be pinned to a file. */
function DrillsStage() {
  const sections = [
    {
      name: "Listening",
      unit: "by question type",
      chips: ["Map / Plan Labelling", "Form / Note Completion"],
    },
    {
      name: "Reading",
      unit: "by question type",
      chips: ["Matching Headings", "True / False / Not Given"],
    },
    { name: "Writing", unit: "by task", chips: ["Task 1 · Process", "Task 2 · Opinion"] },
    { name: "Speaking", unit: "by part", chips: ["Part 2 · Long turn", "Part 3 · Discussion"] },
  ];

  return (
    <Stage label="The drills area: Listening, Reading, Writing and Speaking, each cut into its own practice types">
      <div className="absolute inset-x-7 top-6 rounded-t-xl border border-b-0 border-neutral-200 bg-white">
        <div className="flex items-center justify-between border-b border-neutral-200 px-4 py-2.5">
          <span className="text-[12px] font-bold text-neutral-900">Drills</span>
          <span className="text-[10px] font-semibold uppercase tracking-[0.14em] text-neutral-400">
            Choose a type
          </span>
        </div>

        {sections.map((section, row) => (
          <div
            key={section.name}
            className="flex items-center gap-3 border-b border-neutral-100 px-4 py-[10px]"
          >
            <span className="w-[92px] shrink-0">
              <span className="flex items-center gap-1.5">
                {/* Green because the row's claim is "this section has them" —
                    the one thing the old drawing could not say. */}
                <span
                  className="pf-pop h-[6px] w-[6px] shrink-0 rounded-full bg-[var(--green)]"
                  style={{ transitionDelay: `${row * 110}ms` }}
                  aria-hidden
                />
                <span className="text-[12px] font-semibold leading-none text-neutral-900">
                  {section.name}
                </span>
              </span>
              <span className="mt-1 block text-[10px] leading-none text-neutral-400">
                {section.unit}
              </span>
            </span>

            {/* `flex-nowrap` + the parent's clip: a chip that does not fit is
                cut by the card edge rather than wrapping to a second line,
                which is what keeps every row exactly one line tall and lets
                the fourth row land where the frame crops it. */}
            <span className="flex min-w-0 flex-nowrap gap-1.5 overflow-hidden">
              {section.chips.map((chip, i) => (
                <span
                  key={chip}
                  className="pf-pop whitespace-nowrap rounded-md border border-neutral-200 bg-[#fafbfa] px-2 py-[5px] text-[10px] font-medium text-neutral-600"
                  style={{ transitionDelay: `${180 + row * 110 + i * 60}ms` }}
                >
                  {chip}
                </span>
              ))}
            </span>
          </div>
        ))}

        {/* The level filter, and it is here to be cropped.
            The four rows have to sit clear of the frame — every section name
            and its unit is the point of the drawing — so they cannot be the
            thing running off the foot, and a panel that stops inside the frame
            says "that is all there is", which is the one reading this stage
            was rebuilt to prevent. Squeezing the rows until the panel
            overflowed cut the descenders off "by part" by 4px. So the fourth
            row keeps its air and the hub's own filter strip takes the crop:
            about half of it shows, which is what a screen continuing past a
            fold actually looks like. */}
        <div className="flex items-center gap-2 px-4 py-2">
          <span className="text-[10px] font-semibold text-neutral-400">Level</span>
          {["All", "Easy", "Medium"].map((level, i) => (
            <span
              key={level}
              className={`pf-pop rounded-md px-2 py-1 text-[10px] font-semibold ${
                i === 0
                  ? "bg-[#e5f2ea] text-[var(--green-deep)]"
                  : "border border-neutral-200 text-neutral-500"
              }`}
              style={{ transitionDelay: `${640 + i * 60}ms` }}
            >
              {level}
            </span>
          ))}
        </div>
      </div>
    </Stage>
  );
}

/* ══ 3 · Writing & Speaking ════════════════════════════════════════════════
   `/drills/writing`, `/drills/speaking`

   A band gauge in four segments, one per criterion, with the one holding the
   band down lit amber and the others green. The claim is not "we give you a
   band" — everyone gives you a band — it is that the report says *which*
   criterion costs the marks, and a gauge with one odd segment says that
   before the legend is read. */
function GradeStage() {
  const criteria = [
    { label: "Task", band: "7.0", ok: true },
    { label: "Cohesion", band: "7.0", ok: true },
    { label: "Vocabulary", band: "6.0", ok: false },
    { label: "Grammar", band: "7.0", ok: true },
  ];
  /* A semicircle from the left, over the top, to the right: four arcs of 34°
     with 12° gaps — wide enough to read as four things at 15px of stroke with
     round caps, which eat ~5° of every gap. y is down in SVG, so "over the
     top" is a clockwise sweep. */
  const cx = 150;
  const cy = 118;
  const r = 84;
  const seg = 34;
  const gap = 12;
  const arc = (i: number) => {
    const a0 = ((180 + i * (seg + gap)) * Math.PI) / 180;
    const a1 = ((180 + i * (seg + gap) + seg) * Math.PI) / 180;
    const x0 = cx + r * Math.cos(a0);
    const y0 = cy + r * Math.sin(a0);
    const x1 = cx + r * Math.cos(a1);
    const y1 = cy + r * Math.sin(a1);
    return `M${x0.toFixed(1)} ${y0.toFixed(1)} A${r} ${r} 0 0 1 ${x1.toFixed(1)} ${y1.toFixed(1)}`;
  };
  return (
    <Stage label="A writing report: band 7.0 overall, with Lexical Resource at 6.0 holding it down">
      <svg viewBox="0 0 300 140" className="absolute inset-x-6 top-4 w-[calc(100%-48px)]" aria-hidden>
        {criteria.map((c, i) => (
          <path
            key={c.label}
            d={arc(i)}
            stroke={c.ok ? "var(--green)" : "#e0a52e"}
            strokeWidth="15"
            strokeLinecap="round"
            fill="none"
            pathLength={1}
            className="pf-draw"
            style={{ transitionDelay: `${i * 140}ms` }}
          />
        ))}
        <text
          x={cx}
          y={cy - 14}
          textAnchor="middle"
          fontSize="38"
          fontWeight="700"
          fill="#141414"
          letterSpacing="-1.5"
        >
          7.0
        </text>
        <text x={cx} y={cy + 8} textAnchor="middle" fontSize="12" fontWeight="600" fill="#b8841a">
          Lexical Resource is 0.5 short
        </text>
      </svg>
      <div className="absolute inset-x-6 top-[168px] grid grid-cols-4 gap-1">
        {criteria.map((c) => (
          <div key={c.label} className="text-center">
            <div className="flex items-center justify-center gap-1.5 text-[11px] leading-tight text-neutral-500">
              <span
                className="h-2 w-2 shrink-0 rounded-full"
                style={{ background: c.ok ? "var(--green)" : "#e0a52e" }}
                aria-hidden
              />
              <span className="truncate">{c.label}</span>
            </div>
            <div className="mt-1 text-[14px] font-semibold tabular-nums text-neutral-900">{c.band}</div>
          </div>
        ))}
      </div>
      <div className="absolute inset-x-6 top-[218px] rounded-lg bg-[#fbf6ea] px-3 py-2 text-[11.5px] leading-snug text-neutral-700">
        <span className="line-through decoration-[#d9534f]/70">A lot of people thinks that</span>{" "}
        <span className="font-semibold text-neutral-900">Many commentators argue that</span> remote
        work is preferable.
      </div>
    </Stage>
  );
}

/* ══ 4 · Grammar & Vocabulary ══════════════════════════════════════════════
   `/grammar`, `/vocabulary`

   The road, as a stepper: the first three nodes walked and joined by a green
   line, the next ones waiting in grey. Titles are real nodes off the Beginner
   road in `src/app/grammar/nodes.ts`, in their road order, so the list is a
   window onto the product rather than five invented lesson names. */
function GrammarStage() {
  const steps = [
    { title: "Clause: subject + verb", done: true },
    { title: "Subject–verb agreement", done: true },
    { title: "Modal verbs", done: true },
    { title: "There is and there are", done: false },
    { title: "Possessives and apostrophes", done: false },
    { title: "Word order", done: false },
  ];
  return (
    <Stage label="The grammar road: three lessons finished, the next ones waiting">
      <div className="absolute inset-x-7 top-7 rounded-t-xl border border-b-0 border-neutral-200 bg-white px-6 pt-5">
        <ol className="relative">
          {steps.map((s, i) => (
            <li key={s.title} className="relative flex items-center gap-4 pb-[26px] last:pb-0">
              {i < steps.length - 1 && (
                <span
                  aria-hidden
                  className={`absolute left-[14px] top-[30px] h-[26px] w-[2px] ${
                    s.done && steps[i + 1].done ? "bg-[var(--green)]" : "bg-neutral-200"
                  }`}
                />
              )}
              <span
                className={`flex h-[30px] w-[30px] shrink-0 items-center justify-center rounded-full text-[13px] font-semibold tabular-nums ${
                  s.done ? "bg-[var(--green)] text-white" : "bg-neutral-100 text-neutral-500"
                }`}
              >
                {i + 1}
              </span>
              <span
                className={`truncate text-[15px] font-medium ${
                  s.done ? "text-[var(--green-deep)]" : "text-neutral-500"
                }`}
              >
                {s.title}
              </span>
            </li>
          ))}
        </ol>
      </div>
    </Stage>
  );
}

/* ══ 5 · Admission ═════════════════════════════════════════════════════════
   `/admission`

   A fan of application documents under the name of the track, with the
   language gate stamped on it as met. The seal says "6.5" and the pill says
   "IELTS" because that pairing — a figure and what it measures — is how the
   package pages print a gate, and a seal reading "approved" would be a claim
   the product does not make: it teaches the application, it does not grant
   it. */
function AdmissionStage() {
  const fan = [-16, -8, 0, 8, 16];
  return (
    <Stage label="A Germany application track: the documents fanned out, the IELTS 6.5 gate met">
      <div className="absolute inset-x-6 top-7 text-center">
        <p className="text-[15px] font-semibold leading-snug text-neutral-900">
          Germany track &middot; Statement of purpose
        </p>
        <p className="mt-1 text-[13px] text-neutral-500">Package Course &middot; Lesson 9 of 14</p>
      </div>
      <div className="absolute inset-x-0 top-[112px] flex justify-center">
        {fan.map((deg, i) => (
          <div
            key={deg}
            className="absolute top-0 h-[190px] w-[124px] rounded-lg border border-neutral-200 bg-white px-3 pt-4 shadow-[0_6px_18px_-12px_rgba(0,0,0,0.25)]"
            style={{
              transform: `translateX(${deg * 3.2}px) rotate(${deg}deg)`,
              transformOrigin: "50% 130%",
              zIndex: 5 - Math.abs(i - 2),
            }}
            aria-hidden
          >
            <span className="mx-auto block h-[5px] w-3/4 rounded-full bg-neutral-300" />
            <span className="mx-auto mt-2 block h-[4px] w-1/2 rounded-full bg-neutral-200" />
            <span className="mt-4 block h-[3px] w-full rounded-full bg-neutral-200" />
            <span className="mt-1.5 block h-[3px] w-11/12 rounded-full bg-neutral-200" />
            <span className="mt-1.5 block h-[3px] w-full rounded-full bg-neutral-200" />
            <span className="mt-1.5 block h-[3px] w-4/5 rounded-full bg-neutral-200" />
            <span className="mt-3 block h-[3px] w-full rounded-full bg-neutral-200" />
            <span className="mt-1.5 block h-[3px] w-10/12 rounded-full bg-neutral-200" />
          </div>
        ))}
        {/* The seal: a scalloped disc, the way a stamp on a form is drawn. */}
        <div
          className="pf-pop absolute left-1/2 top-[-18px] z-10 flex h-[62px] w-[62px] translate-x-[38px] items-center justify-center text-[17px] font-bold text-white"
          style={{
            transitionDelay: "300ms",
            background: "var(--green)",
            clipPath:
              "polygon(50% 0%, 61% 6%, 74% 3%, 81% 14%, 94% 18%, 96% 31%, 100% 42%, 98% 55%, 100% 68%, 92% 79%, 88% 92%, 75% 96%, 64% 100%, 50% 96%, 36% 100%, 25% 96%, 12% 92%, 8% 79%, 0% 68%, 2% 55%, 0% 42%, 4% 31%, 6% 18%, 19% 14%, 26% 3%, 39% 6%)",
          }}
          aria-hidden
        >
          6.5
        </div>
        <div
          className="pf-pop absolute left-1/2 top-[108px] z-10 -translate-x-[96px] rounded-full border border-[#568cc3]/40 bg-[#e7effa] px-3.5 py-1 text-[14px] font-semibold text-[#2f63a8]"
          style={{ transitionDelay: "420ms" }}
          aria-hidden
        >
          IELTS
        </div>
      </div>
    </Stage>
  );
}

/* ══ 6 · Careers ═══════════════════════════════════════════════════════════
   `/job`

   The map's own picture: jobs plotted as a field, and one route walked across
   it. The three named rungs are real IT jobs joined by real map edges —
   `landing-facts.test.ts` checks both against `fieldJobsBare("it")` and
   `fieldEdges("it")` — and nothing here prints pay, because no pay in the
   corpus is sourced. */
function CareerStage() {
  const rungs = [
    { id: "data-analitik", label: "Data analyst", note: "0–1 yrs · no degree", x: 58, y: 150 },
    { id: "data-engineer", label: "Data engineer", note: "2–4 yrs", x: 160, y: 96 },
    { id: "ml-muhandis", label: "ML engineer", note: "5+ yrs · degree", x: 262, y: 42 },
  ];
  const others = [
    [34, 72],
    [104, 46],
    [122, 168],
    [206, 150],
    [236, 116],
    [292, 108],
    [284, 176],
    [70, 110],
  ];
  return (
    <Stage label="The IT career map, with the route data analyst → data engineer → ML engineer drawn on it">
      <div className="absolute inset-x-7 top-6 flex items-center justify-between text-[11px]">
        <span className="font-semibold uppercase tracking-[0.14em] text-neutral-500">
          Career map &middot; IT
        </span>
        <span className="text-neutral-400">seniority &rarr;</span>
      </div>
      <svg
        viewBox="0 0 320 210"
        className="absolute inset-x-7 top-[46px] w-[calc(100%-56px)]"
        aria-hidden
      >
        <path d="M12 8 V190 H310" stroke="#e5e5e5" strokeWidth="1.5" fill="none" />
        {others.map(([x, y]) => (
          <circle key={`${x}-${y}`} cx={x} cy={y} r="6" fill="#e6e0f5" />
        ))}
        <path
          className="pf-draw"
          d={`M${rungs[0].x} ${rungs[0].y} L${rungs[1].x} ${rungs[1].y} L${rungs[2].x} ${rungs[2].y}`}
          stroke="#7a5cc4"
          strokeWidth="4"
          strokeLinecap="round"
          strokeLinejoin="round"
          fill="none"
          pathLength={1}
          style={{ transitionDelay: "120ms" }}
        />
        {rungs.map((r, i) => (
          <g
            key={r.id}
            className="pf-pop"
            style={{
              transitionDelay: `${300 + i * 160}ms`,
              transformBox: "fill-box",
              transformOrigin: "center",
            }}
          >
            <circle cx={r.x} cy={r.y} r="11" fill="#7a5cc4" stroke="#fff" strokeWidth="3" />
            <text
              x={r.x}
              y={r.y + 26}
              textAnchor="middle"
              fontSize="11.5"
              fontWeight="600"
              fill="#1f1f1f"
            >
              {r.label}
            </text>
            <text x={r.x} y={r.y + 39} textAnchor="middle" fontSize="9.5" fill="#737373">
              {r.note}
            </text>
          </g>
        ))}
      </svg>
    </Stage>
  );
}

/* ── The six cards ─────────────────────────────────────────────────────────
   Three across, two rows, every card the same shape. Width is not a lever
   here the way it is in Pillars: the stages are the variety — a stepper, a
   gauge, a fan, a plan, a screen, a plot — and six of *those* in one
   template is a set, not a stamp.

   `body` is ONE sentence naming what is inside the area. No figures: Pillars
   owns the counts, and a stage is an illustration rather than a statistic.
   `art` is the render's path — the card's identity and its React key — and
   `label` is what a screen reader is told the stage shows, whichever of the
   two stages is up. */
const FEATURES: {
  title: string;
  body: string;
  artSrc: string;
  /**
   * Where this card's object sits, how big it is and how it is tilted.
   *
   * Per card rather than one shared rule, for the reason Pillars gives: the
   * six renders are six different *shapes* — a monitor standing up, a plan
   * lying flat, a fanned stack, a road climbing away — and one width plus one
   * corner offset stamps all six into the same square. Six cards carrying the
   * same silhouette in the same slot read as one asset repeated, which is
   * what the objects were added to stop.
   *
   * Each is placed against its own drawing. Widths are the *box*, and every
   * render is composed with ~6% margin inside its canvas, so the visible
   * object is about 88% of the number here.
   */
  artClass: string;
  label: string;
  stage: React.ReactNode;
}[] = [
  {
    title: "Mock Exams",
    body: "Full Listening, Reading, Writing and Speaking papers on the same screen you will sit in front of on test day.",
    artSrc: "/landing/features/01-exams.webp",
    /* the monitor stands up, so it is sunk deepest — its stand is the part worth cropping */
    artClass: "-bottom-6 -right-10 w-[150px] -rotate-[4deg]",
    label: "The computer-delivered exam screen, mid-paper",
    stage: <ExamStage />,
  },
  {
    /* The body names all four sections because nothing else on the page does.
       Pillars sells drills as "2,700+ drills cut by question type" and its
       "4 skills" chip is about *marking* — so a reader met a drills card
       describing a listening plan, then a card titled "Writing & Speaking
       Marking", and reasonably concluded the productive skills are graded but
       never drilled. They are: `/drills/writing` is Task 1 and Task 2 by type,
       `/drills/speaking` is the test's own three parts.

       Each section is named with the unit it is actually cut by rather than
       the four being listed flat — "Writing by task" is true where "Writing by
       question type" is not, and the differing units are themselves the
       evidence that these are four real hubs and not one hub with four
       filters. It does not open on the skill names because card 1 does, and
       two adjacent cards reciting the same four words read as padding.

       Keep `title`, `body` and `artSrc` adjacent: `landing-facts.test.ts`
       finds a card by matching the three in sequence, so a comment between
       them drops the card from the inventory and every count in that block
       silently goes one short. */
    title: "Question Drills",
    body: "Every section of the test: Listening and Reading by question type, Writing by task, Speaking by part — with the plan or diagram drawn right there.",
    artSrc: "/landing/features/02-drills.webp",
    /* a plan lying flat is all horizontal, so it goes widest and barely tilts */
    artClass: "-bottom-4 -right-9 w-[158px] rotate-[3deg]",
    label: "The drills area: Listening, Reading, Writing and Speaking, each cut into its own types",
    stage: <DrillsStage />,
  },
  {
    title: "Writing & Speaking Marking",
    body: "AI marks your essay and your recording, and rewrites the phrase that is costing you the band.",
    artSrc: "/landing/features/03-marking.webp",
    /* the gauge is the tallest point; pushed right so the mic breaks the edge, not the dial */
    artClass: "-bottom-7 -right-14 w-[158px] -rotate-[2deg]",
    label: "A marked essay with its band report",
    stage: <GradeStage />,
  },
  {
    title: "Grammar & Vocabulary",
    body: "A grammar road cut to your level, plus word decks and review games that keep it fresh.",
    artSrc: "/landing/features/04-library.webp",
    /* the road already climbs left-to-right, so the tilt runs with it and it sits highest */
    artClass: "-bottom-3 -right-8 w-[164px] rotate-[4deg]",
    label: "The grammar road: lessons finished and the next ones waiting",
    stage: <GrammarStage />,
  },
  {
    title: "Admission Center",
    body: "Package Courses by country, 1-on-1 Strategy sessions on your file, and a Universities list with every fee cited.",
    artSrc: "/landing/features/05-admission.webp",
    /* a fanned stack is a thing lying on a desk that the frame crops — deepest and most tilted */
    artClass: "-bottom-8 -right-12 w-[168px] -rotate-[5deg]",
    label: "An application file: documents, the language gate met",
    stage: <AdmissionStage />,
  },
  {
    title: "Career Map",
    body: "Every job in a field, researched: what a day is like, what it needs, and whether AI is coming for it.",
    artSrc: "/landing/features/06-careers.webp",
    /* pushed furthest right so the laptop is what leaves the frame, not the plotted route */
    artClass: "-bottom-5 -right-11 w-[160px] rotate-[2deg]",
    label: "The career map, with one route drawn across it",
    stage: <CareerStage />,
  },
];

/**
 * Adds `pillars-live` to the section the first time it scrolls into view,
 * which is what starts the `.pf-*` animations in globals.css.
 *
 * The class name is Pillars' rather than one of its own on purpose: the CSS is
 * written as `.pillars-live .pf-draw`, so a second name would mean a second
 * copy of every rule. The observer is duplicated here rather than lifted into
 * a shared hook because it is nine lines and the two sections must arm
 * independently — one shared ref would start this section's stages while it
 * is still four screens below the fold.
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

export function FeatureGrid() {
  const liveRef = useLiveOnView<HTMLElement>();

  return (
    <section id="features" ref={liveRef} className="scroll-mt-16 bg-white py-16 sm:py-24">
      <div className="container-wide">
        {/* Pillars opens on a title too, and the pair is what makes the
            altitude shift legible: up there the line names the two ends of a
            journey, here it names the size of what carries it. Without a
            second line saying something *different*, a reader arriving at a
            second grid of cards reads it as the first one continuing.

            The line under it is gone, and the heading is centred over the
            grid rather than set against its left edge. A standfirst is what a
            heading needs when it is doing work the section cannot do for
            itself; six cards that each name and draw their own area are
            already that explanation, so the sentence was saying a third time
            what the grid says once. Centred, the heading reads as a title
            over the whole grid — left-aligned with nothing beneath it, it
            reads as the first card's label. */}
        <h2 className="mx-auto max-w-2xl text-center text-[clamp(1.7rem,3.1vw,2.35rem)] font-medium leading-[1.12] tracking-[-0.02em] text-neutral-950">
          Everything under one login
        </h2>

        {/* The vertical gap is larger than the horizontal one, and by exactly
            the slab: the base under each card is painted outside its box, so a
            symmetric gap leaves 8px less air under a card than beside it.
            Pillars runs gap-y-10 against gap-x-6 for the same reason. */}
        <div className="mt-10 grid grid-cols-1 gap-x-5 gap-y-8 md:grid-cols-2 lg:grid-cols-3 lg:gap-x-6 lg:gap-y-10">
          {FEATURES.map((f) => (
            <FeatureCard key={f.artSrc} feature={f} />
          ))}
        </div>
      </div>
    </section>
  );
}

/**
 * One card: stage, rule, body.
 *
 * ── The base under the sheet ──────────────────────────────────────────────
 * The same 8px slab Pillars puts under its tinted cards, copied whole rather
 * than approximated: it is what gives a rectangle a thickness, and thickness
 * is what lets the object in the corner read as resting *on* a card instead
 * of being printed on paper — which is the entire argument for putting it
 * there. Two sections building the same edge two different ways is what makes
 * a page look assembled rather than designed.
 *
 * Two properties carry over unchanged, both load-bearing. It is a
 * `box-shadow`, never a `border-bottom`: a border sits inside the element, so
 * `overflow-hidden` — which this card needs, to crop the stage at its rule and
 * the object at the edge — would clip both at the border's inner edge and
 * every one of them would stop short of the card's visual bottom. And on hover
 * the card lifts 2px while the slab grows 2px, so the base stays put and only
 * the face moves; a fixed slab rises with the card and opens a gap underneath,
 * which reads as the whole thing peeling off the page.
 *
 * The one thing that could not be copied is the colour. Pillars darkens each
 * tint along its own hue, and this card is white, which has none — so the slab
 * is the page's own ink (rgba(12,23,17), the tone of the ambient shadow under
 * it) laid over white at about a fifth, not a tenth. That step is the part
 * that goes wrong quietly: a polite darkening is present in the computed style
 * and invisible on the page, which is exactly what Pillars' first pass did.
 * #d3d6d1 is large enough to read as an edge in shade and small enough to stay
 * the hairline's relative rather than a second border.
 *
 * Nothing on the card is a link. The rendered stage is decorative (empty
 * alt) and the frame carries the label instead, so a reader with a screen
 * reader gets one sentence per stage whichever version of it is showing.
 */
function FeatureCard({ feature: f }: { feature: (typeof FEATURES)[number] }) {
  return (
    <article className="relative isolate flex flex-col overflow-hidden rounded-[26px] border border-neutral-200 bg-white shadow-[0_8px_0_#d3d6d1,0_20px_30px_-16px_rgba(12,23,17,0.22)] transition-[transform,box-shadow] duration-300 hover:-translate-y-0.5 hover:shadow-[0_10px_0_#d3d6d1,0_24px_34px_-16px_rgba(12,23,17,0.26)]">
      {/* The drawing keeps the whole stage — untouched, full width, clipped by
          its own rule exactly as it was drawn to be. */}
      {f.stage}
      <div className="px-7 pb-7 pt-6">
        <h3 className="text-[21px] font-semibold leading-[1.2] tracking-[-0.015em] text-neutral-950">
          {f.title}
        </h3>
        {/* Held to a measure so the sentence never runs under the object in
            the corner — the art is placed against a width, not against
            whatever the grid happens to give. Pillars holds its body to 46ch
            for the same reason; this card is half the width, so 27. */}
        <p className="mt-2 max-w-[27ch] text-[15px] leading-[1.55] text-neutral-700">{f.body}</p>
      </div>
      {/* The object sits on the **body**, not on the stage.

          Stacking it inside the frame was the obvious reading of "both", and
          it was wrong: these six renders were commissioned from the same
          briefs as the six drawings, so a map landed on a map, a 7.0 gauge
          under a 7.0 gauge, a 6.5 seal beside a 6.5 seal. The same picture
          twice reads as a bug, not as depth.

          Down here they are two different registers doing two different jobs
          — the drawing proves the product above the rule, the object gives
          the card its silhouette beside the copy. The article's
          `overflow-hidden` crops whatever hangs off the edge, so the PNG needs
          no matte. */}
      <StageObject src={f.artSrc} className={f.artClass} />
    </article>
  );
}
