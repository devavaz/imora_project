"use client";

import React from "react";
import Image from "next/image";

/**
 * "What Imora is" — the four decisions the platform carries, as concept cards.
 *
 * ── Why this section exists ────────────────────────────────────────────────
 * Imora is not a test-prep app. A student here makes four decisions in
 * sequence — what band, which country, which application, which job — and the
 * product has a surface for each: /tests and /drills, the 23 country tracks
 * under /admission, the mentoring beside them, and the 51 field maps at
 * /kasb. A visitor cannot infer any of that from the feature rows further
 * down; those prove individual capabilities (marking, karaoke, a shortlist)
 * and say nothing about scope. So this block sits directly under the hero and
 * answers the scope question once, in order, before the rows start proving
 * individual claims.
 *
 * The numbered steps are load-bearing. Unnumbered, "Choose" and "Get in" read
 * as two adjacent features rather than as two points on one path, which is the
 * misreading — prep in one place, an agency in another — this whole section
 * exists to correct.
 *
 * ── Why the art is drawn here and not sourced ──────────────────────────────
 * The feature tiles (tiles.tsx) freeze *real product UI*. These cards are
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
 * Trays reuse the three tints from tiles.tsx so the page keeps reading as one
 * system. `--green` stays the only saturated colour.
 *
 * ── The practice heatmap that used to be card 2 ────────────────────────────
 * Fourteen weeks of practice days, denser towards today, one week missed. It
 * was cut when this section became the journey rather than a feature list:
 * showing up daily is how you cross these four steps, not one of them. The
 * claim it carried now lives in the streak feature row (`StreakTile`), which
 * says the same thing with real session names against it.
 */

/**
 * One tint per step, and the card is filled with it edge to edge rather than
 * wearing it as a tray strip. That single change is what makes the row read
 * from across a page: four near-white cards with hairline borders are one
 * shape repeated, four tinted blocks are four things.
 *
 * A notch deeper than the tray tints in tiles.tsx (`#eef4ef` and friends),
 * because a colour that works as a 186px band under a white card disappears
 * when it becomes the card. Still pale enough that neutral-950 body copy sits
 * on it at full contrast — the tint is the surface, never the message.
 */
const CARD_TINT = {
  sky: "bg-[#e7effa]",
  sage: "bg-[#e5f2ea]",
  sand: "bg-[#f9f1e1]",
  lilac: "bg-[#efeafa]",
} as const;

/**
 * One skeleton for all three diagrams: a caption line (what it is, and the one
 * number that matters), a body box of fixed height, and a single footnote.
 * Same rhythm, same height, so the three cards read as one instrument panel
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
        <span className="text-[10px] font-semibold uppercase tracking-[0.16em] text-neutral-400">
          {label}
        </span>
        <span className="text-[12.5px] font-semibold tabular-nums text-[var(--green-deep)]">
          {stat}
        </span>
      </figcaption>

      <div className="flex h-[84px] flex-col justify-center">{children}</div>

      <p className="border-t border-neutral-100 pt-2 text-[10px] font-medium leading-tight text-neutral-400">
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
  // Bands below 4 never appear in practice, so the track starts at 4 — a 0–9
  // scale would squash every real difference into the top third of the bar.
  const pct = (b: number) => ((b - 4) / 5) * 100;

  return (
    <Figure
      label="Band report"
      stat="7.5 ▲ 2.0"
      footnote={
        <>
          {/* The swatch is the same hairline drawn inside every track. */}
          <span
            className="mr-1.5 inline-block h-2.5 w-px translate-y-[2px] bg-neutral-900/25"
            aria-hidden
          />
          target 7.0 — Writing still short
        </>
      }
    >
      <div className="flex flex-col gap-[7px]">
        {skills.map((s, i) => {
          const clear = s.band >= TARGET;
          return (
            <div key={s.name} className="flex items-center gap-2">
              <span className="w-[52px] shrink-0 text-[10px] font-medium text-neutral-500">
                {s.name}
              </span>
              {/* Track carries the target as a hairline tick, so every bar is
                  read against the same line without a second axis.

                  The breathe sits on the track, not on the fill inside it: the
                  track clips its children, so a glow on the fill would be cut
                  off at the bar's own edge and never seen. */}
              <div
                className={`relative h-[7px] flex-1 overflow-hidden rounded-full bg-neutral-100 ${
                  clear ? "" : "pf-breathe-dim"
                }`}
              >
                <div
                  className={`pf-grow h-full rounded-full ${
                    clear ? "bg-[var(--green)]" : "bg-neutral-300"
                  }`}
                  style={{ width: `${pct(s.band)}%`, transitionDelay: `${i * 90}ms` }}
                />
                <span
                  className="absolute top-0 h-full w-px bg-neutral-900/25"
                  style={{ left: `${pct(TARGET)}%` }}
                />
              </div>
              <span
                className={`w-[22px] shrink-0 text-right text-[10.5px] font-semibold tabular-nums ${
                  clear ? "text-neutral-800" : "text-neutral-400"
                }`}
              >
                {s.band.toFixed(1)}
              </span>
            </div>
          );
        })}
      </div>
    </Figure>
  );
}

