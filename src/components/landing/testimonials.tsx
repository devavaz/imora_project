"use client";

import React from "react";
import Image from "next/image";
import { CaretRight } from "@phosphor-icons/react";

/**
 * What students say — ten voices on two rows that scroll past each other.
 *
 * ── Why it moves ──────────────────────────────────────────────────────────
 * This was a carousel first (one quote, dots and arrows), then a static wall
 * of four. The wall was right about the thing that mattered — proof is
 * cumulative, and four voices behind a control nobody presses is one voice of
 * proof and three that were hidden — but it capped the section at whatever
 * fits in a grid without the page turning into a page of quotes. Ten do not
 * fit. Twenty will not either, and twenty is what this section should hold
 * once the samples are replaced.
 *
 * A marquee is the one shape that scales past that, because it spends a fixed
 * band of the page no matter how many voices are in it. It is also already
 * the page's own idiom: `UniversityRow` in the hero runs on the same
 * `.marquee-strip` — one strip, the list rendered twice, translated -50% for a
 * seamless wrap — so this reuses that mechanism rather than inventing a second
 * scroller with its own bugs.
 *
 * Two rows, opposite directions, at different speeds (72s and 88s). One row
 * reads as a ticker; two crossing read as a wall in motion, and the mismatched
 * durations stop them locking into a pattern the eye starts predicting.
 *
 * ── Which is not autoplay, and the difference is the whole argument ───────
 * The carousel this section started as was rejected partly for advancing
 * under a reader mid-sentence. A marquee is a different thing: nothing is
 * replaced, nothing is hidden behind a control, and no state changes under
 * you — the cards only drift, so the only cost of ignoring it is that a quote
 * eventually leaves the way it came.
 *
 * What makes that a fair trade is the pause. Hovering anywhere in the wall
 * stops both rows dead (`.tm-wall:hover` in globals.css), so a reader who
 * wants to finish a quote stops it by doing the one thing they were going to
 * do anyway — put the cursor on it. Without that this would be text that runs
 * away from the person reading it, which is exactly the failure the old "no
 * autoplay" note was protecting against. Reduced motion gets no animation at
 * all and the rows become ordinary horizontal scrollers — see `.tm-marquee`.
 *
 * ── No card under them ────────────────────────────────────────────────────
 * No border, no hairline, no 8px slab, no hover lift: a flat tint and a
 * radius, and nothing else. A departure from FeatureGrid and the closing card,
 * which both wear the full sheet, and deliberate rather than an oversight.
 * Those blocks are *product* — a screenshot and a figure need an edge to be a
 * thing on a page. A quote is somebody talking, and the slab that gives a
 * feature card its physical thickness gives a sentence a toy box to sit in.
 * Ten of those drifting past is a conveyor of toys.
 *
 * The two tints alternate along each row — `--paper-2` (cool) and
 * `--green-tint` (warm) — and the second row starts on the opposite one, so
 * the rows never show a matching pair above each other. They are the page's
 * own two pale grounds; a third hue invented for variety here would be the one
 * colour on the landing belonging to nothing else on it.
 *
 * Cards are a fixed width and stretch to a common height, which a static wall
 * did not: a ragged bottom edge reads as honest when the cards are still and
 * as broken when they are moving past a fixed edge. The attribution is pushed
 * to the foot with `mt-auto`, so the extra height in a short quote lands as
 * air in the middle rather than as a gap under the name.
 *
 * ── The highlighter ───────────────────────────────────────────────────────
 * The first clause of each quote carries a green sweep that draws itself when
 * the section scrolls into view (`.tm-mark`, painted by `background-size` so
 * it costs one composited property and no layout). They are staggered by
 * `--tm-i`, which is the card's place *in its row*, so both rows draw left to
 * right together and the section arms as one gesture rather than ten.
 *
 * That is not decoration borrowed from a reference. This product marks your
 * writing and highlights the phrases costing you marks; the section that
 * proves it works highlights the result with the same gesture. Which is also
 * why the clause it lands on is always the *outcome* — a band that moved, a
 * place that was won — never a compliment about us. A highlighter over "I love
 * this app" would be the page marking its own homework.
 *
 * ── The value row ─────────────────────────────────────────────────────────
 * Under the quote, the claim again as data: `5.5 → 7.0`, set in `.fig` like
 * every other figure on the page. A quote saying "my band went up a lot" and a
 * quote saying "5.5 → 7.0" are the same sentence with very different burdens
 * of proof, and printing the numbers is what makes the second one available.
 * It is optional per voice, and most do not carry one: four of the ten print
 * figures and six print none, because a voice about a commute or a faculty
 * choice has no band to show and inventing one for symmetry is exactly the
 * failure this file's PLACEHOLDER flag exists to prevent.
 */

