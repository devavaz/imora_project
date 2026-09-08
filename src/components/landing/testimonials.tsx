"use client";

import React from "react";
import Image from "next/image";
import { ChevronRight } from "lucide-react";

/**
 * What a student says, set as the page's largest sentence.
 *
 * ── Why it looks like this ─────────────────────────────────────────────────
 * Every other block on this landing argues by showing product: Pillars draws
 * the journey, the CTA stacks figures. A testimonial cannot do that — its
 * whole value is that the sentence came from a person and not from us — so it
 * gets the opposite treatment: no card, no border, no tray. One quote at
 * display size on white, and nothing else in the viewport to look at.
 *
 * ── The highlighter ────────────────────────────────────────────────────────
 * The first clause carries a green sweep that draws itself when the section
 * scrolls into view (`.tm-mark`, painted by `background-size` so it costs one
 * composited property and no layout).
 *
 * That is not decoration borrowed from a reference. This product marks your
 * writing and highlights the phrases costing you marks; the section that
 * proves it works highlights the result with the same gesture. Which is also
 * why the clause it lands on is always the *outcome* — a band that moved, a
 * place that was won — never a compliment about us. A highlighter over "I love
 * this app" would be the page marking its own homework.
 *
 * ── The value row ──────────────────────────────────────────────────────────
 * Under the name, the claim again as data: `5.5 → 7.0`, set in `.fig` like
 * every other figure on the page. A quote saying "my band went up a lot" and a
 * quote saying "5.5 → 7.0" are the same sentence with very different burdens
 * of proof, and printing the numbers is what makes the second one available.
 * It is optional per voice — a parent talking about the career maps has no
 * band to print, and inventing one for symmetry is exactly the failure this
 * file's PLACEHOLDER flag exists to prevent.
 *
 * ── No autoplay ────────────────────────────────────────────────────────────
 * Same rule the Showcase argues for: a block that advances under someone
 * mid-sentence is hostile, and this one holds the longest sentence on the
 * page. Dots and arrows only. The dot strip is Showcase's in shape — active
 * stretches to a pill — because a reader should not have to learn two
 * carousels on one page, but green rather than black; see the strip itself.
 */

/**
 * Whether to print the visible "sample text" tag above the quote.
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
   * numbers simply prints no value row, and the layout closes up.
   */
  stat?: { from: string; to: string; label: string };
  /**
   * `/landing/voices/<file>.webp`, 128×128. Omitted falls back to a monogram
   * rather than to a broken image or a grey silhouette: an initial on the
   * brand tint is a deliberate-looking placeholder, a missing avatar is a bug.
   */
  photo?: string;
}

const VOICES: Voice[] = [
  {
    id: "band",
    lead: "I went from 5.5 to 7.0 in eleven weeks.",
    rest:
      "The plan told me what to do each morning, so I stopped losing the first hour deciding. And the marking showed me the exact sentences holding my writing down.",
    name: "Student, Tashkent",
    meta: "Sample voice · replace before launch",
    stat: { from: "5.5", to: "7.0", label: "11 weeks" },
  },
  {
    id: "country",
    lead: "I found out my band already opened four countries.",
    rest:
      "I had been told I needed 7.0 everywhere. Seeing the fees and deadlines against the score I already had changed which year I applied in.",
    name: "Student, Namangan",
    meta: "Sample voice · replace before launch",
  },
  {
    id: "career",
    lead: "My daughter picked the job before the degree.",
    rest:
      "We had been choosing a faculty by its name for a year. The maps were the first thing that told us what the work actually is, and what English it asks for.",
    name: "Parent, Samarqand",
    meta: "Sample voice · replace before launch",
  },
  {
    id: "streak",
    lead: "Ninety-one days without missing one.",
    rest:
      "I am not a disciplined person. The streak is the only reason I opened it on the days I did not want to — and those were the days that moved the score.",
    name: "Student, Andijon",
    meta: "Sample voice · replace before launch",
    stat: { from: "6.0", to: "7.5", label: "91-day streak" },
  },
];

/**
 * A face, or the next best thing.
 *
 * One voice is on screen at a time, so the monogram does not need to
 * distinguish itself from its neighbours and stays on the brand tint — a
 * per-avatar hue would be the one place on this page inventing a colour.
 * A missing photo must never fall through to a broken image or a grey
 * silhouette: an initial reads as a decision, those read as a bug.
 */