/* ── Card 2 — the shortlist, narrowing ─────────────────────────────────────
   The step nobody sells: 23 country tracks is not an answer, it is a menu,
   and the work is cutting it down. So the diagram is a narrowing rather than
   a list — the band and the family budget do most of the cutting, and the
   last bar is the decision the whole platform exists to make well.

   The counts are real: `ADMISSION_PACKAGES` ships 23 country tracks plus the
   primer that teaches the cut. `landing-facts.test.ts` pins the 23. */
function DestinationShortlist() {
  const stages = [
    { label: "countries", n: "23", width: 100 },
    { label: "fit your band", n: "6", width: 46 },
    { label: "you apply to", n: "1", width: 13, final: true },
  ];

  return (
    <Figure
      label="Shortlist"
      stat="23 → 1"
      footnote="University matching — coming soon"
    >
      {/*
        Three columns, and the widths are the whole design problem. At four
        cards across, the card's inner width is ~272px: the first version gave
        the label 104px and the bar what was left, which was 78px — a funnel
        drawn in less space than the words describing it, so the narrowing
        (the only thing the diagram says) was invisible. Number and label are
        now both pinned narrow and the bar takes the remainder.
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
                className={`pf-grow h-full rounded-[3px] ${
                  st.final ? "bg-[var(--green)] pf-breathe" : "bg-neutral-200"
                }`}
                style={{ width: `${st.width}%`, transitionDelay: `${i * 110}ms` }}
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
        <span
          className="pointer-events-none absolute left-[12.5%] right-[12.5%] top-[8px] h-[2px] -translate-y-1/2 rounded-full bg-neutral-100"
          aria-hidden
        />
        <span
          className="pf-grow pointer-events-none absolute left-[12.5%] top-[8px] h-[2px] w-1/2 -translate-y-1/2 rounded-full bg-[var(--green)]"
          style={{ transitionDelay: "120ms" }}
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
              style={{ transitionDelay: `${120 + i * 110}ms` }}
            >
              {s.state === "done" ? "✓" : ""}
            </span>
            <span
              className={`mt-2.5 text-[11px] leading-tight ${
                s.state === "next" ? "text-neutral-400" : "font-medium text-neutral-800"
              }`}
            >
              {s.label}
            </span>
            <span
              className={`mt-0.5 text-[10px] tabular-nums ${
                s.state === "active" ? "font-semibold text-[var(--green-deep)]" : "text-neutral-400"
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

  /* One hue, because all three jobs are `kind: "remote"`. The tile in the
     feature rows carries the three-colour encoding; repeating it here with a
     colour the data does not support was the bug this replaced. */
  const DOT = "var(--green)";

  return (
    <Figure label="Career map" stat="51 fields" footnote="800+ jobs · pay, entry, English">
      <div className="relative h-[76px]">
        {/* The rise, drawn *before* the rungs so it paints under their dots.
            A `-z-10` on the SVG instead put it behind the card's own white
            background and it vanished — an absolutely positioned sibling with
            no stacking context to sit in has nothing to be "above" but the
            page. Percent geometry only, and the same x/y the rungs use, so the
            line and the dots cannot drift when the card resizes. */}
        <svg
          viewBox="0 0 100 100"
          preserveAspectRatio="none"
          className="absolute inset-0 h-full w-full"
          aria-hidden
        >
          <path
            d="M5 92 L27 62 L49 32"
            fill="none"
            stroke="#dfe3dd"
            strokeWidth="1.5"
            strokeLinecap="round"
            vectorEffect="non-scaling-stroke"
          />
        </svg>

        {rungs.map((r, i) => (
          <div
            key={r.label}
            className="pf-pop absolute flex items-center gap-1.5"
            style={{ left: `${r.x}%`, bottom: `${r.y}%`, transitionDelay: `${i * 120}ms` }}
          >
            <span
              className="h-2 w-2 shrink-0 rounded-full"
              style={{ background: DOT }}
              aria-hidden
            />
            <span className="whitespace-nowrap text-[10.5px] font-medium leading-none text-neutral-800">
              {r.label}
            </span>
            <span className="whitespace-nowrap text-[9.5px] leading-none text-neutral-400">
              {r.note}
            </span>
          </div>
        ))}
      </div>
    </Figure>
  );
}

const PILLARS: {
  step: string;
  eyebrow: string;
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
  facts: string[];
}[] = [
  {
    step: "01",
    eyebrow: "Prepare",
    title: "The exam, exactly",
    body: "206 real exam papers on a rebuilt test-day screen — 76 of them Cambridge, the rest from fourteen partner books — 2,700+ drills cut by question type, and AI that marks writing and speaking against all four official criteria.",
    tint: "sky",
    art: <BandReport />,
    artSrc: "/landing/pillars/01-prepare.png",
    facts: ["200+ full mocks", "2,700+ drills", "4 skills marked"],
  },
  {
    step: "02",
    eyebrow: "Choose",
    title: "Where that band can go",
    body: "Twenty-three destinations, each with its real fee range, its language gate and its deadline — plus the primer that teaches you to cut a menu down to a shortlist on evidence rather than a ranking screenshot.",
    tint: "sage",
    art: <DestinationShortlist />,
    artSrc: "/landing/pillars/02-choose.png",
    facts: ["23 countries", "Fees + deadlines", "Universities soon"],
  },
  {
    step: "03",
    eyebrow: "Get in",
    title: "The part after the band",
    body: "A score is a ticket, not an admission. Country tracks and a mentor take you through the shortlist, the statement, the scholarship forms and the visa interview.",
    tint: "sand",
    art: <AdmissionTrack />,
    artSrc: "/landing/pillars/03-get-in.png",
    facts: ["Country tracks", "1-on-1 strategy", "Scholarship + visa"],
  },
  {
    step: "04",
    eyebrow: "Work",
    title: "The job the degree is for",
    body: "Fifty-one fields mapped job by job: what a day in it is, whether it needs a diploma, how long to a first salary, and the English level it actually asks for — because that is the number the exam upstairs was always about.",
    tint: "lilac",
    art: <CareerLadder />,
    artSrc: "/landing/pillars/04-work.png",
    facts: ["51 fields", "800+ jobs", "Entry + English"],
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
      className="scroll-mt-16 bg-white pt-24 sm:pt-32"
    >
      <div className="container-wide">
        <div className="max-w-2xl">
          <span className="text-[11px] font-semibold uppercase tracking-[0.18em] text-[var(--green-deep)]">
            One platform, four decisions
          </span>
          <h2 className="mt-4 text-[clamp(1.7rem,3.1vw,2.45rem)] font-medium leading-[1.16] tracking-[-0.02em] text-neutral-950">
            From your first mock
            <br className="max-sm:hidden" /> to your first payslip
          </h2>
          <p className="mt-5 text-[15.5px] leading-[1.6] text-neutral-500">
            A band, a country, an application, a career. Most students buy those
            four from four places — a prep centre, an agency, a forum, and
            whoever an uncle happens to know — and none of them ever speaks to
            the others. Imora is all four, on one record of what you&rsquo;ve
            actually done.
          </p>
        </div>

        {/* Two across, not four. Each card carries a heading, a paragraph, a
            fact strip, a UI panel *and* an object bleeding off its corner —
            at a quarter of `container-wide` (~272px) there is room for about
            two of those five. Two up gives ~570px and everything fits at the
            size it was drawn for. The steps still read 01→02→03→04 in reading
            order, which is the only thing the single row was protecting. */}
        <div className="mt-14 grid grid-cols-1 gap-6 lg:grid-cols-2">
          {PILLARS.map((p) => (
            <article
              key={p.eyebrow}
              className={`relative isolate flex flex-col overflow-hidden rounded-[26px] p-7 pb-8 transition-transform duration-300 hover:-translate-y-0.5 sm:p-9 sm:pb-10 ${CARD_TINT[p.tint]}`}
            >
              {/* The step number is what turns four cards into one journey.
                  Without it "Choose" and "Get in" read as two features that
                  happen to sit side by side, which is the exact confusion
                  this section exists to remove. */}
              <span className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.16em] text-[var(--green-deep)]">
                <span className="tabular-nums text-neutral-950/25">{p.step}</span>
                {p.eyebrow}
              </span>
              <h3 className="mt-3 text-[clamp(1.3rem,2vw,1.6rem)] font-medium leading-[1.2] tracking-[-0.015em] text-neutral-950">
                {p.title}
              </h3>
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

                  The right inset is tuned against the object's width: every
                  diagram right-aligns a value (a band, a count, a "+5 yrs"),
                  and the object may land on the panel's corner but must never
                  cover those. Inset ≈ object width − 30px of deliberate
                  overlap. Change one and change the other. */}
              <div className="mt-auto w-full pt-8 sm:pr-[112px]">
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
                sizes="196px"
                loading="lazy"
                className="pointer-events-none absolute -bottom-6 -right-7 z-10 hidden h-auto w-[168px] select-none drop-shadow-[0_12px_20px_rgba(12,23,17,0.10)] sm:block sm:w-[196px]"
              />
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}
