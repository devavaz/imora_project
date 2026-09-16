"use client";

import React from "react";
import Image from "next/image";
import {
  CaretRight,
} from "@phosphor-icons/react";

/**
 * What a student says, set as the page's largest sentence — on the page's
 * own card.
 *
 * ── Why it looks like this ─────────────────────────────────────────────────
 * It used to be the page's one deliberate exception: no card, no border, no
 * tray, one quote at display size on white with a soft green pool behind it.
 * The argument was that a testimonial cannot argue by showing product the way
 * Pillars and the closing figures do, so it should get the opposite treatment.
 *
 * That held while the blocks around it were varied. It stopped holding once
 * FeatureGrid and the closing CTA both settled on the same sheet — hairline
 * border, 26px radius, an 8px slab of the page's own ink under it. Between two
 * of those, an edgeless quote no longer read as an exception; it read as a
 * section that had not been finished, and the glow behind it as the artefact
 * of a background that failed to load. An exception is only legible against a
 * rule, and by then there was a rule.
 *
 * So this is that sheet, split by a rule into two halves the way a feature
 * card is — and mirrored against the closing card further down the page,
 * which is tinted above and white below. Here the head is **white**, because
 * the sentence has to be the loudest thing in the block and a tint would put
 * a colour between the reader and it; the foot is the sage tray tint, and
 * holds everything that is not the sentence.
 *
 * What the old treatment was protecting is all still here: the quote is the
 * largest type on the page, there is nothing inside the head competing with
 * it, and the attribution and controls are on the far side of a rule rather
 * than floating under the words.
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
 *
 * Both controls now live in the card's foot, at every width. They used to be
 * two discs floating outside the text column at `xl` and nothing below it, so
 * on every laptop and phone the arrows did not exist. A card has somewhere to
 * put a control — the foot is the block's toolbar — and floating them outside
 * this one is not open to it anyway: the sheet is `overflow-hidden` for its
 * radius, so anything hung off the edge is clipped.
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

/**
 * One carousel control, sitting in the card's foot.
 *
 * Not Showcase's black disc, and not the tinted disc this file used while the
 * arrows floated on white: black is the loudest object this palette has, and
 * spending it on a control beside somebody's sentence out-shouts the sentence.
 * On the sage foot the reverse problem applies — a green-tinted disc on a
 * green-tinted strip is a shape you have to look for. So it is white with a
 * hairline, which is what a button on a tinted tray looks like everywhere else
 * in this product, with the deep-green glyph the rest of the block runs on.
 */