function Avatar({ voice }: { voice: Voice }) {
  if (voice.photo) {
    return (
      <Image
        src={`/landing/voices/${voice.photo}`}
        alt=""
        width={48}
        height={48}
        className="h-12 w-12 shrink-0 rounded-full object-cover"
      />
    );
  }
  const initial = voice.name.trim().charAt(0).toUpperCase();
  return (
    <span
      aria-hidden
      className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-[var(--green-tint)] text-[17px] font-bold text-[var(--green-deep)]"
    >
      {initial}
    </span>
  );
}

function Arrow({ next, onClick }: { next?: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={next ? "Next" : "Previous"}
      /*
        Not Showcase's black disc. Black is the loudest object this palette
        has, and there it is spending that loudness on the thing the section is
        *about* — the active tab. Here the loudest object would be a control
        sitting beside somebody's sentence, out-shouting it. So the arrows join
        the green family the rest of this block already runs on (monogram, value
        pill): tinted disc, deep-green glyph, a hairline so it still reads as a
        button on white. Quiet at rest, and it darkens under the pointer.

        Further out than Showcase's -7, too: there the disc straddles the edge
        of a tinted panel and reads as attached to it; here it would straddle
        the quote itself. The column is `max-w-4xl` inside `container-wide`, so
        the room exists.
      */
      className={`absolute top-1/2 z-30 hidden h-12 w-12 -translate-y-1/2 items-center justify-center rounded-full border border-[rgba(var(--green-deep-rgb),0.16)] bg-[var(--green-tint)] text-[var(--green-deep)] transition hover:border-[rgba(var(--green-deep-rgb),0.3)] hover:bg-[rgba(var(--green-rgb),0.22)] active:scale-95 xl:flex ${
        next ? "-right-20" : "-left-20"
      }`}
    >
      <ChevronRight className={`h-[18px] w-[18px] ${next ? "" : "rotate-180"}`} />
    </button>
  );
}

