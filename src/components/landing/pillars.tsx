"use client";

import React from "react";

/**
 * "What Imora is" — the three jobs the platform does, as concept cards.
 *
 * ── Why this section exists ────────────────────────────────────────────────
 * Imora stopped being only a test-prep app: it is now prep + an admission
 * mentoring practice, with the gamification layer holding the two together
 * over the months between them. A visitor cannot infer that from the feature
 * rows further down — those prove individual capabilities (marking, karaoke,
 * planner) and say nothing about scope. So this block sits directly under the
 * hero and answers the scope question once, before the rows start proving
 * individual claims.
 *
 * ── Why the art is drawn here and not sourced ──────────────────────────────
 * The feature tiles (tiles.tsx) freeze *real product UI*. These cards are
 * something else — they sit at concept altitude, so each carries a small
 * diagram of the idea itself: a band report, a practice heatmap, an
 * application timeline. Drawn inline in CSS because they are a dozen elements
 * each, they must recolour with the brand tokens, and a stock drawing of
 * "admission" would say less than a track with two stages ticked.
 *
 * All three share the `Figure` skeleton below — same caption line, same body
 * height, same footnote — so they read as one instrument panel. They also
 * share one motion vocabulary, `.pf-grow` / `.pf-pop` / `.pf-breathe` in
 * globals.css, started by `useLiveOnView` when the section is scrolled to.
 *
 * Trays reuse the three tints from tiles.tsx so the page keeps reading as one
 * system. `--green` stays the only saturated colour.
 */

const TRAY_TINT = {
  sage: "bg-[#eef4ef]",
  sky: "bg-[#edf2f8]",
  sand: "bg-[#f7f3ea]",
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

/* ── Card 2 — the months, not the day ──────────────────────────────────────
   A practice heatmap rather than a single week: the copy promises three months
   of showing up, and only the long view shows what that looks like — sparse at
   the start, a week lost in the middle, solid at the end.

   Weeks read left to right, days top to bottom (Mon–Sun); each digit is a
   practice load, 0 = a day off. Hand-authored so the shape tells that story,
   and so it renders identically on the server and the client — a random fill
   would hydrate to a different grid. The last five columns carry no 0, which
   is what makes the 35-day streak in the caption true. */
const HEATMAP = [
  "0100010",
  "0201100",
  "1210110",
  "1211200",
  "2211201",
  "0100000",
  "1201101",
  "2212101",
  "1221210",
  "1221321",
  "2231232",
  "2321223",
  "3223132",
  "2332321",
];

const LOAD_TINT = ["bg-neutral-100", "bg-[#c9edd9]", "bg-[#7cd9a5]", "bg-[var(--green)]"];

function PracticeHeatmap() {
  const lastWeek = HEATMAP.length - 1;

  return (
    <Figure label="14 weeks" stat="🔥 35-day streak" footnote="Level 6 · 4,120 XP">
      <div
        className="grid grid-flow-col justify-center gap-[3px]"
        style={{ gridTemplateRows: "repeat(7, 8px)", gridAutoColumns: "8px" }}
        role="img"
        aria-label="Fourteen weeks of practice days, denser towards today, with one week missed"
      >
        {HEATMAP.flatMap((week, w) =>
          [...week].map((load, d) => {
            // Today is the last day of the last column — the one cell that
            // keeps moving after the sweep finishes.
            const today = w === lastWeek && d === 6;
            return (
              <span
                key={`${w}-${d}`}
                className={`pf-pop rounded-[2px] ${LOAD_TINT[Number(load)]} ${
                  today ? "pf-breathe" : ""
                }`}
                /* Delay by column, so the fill sweeps week by week towards
                   today rather than all 98 cells landing at once. */
                style={{ transitionDelay: `${w * 28}ms` }}
              />
            );
          })
        )}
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
const PILLARS: {
  eyebrow: string;
  title: string;
  body: string;
  tint: keyof typeof TRAY_TINT;
  art: React.ReactNode;
  facts: string[];
}[] = [
  {
    eyebrow: "Prepare",
    title: "The exam, exactly",
    body: "200+ real Cambridge papers on a rebuilt test-day screen, 2,700+ drills cut by question type, and AI that marks writing and speaking against all four official criteria.",
    tint: "sky",
    art: <BandReport />,
    facts: ["200+ full mocks", "2,700+ drills", "4 skills marked"],
  },
  {
    eyebrow: "Stay in it",
    title: "Three months of showing up",
    body: "The gap between your diagnostic and your target is measured in habits, not hours. XP on every correct answer, a streak that survives a bad day, and levels that show the distance covered.",
    tint: "sand",
    art: <PracticeHeatmap />,
    facts: ["Daily plan", "XP + levels", "Streaks"],
  },
  {
    eyebrow: "Get in",
    title: "The part after the band",
    body: "A score is a ticket, not an admission. Package courses and a mentor take you through the shortlist, the statement, the scholarship forms and the visa interview.",
    tint: "sage",
    art: <AdmissionTrack />,
    facts: ["Package courses", "1-on-1 strategy", "Scholarship + visa"],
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
            One platform
          </span>
          <h2 className="mt-4 text-[clamp(1.7rem,3.1vw,2.45rem)] font-medium leading-[1.16] tracking-[-0.02em] text-neutral-950">
            From your first mock
            <br className="max-sm:hidden" /> to your first offer
          </h2>
          <p className="mt-5 text-[15.5px] leading-[1.6] text-neutral-500">
            Most students buy prep in one place, then pay an agency again for the
            application — and the two never speak to each other. Imora is both,
            on one record of what you&rsquo;ve actually done.
          </p>
        </div>

        <div className="mt-14 grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {PILLARS.map((p) => (
            <article
              key={p.eyebrow}
              className="flex flex-col overflow-hidden rounded-2xl border border-neutral-200/80 bg-white transition-shadow duration-300 hover:shadow-[0_1px_2px_rgba(12,23,17,0.04),0_16px_40px_-20px_rgba(12,23,17,0.22)]"
            >
              {/* Diagram tray — fixed height so three unequal diagrams share a
                  baseline and the titles below line up across the row. */}
              <div
                className={`flex h-[186px] items-center justify-center px-6 ${TRAY_TINT[p.tint]}`}
              >
                <div className="w-full max-w-[19rem] rounded-xl border border-neutral-200/70 bg-white p-4 shadow-[0_1px_2px_rgba(12,23,17,0.04),0_8px_24px_-14px_rgba(12,23,17,0.16)]">
                  {p.art}
                </div>
              </div>

              <div className="flex flex-1 flex-col p-6 sm:p-7">
                <span className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[var(--green-deep)]">
                  {p.eyebrow}
                </span>
                <h3 className="mt-3 text-[19px] font-medium leading-[1.25] tracking-[-0.01em] text-neutral-950">
                  {p.title}
                </h3>
                <p className="mt-3 text-[14.5px] leading-[1.6] text-neutral-500">
                  {p.body}
                </p>

                {/* Facts sit at the card foot, pinned by mt-auto so the strip
                    aligns across the row even when the bodies differ in length. */}
                <ul className="mt-auto flex list-none flex-wrap gap-x-2 gap-y-2 pt-6">
                  {p.facts.map((f) => (
                    <li
                      key={f}
                      className="rounded-full border border-neutral-200 px-2.5 py-1 text-[11.5px] font-medium text-neutral-600"
                    >
                      {f}
                    </li>
                  ))}
                </ul>
              </div>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}