/**
 * Whether to print the visible "sample text" tag above the rows.
 *
 * TURNED OFF WHILE THE QUOTES BELOW ARE STILL SAMPLES. That was asked for
 * deliberately, and it is the one state this file was written to warn about,
 * so the warning moves here instead of disappearing with the tag: **every
 * quote in `VOICES` is written by us, not by a student.** Nothing on the page
 * says so any more. They must be replaced before launch.
 *
 * What holds the line in the meantime is the signing: each voice is a role and
 * a city ("Student, Tashkent") rather than a person, and `meta` still reads
 * "Sample voice · replace before launch". Do not put a name or a photo on one
 * of these — the moment a sample quote is signed by somebody, it stops being a
 * placeholder and becomes a fabricated endorsement.
 *
 * The count has gone 4 → 10, and that raises the stakes on this rather than
 * diluting them: there are now ten invented quotes on the page instead of
 * four, and ten copies of the line that says so. Every one of them describes a
 * surface the product actually has — the timed papers, the recorded long turn,
 * the spaced reviews, the podcast transcripts, the fee-and-deadline table, the
 * career maps — so replacing a sample means finding the student who did that
 * thing, not inventing a claim to match a sentence.
 *
 * What a real entry needs before it goes in:
 *   · the student's own words, and their permission to publish them;
 *   · a band movement you could show a test report for, or no `stat` at all;
 *   · a name they agreed to (first name is fine) and where they are.
 */
const PLACEHOLDER = false;

interface Voice {
  id: string;
  /** The clause the highlighter lands on. Always the outcome. */
  lead: string;
  /** The rest of the quote, unmarked. */
  rest: string;
  name: string;
  /** Where they are, or where they got in. One short line. */
  meta: string;
  /**
   * The claim as data. Omit it rather than inventing one — a voice with no
   * numbers simply prints no value row, and the card closes up.
   */
  stat?: { from: string; to: string; label: string };
  /**
   * `/landing/voices/<file>.webp`, 128×128. Omitted falls back to a monogram
   * rather than to a broken image or a grey silhouette: an initial on the
   * brand tint is a deliberate-looking placeholder, a missing avatar is a bug.
   */
  photo?: string;
}

/** The sample signature every voice here shares. One string, so replacing a
 *  sample with a real quote means deleting this from that entry. */
const SAMPLE = "Sample voice · replace before launch";

/**
 * Ten voices, split into two rows by `ROWS` below.
 *
 * Order is not arbitrary: each row is built to carry a spread of the product
 * rather than five variations on a band score, because a row that is five
 * quotes about writing marks reads as one testimonial repeated. Row one runs
 * plan → destinations → careers → streak → timed papers; row two runs speaking
 * → Task 1 → vocabulary → an offer → listening.
 */