export function Testimonials() {
  const [i, setI] = React.useState(0);
  const sectionRef = React.useRef<HTMLElement>(null);
  const voice = VOICES[i];

  const go = React.useCallback(
    (n: number) => setI((n + VOICES.length) % VOICES.length),
    []
  );

  /*
    The sweep is armed on view, once, exactly like `pillars-live`. Held off
    until then because a highlighter that has already finished drawing by the
    time you scroll to it is just a green background — the drawing IS the
    gesture, and it only reads if it happens while being watched.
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
         ends the quote block sits flush against the next section's first
         line and reads as belonging to it. That is exactly how the dot strip
         came to look like a control for "What Pro adds" below. */
      className="relative isolate overflow-hidden bg-white pt-24 pb-16 sm:pt-32 sm:pb-20"
    >
      {/*
        A single soft green pool behind the quote instead of a card. It gives
        the sentence a centre of gravity — display type on flat white drifts —
        without drawing an edge the quote would then have to sit inside. Masked
        on every side for the same reason `.row-dots` was: a gradient that ends
        on its element's bounding box reads as a rendering artefact.
      */}
      <span aria-hidden className="tm-glow pointer-events-none absolute inset-x-0 top-8 -z-10 h-[520px]" />

      <div className="container-wide">
        <div className="mx-auto max-w-4xl">
          {/*
            Keyed on the voice so React replaces the subtree: the sweep is a
            `both`-filled animation, and a reused node would hand the incoming
            quote a highlighter that had already run.
          */}
          <figure key={voice.id} className="tm-slide text-center">
            {PLACEHOLDER && (
              /*
                Deliberately ugly, deliberately in the layout rather than a dev
                console: a warning nobody sees on the page is a warning that
                ships. Off at the moment — see the flag, which now carries the
                warning this tag used to. It leaves for good with the samples.
              */
              <p className="mb-7 inline-flex items-center gap-2 rounded-full border border-amber-300 bg-amber-50 px-3.5 py-1.5 text-[11px] font-bold uppercase tracking-[0.14em] text-amber-800">
                Sample text — not real students yet
              </p>
            )}

            {/*
              The arrows are anchored to the QUOTE, not to the column.

              Anchored to the column they centred on everything it held —
              quote, name, value pill, dot strip — which sat them level with
              the avatar, reading as controls for the caption rather than for
              the sentence. This wrapper holds the blockquote and nothing else,
              so `top-1/2` is the middle of the quote; and since it is inside
              the re-keyed figure, they re-centre on each voice's own height
              rather than holding one position tuned to the longest.
            */}
            <div className="relative">
              <Arrow onClick={() => go(i - 1)} />
              <Arrow next onClick={() => go(i + 1)} />

              <blockquote className="text-balance text-[clamp(1.22rem,2.7vw,2.05rem)] font-medium leading-[1.28] tracking-[-0.02em] text-neutral-950">
                <span aria-hidden className="accent-serif mr-1 text-[0.85em] text-[var(--green)]">
                  &ldquo;
                </span>
                <span className="tm-mark">{voice.lead}</span>{" "}
                <span className="text-neutral-500">{voice.rest}</span>
                <span aria-hidden className="accent-serif ml-1 text-[0.85em] text-[var(--green)]">
                  &rdquo;
                </span>
              </blockquote>
            </div>

            {/*
              Who said it and what it got them, on one line.

              These were two stacked blocks — an avatar group, then the band
              result in a green pill under it — which read as two separate
              footnotes to the quote and took two beats to parse. They are one
              fact: this person moved this far. So they sit on one row with a
              hairline between them, and the pill is gone: a tinted capsule
              around the numbers was drawing a box the caption does not need,
              and the green figure already carries the emphasis.

              `flex-wrap` so the result drops under the name on a narrow
              screen rather than squeezing the two together.
            */}
            <figcaption className="mt-10 flex flex-wrap items-center justify-center gap-x-6 gap-y-4">
              <div className="flex items-center gap-3.5">
                <Avatar voice={voice} />
                <div className="text-left">
                  <p className="text-[14.5px] font-semibold leading-tight text-neutral-950">
                    {voice.name}
                  </p>
                  <p className="mt-1 text-[12.5px] leading-tight text-neutral-500">{voice.meta}</p>
                </div>
              </div>

              {voice.stat && (
                <>
                  {/* A rule, not a gap — the same reasoning the pill's inner
                      divider used: who they are and what they scored are two
                      kinds of fact, and whitespace alone lets the eye run them
                      together. Hidden when the row wraps, where the line break
                      already separates them. */}
                  <span aria-hidden className="hidden h-9 w-px bg-neutral-200 sm:block" />
                  <p className="flex items-center gap-2.5">
                    <span className="fig nums text-[17px] text-neutral-500">{voice.stat.from}</span>
                    <span aria-hidden className="text-[var(--green-deep)]">
                      <ChevronRight className="h-4 w-4" />
                    </span>
                    <span className="fig nums text-[17px] text-[var(--green-deep)]">
                      {voice.stat.to}
                    </span>
                    <span className="src ml-1 !text-neutral-500">{voice.stat.label}</span>
                  </p>
                </>
              )}
            </figcaption>
          </figure>

          {/*
            The dot strip, which this section shipped without.

            Two things were wrong with that. It is the only control below
            `xl` — the arrows are `xl:flex`, so on every laptop and phone
            three of the four voices were simply unreachable. And it is the
            section's foot: the block used to end on the caption row, and
            the next thing in the flow was the pricing heading, so a reader
            arriving at the seam saw one section, not two.

            Outside the keyed `<figure>` on purpose — inside, it would be
            torn down and rebuilt with every voice, and the strip is the one
            thing on this block that must not move when the quote changes.

            Shape and behaviour are Showcase's, dot for dot, active
            stretching to a pill — a reader should not have to learn two
            carousels on one page. The COLOUR is not: Showcase's active dot is
            neutral-900, and a black slug under a green highlighter, a green
            monogram, a green value figure and two green arrows is the one
            object on this block that belongs to nothing around it. So the
            strip joins the family the arrows already argued their way into
            (see `Arrow` above): deep green when active, the same green laid
            back to a tint when not.
          */}
          <div className="mt-12 flex justify-center gap-2.5">
            {VOICES.map((v, n) => (
              <button
                key={v.id}
                type="button"
                onClick={() => setI(n)}
                aria-label={`Show ${v.name}`}
                aria-current={n === i}
                className={`h-2.5 rounded-full transition-all ${
                  n === i
                    ? "w-9 bg-[var(--green-deep)]"
                    : "w-2.5 bg-[rgba(var(--green-deep-rgb),0.22)] hover:bg-[rgba(var(--green-deep-rgb),0.4)]"
                }`}
              />
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