function NavButton({ next, onClick }: { next?: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={next ? "Next" : "Previous"}
      className="flex h-10 w-10 items-center justify-center rounded-full border border-neutral-200 bg-white text-[var(--green-deep)] transition hover:border-[rgba(var(--green-deep-rgb),0.35)] hover:bg-[rgba(var(--green-rgb),0.12)] active:scale-95"
    >
      <CaretRight className={`h-[18px] w-[18px] ${next ? "" : "rotate-180"}`} />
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
      className="relative isolate bg-white pt-24 pb-16 sm:pt-32 sm:pb-20"
    >
      <div className="container-wide">
        {/*
          The sheet, cut to FeatureGrid's spec and carrying the same 8px slab
          of the page's own ink — see the note over `FeatureCard` for why that
          base is a `box-shadow` and not a `border-bottom`, and why the colour
          has to be this heavy to read at all.

          No hover lift, for the reason the closing card gives: the six feature
          cards lift because they are a grid of peers a cursor crosses, and a
          single full-width block that rises under the pointer reads as a
          control. The controls here are in the foot and look like controls.

          `<figure>` is the card itself, so the foot can be a real
          `<figcaption>` — it has to be a direct child of the figure, which is
          why the attribution and the buttons share one element rather than the
          caption sitting in a wrapper beside them.
        */}
        <figure className="relative isolate mx-auto max-w-4xl overflow-hidden rounded-[26px] border border-neutral-200 bg-white shadow-[0_8px_0_#d3d6d1,0_20px_30px_-16px_rgba(12,23,17,0.22)]">
          {/*
            Keyed on the voice so React replaces the subtree: the sweep is a
            filled animation, and a reused node would hand the incoming quote
            a highlighter that had already run.
          */}
          <div key={voice.id} className="tm-slide px-7 py-12 text-center sm:px-14 sm:py-16">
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
              Centred, where everything else on the sheet is ranged left. A
              pull quote is the one thing on this page that is not being read
              as a column of copy — it is being read as an object — and the
              foot's left edge is what tells the eye the difference between
              the two halves at a glance.
            */}
            <blockquote className="mx-auto max-w-[46ch] text-balance text-[clamp(1.22rem,2.7vw,2.05rem)] font-medium leading-[1.28] tracking-[-0.02em] text-neutral-950">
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
            The foot: who said it, what it got them, and the controls — the
            three things that are not the sentence, all on the far side of the
            rule.

            Tinted where the head is white, which is the closing card turned
            upside down. Those two are the only split cards on the page and
            they are cut from the same sheet, so inverting the tint is what
            keeps the second one from reading as the first printed again —
            and the white head is not negotiable here, because the quote is
            the largest type on the page and a tint behind it would be a
            colour the reader has to look through to reach the sentence.
          */}
          <figcaption className="flex flex-wrap items-center justify-between gap-x-6 gap-y-5 border-t border-neutral-200 bg-[#eef4ef] px-7 py-6 sm:px-14 sm:py-7">
            {/*
              Who said it and what it got them, on one line.

              These were two stacked blocks — an avatar group, then the band
              result in a green pill under it — which read as two separate
              footnotes to the quote and took two beats to parse. They are one
              fact: this person moved this far. So they sit on one row with a
              hairline between them, and the pill is gone: a tinted capsule
              around the numbers was drawing a box the caption does not need,
              and on a tinted foot it would have nothing to sit against at all.

              Keyed like the quote, so it fades in with it rather than swapping
              under a sentence that is still arriving.
            */}
            <div key={voice.id} className="tm-slide flex flex-wrap items-center gap-x-5 gap-y-3">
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
                  {/* A rule, not a gap — who they are and what they scored are
                      two kinds of fact, and whitespace alone lets the eye run
                      them together. Hidden when the row wraps, where the line
                      break already separates them. */}
                  <span
                    aria-hidden
                    className="hidden h-9 w-px bg-[rgba(var(--green-deep-rgb),0.16)] sm:block"
                  />
                  <p className="flex items-center gap-2.5">
                    <span className="fig nums text-[17px] text-neutral-500">{voice.stat.from}</span>
                    <span aria-hidden className="text-[var(--green-deep)]">
                      <CaretRight className="h-4 w-4" />
                    </span>
                    <span className="fig nums text-[17px] text-[var(--green-deep)]">
                      {voice.stat.to}
                    </span>
                    <span className="src ml-1 !text-neutral-500">{voice.stat.label}</span>
                  </p>
                </>
              )}
            </div>

            {/*
              The controls. Outside the keyed block on purpose — inside, they
              would be torn down and rebuilt with every voice, and they are the
              one thing on this card that must not move when the quote changes.

              The dot strip is Showcase's in shape, dot for dot, active
              stretching to a pill: a reader should not have to learn two
              carousels on one page. The COLOUR is not — Showcase's active dot
              is neutral-900, and a black slug among a green highlighter, a
              green monogram and a green value figure is the one object here
              belonging to nothing around it.
            */}
            <div className="flex items-center gap-4">
              <div className="flex items-center gap-2.5">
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
                        : "w-2.5 bg-[rgba(var(--green-deep-rgb),0.28)] hover:bg-[rgba(var(--green-deep-rgb),0.45)]"
                    }`}
                  />
                ))}
              </div>
              <div className="flex items-center gap-2">
                <NavButton onClick={() => go(i - 1)} />
                <NavButton next onClick={() => go(i + 1)} />
              </div>
            </div>
          </figcaption>
        </figure>
      </div>
    </section>
  );
}