const VOICES: Voice[] = [
  {
    id: "band",
    lead: "I went from 5.5 to 7.0 in eleven weeks.",
    rest:
      "The plan told me what to do each morning, so I stopped losing the first hour deciding. And the marking showed me the exact sentences holding my writing down.",
    name: "Student, Tashkent",
    meta: SAMPLE,
    stat: { from: "5.5", to: "7.0", label: "11 weeks" },
  },
  {
    id: "country",
    lead: "I found out my band already opened four countries.",
    rest:
      "I had been told I needed 7.0 everywhere. Seeing the fees and deadlines against the score I already had changed which year I applied in.",
    name: "Student, Namangan",
    meta: SAMPLE,
  },
  {
    id: "career",
    lead: "My daughter picked the job before the degree.",
    rest:
      "We had been choosing a faculty by its name for a year. The maps were the first thing that told us what the work actually is, and what English it asks for.",
    name: "Parent, Samarqand",
    meta: SAMPLE,
  },
  {
    id: "streak",
    lead: "Ninety-one days without missing one.",
    rest:
      "I am not a disciplined person. The streak is the only reason I opened it on the days I did not want to — and those were the days that moved the score.",
    name: "Student, Andijon",
    meta: SAMPLE,
    stat: { from: "6.0", to: "7.5", label: "91-day streak" },
  },
  {
    id: "mocks",
    lead: "I finished a reading paper with four minutes to spare.",
    rest:
      "Before this I had never once reached question forty. Doing whole papers under the clock, week after week, was the only thing that fixed it.",
    name: "Student, Farg'ona",
    meta: SAMPLE,
    stat: { from: "6.0", to: "7.0", label: "Reading" },
  },
  {
    id: "speaking",
    lead: "I stopped freezing in Part 2.",
    rest:
      "Recording the long turn and reading back what I actually said was uncomfortable the first few times. After thirty of them the minute stopped feeling long.",
    name: "Student, Buxoro",
    meta: SAMPLE,
  },
  {
    id: "writing",
    lead: "Task 1 went from my worst paper to my best.",
    rest:
      "I could not describe a chart without listing every number on it. The marking kept naming the same habit until I finally heard it.",
    name: "Student, Nukus",
    meta: SAMPLE,
    stat: { from: "5.5", to: "6.5", label: "Writing" },
  },
  {
    id: "words",
    lead: "Twenty words a day, and this time they stayed.",
    rest:
      "I had three vocabulary notebooks I never opened again. The reviews come back on their own, on the day I am about to forget one.",
    name: "Student, Jizzax",
    meta: SAMPLE,
  },
  {
    id: "offer",
    lead: "The offer came from a university I had not heard of in January.",
    rest:
      "It matched my band, my budget and a deadline I could still make. I had been aiming at one name for two years without checking any of that.",
    name: "Student, Urganch",
    meta: SAMPLE,
  },
  {
    id: "commute",
    lead: "I got my listening back from the bus.",
    rest:
      "Forty minutes each way with an episode and the transcript open. It is the only study in my week I never had to find time for.",
    name: "Student, Qarshi",
    meta: SAMPLE,
  },
];

/** Five and five. Row two runs in reverse; see the header. */
const ROWS = [VOICES.slice(0, 5), VOICES.slice(5)];

/**
 * A face, or the next best thing.
 *
 * The monogram takes the **last** comma-separated part of the name, which is
 * the city while these are roles rather than people: eight of the ten voices
 * sign "Student, …", so a first-initial monogram would draw eight identical S
 * discs through a row where several are visible at once. That was invisible
 * while one quote showed at a time and it is the kind of thing that only
 * breaks when the layout around it changes. A real name with no comma is
 * unaffected: "Aziza" still gives A.
 *
 * It stays on the brand tint rather than taking a hue per voice; a per-avatar
 * colour would be the one place on this page inventing a palette. A missing
 * photo must never fall through to a broken image or a grey silhouette: an
 * initial reads as a decision, those read as a bug.
 */
function Avatar({ voice }: { voice: Voice }) {
  if (voice.photo) {
    return (
      <Image
        src={`/landing/voices/${voice.photo}`}
        alt=""
        width={40}
        height={40}
        className="h-10 w-10 shrink-0 rounded-full object-cover"
      />
    );
  }
  const initial = (voice.name.split(",").pop() ?? voice.name).trim().charAt(0).toUpperCase();
  return (
    <span
      aria-hidden
      className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-white/70 text-[15px] font-bold text-[var(--green-deep)]"
    >
      {initial}
    </span>
  );
}

/**
 * One voice.
 *
 * `warm` is passed in rather than derived from an index here, because the
 * alternation has to run across both rows to keep a matching pair from landing
 * above each other — a card cannot see the row it is in.
 *
 * `seq` is its place in its row and the only thing the sweep's delay is
 * computed from; see `.tm-live .tm-mark` in globals.css. It is the row
 * position and not the position in `VOICES`, so the two rows draw together.
 *
 * `w-[320px]` and `shrink-0` are what make the strip measurable: the marquee
 * translates by -50% of its own width, which only wraps seamlessly if the two
 * copies are identical, and a card that sizes to its content is one that
 * changes width when the quote above it changes.
 *
 * The space between cards is `mr-5` on the card and NOT `gap` on the strip,
 * which looks like a style preference and is arithmetic. With `gap`, a strip
 * holding two copies measures `2C + G` — the gap falls *between* the copies,
 * once — so -50% of it is `C + G/2`, while landing copy two exactly where copy
 * one started needs `C + G`. The row jumped half a gap every cycle: 10px here,
 * measured, every 72 seconds. Given to the card as a margin, every card
 * occupies `card + gap`, the strip is `2 × (5 cards + 5 gaps)`, and half of it
 * is exactly one copy. The trailing margin on the last card is not a stray —
 * it is the gap the wrap lands into.
 */
function VoiceCard({ voice, seq, warm }: { voice: Voice; seq: number; warm: boolean }) {
  return (
    <figure
      style={
        {
          backgroundColor: warm ? "var(--green-tint)" : "var(--paper-2)",
          "--tm-i": seq,
        } as React.CSSProperties
      }
      className="mr-5 flex w-[320px] shrink-0 flex-col whitespace-normal rounded-[22px] px-6 py-6 sm:w-[372px] sm:px-7 sm:py-7"
    >
      {/* Ranged left. Centring is for a pull quote being read as an object;
          these are being read as copy, and a centred paragraph makes the
          reader find the start of every line. */}
      <blockquote className="text-[15.5px] leading-[1.6] text-neutral-700 sm:text-[16px]">
        <span className="tm-mark font-medium text-neutral-950">{voice.lead}</span>{" "}
        {voice.rest}
      </blockquote>

      {voice.stat && (
        <p className="mt-auto flex items-center gap-2.5 pt-5">
          <span className="fig nums text-[16px] text-neutral-600">{voice.stat.from}</span>
          <span aria-hidden className="text-[var(--green-deep)]">
            <CaretRight className="h-4 w-4" />
          </span>
          <span className="fig nums text-[16px] text-[var(--green-deep)]">{voice.stat.to}</span>
          <span className="src ml-1 !text-neutral-600">{voice.stat.label}</span>
        </p>
      )}

      {/* The caption of this figure, so it is a real `figcaption` — which has
          to be a direct child of the `figure`, and is why the value row above
          is not wrapped with it in a footer div. `mt-auto` when there is no
          value row to take the slack instead. */}
      <figcaption
        className={`flex items-center gap-3 ${voice.stat ? "mt-4" : "mt-auto pt-5"}`}
      >
        <Avatar voice={voice} />
        <div className="min-w-0">
          <p className="truncate text-[14px] font-semibold leading-tight text-neutral-950">
            {voice.name}
          </p>
          <p className="mt-1 truncate text-[12px] leading-tight text-neutral-600">{voice.meta}</p>
        </div>
      </figcaption>
    </figure>
  );
}

export function Testimonials() {
  const sectionRef = React.useRef<HTMLElement>(null);

  /*
    The sweeps are armed on view, once, exactly like `pillars-live`. Held off
    until then because a highlighter that has already finished drawing by the
    time you scroll to it is just a green background — the drawing IS the
    gesture, and it only reads if it happens while being watched.

    One observer for the whole section rather than one per card: the sweeps
    are a single gesture crossing both rows, and the stagger in CSS is what
    gives them their order. Cards armed individually would draw in whatever
    order the marquee happened to carry them past the viewport.
  */
  React.useEffect(() => {
    const el = sectionRef.current;
    if (!el) return;
    const io = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          el.classList.add("tm-live");
          io.unobserve(el);
        }
      },
      { threshold: 0.25 }
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);

  return (
    <section
      ref={sectionRef}
      aria-label="What students say"
      /* Bottom padding, which this section never had: without it whatever
         ends the block sits flush against the next section's first line and
         reads as belonging to it. */
      className="relative isolate bg-white pt-24 pb-16 sm:pt-32 sm:pb-20"
    >
      <div className="container-wide">
        {/* A heading, which this section also never had. One quote on a sheet
            announced itself; rows of tinted cards drifting past need telling
            what they are, or the first one reads as the start of the next
            section. Cut to the same spec as FeatureGrid's and the FAQ's, with
            no standfirst under it — ten quotes explain themselves, and a
            sentence explaining them would be the page describing its own
            evidence. */}
        <h2 className="mx-auto max-w-2xl text-center text-[clamp(1.7rem,3.1vw,2.35rem)] font-medium leading-[1.12] tracking-[-0.02em] text-neutral-950">
          What students say
        </h2>

        {PLACEHOLDER && (
          /*
            Deliberately ugly, deliberately in the layout rather than a dev
            console: a warning nobody sees on the page is a warning that
            ships. Off at the moment — see the flag, which now carries the
            warning this tag used to. Once, above the rows, rather than once
            per card: ten copies of it would be shouting, and the per-card
            `meta` line already signs each quote as a sample.
          */
          <p className="mx-auto mt-7 flex w-fit items-center gap-2 rounded-full border border-amber-300 bg-amber-50 px-3.5 py-1.5 text-[11px] font-bold uppercase tracking-[0.14em] text-amber-800">
            Sample text — not real students yet
          </p>
        )}
      </div>

      {/*
        The rows sit OUTSIDE `container-wide`, at the full width of the page.
        A marquee inside a 78rem track stops dead at the track's edge, which
        tells the reader the row has ended when it has not; run to the viewport
        and the mask fades cards out as they leave, which is the whole illusion.

        The spacing between cards lives on the cards (`mr-5`), not as a `gap`
        on the strip. That is what makes -50% land exactly on the second copy;
        see the note over `VoiceCard` for the arithmetic and the 10px jump it
        fixes.
      */}
      {/* `tm-wall` exists for one rule: hovering anywhere in it pauses BOTH
          rows. `.marquee-strip:hover` alone pauses only the row under the
          cursor, and a reader who has stopped one row to finish a quote is
          then reading it beside a second row still sliding in the corner of
          their eye — which is the thing they were trying to stop. */}
      <div className="tm-wall">
        {ROWS.map((row, r) => (
          <div
            key={r}
            className={`tm-marquee marquee-mask relative overflow-hidden ${
              r === 0 ? "mt-10 sm:mt-12" : "mt-5"
            }`}
          >
            <div
              className="marquee-strip items-stretch"
              style={{
                animationDuration: r === 0 ? "72s" : "88s",
                animationDirection: r === 0 ? undefined : "reverse",
              }}
            >
              {[0, 1].map((copy) => (
                <div key={copy} className="flex items-stretch" aria-hidden={copy === 1}>
                  {row.map((voice, n) => (
                    <VoiceCard
                      key={`${copy}-${voice.id}`}
                      voice={voice}
                      seq={n}
                      warm={(r * ROWS[0].length + n) % 2 === 1}
                    />
                  ))}
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
