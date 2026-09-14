"use client";

import React from "react";

/**
 * "What Imora is" — the four decisions the platform carries, as one bento
 * grid of illustrated cards.
 *
 * ── Why this section exists ────────────────────────────────────────────────
 * A student here makes four decisions in sequence — what band, what to
 * study, which country and how to get in, which job — and the product has a
 * surface for each: /tests and /drills, the 85-major map and quiz at
 * /majors, the 29 country tracks under /admission with a mentor beside them,
 * and the field maps at /kasb. A visitor cannot infer any of that from the
 * feature rows further down; those prove individual capabilities and say
 * nothing about scope. So this block sits directly under the hero and
 * answers the scope question once, in order, before the rows start proving
 * individual claims.
 *
 * ── This redesign: pictures, not instruments ───────────────────────────────
 * Every earlier pass filled each card with a working miniature of the
 * product — a band report with hatched shortfalls, a narrowing shortlist
 * funnel, a four-stage deadline timeline, two scatter maps and two quiz
 * result fans. They were accurate and they were unreadable at a glance:
 * eight small charts, each with its own caption, stat and footnote, is a
 * dashboard, and a landing page has about four seconds to say what the
 * product covers. Those figures are gone. Each card now carries one large
 * illustration of the *surface* it stands for and one line of copy.
 *
 * The counts survive the cut, because they are the section's whole claim to
 * scope and `landing-facts.test.ts` still pins each of them to the corpus it
 * counts. What went with the figures are the numbers that only ever
 * described a figure's own internals (the funnel's 29 → 1, the quiz fan's
 * 85 → 6, the three plotted jobs), and their guards came out in the same
 * commit — the precedent that file already sets for a removed surface.
 *
 * ── The layout ─────────────────────────────────────────────────────────────
 * A three-column bento: one tall card down the left spanning both rows, two
 * across the top right, one wide card underneath them. Built with plain
 * auto-placement (`row-span-2` on the first, `col-span-2` on the last)
 * rather than named areas, so the same four cards reflow to two columns and
 * then to one with no second layout to maintain.
 *
 * Each slot gets the composition its shape can carry, which is the point of
 * a bento — a grid of four identical cards does not need to be a bento at
 * all. The tall card leads with its title and drops a full-height screen
 * below it; the two top cards put the picture first and the words under it
 * (one of them shouting a number, the way a headline figure should be
 * shouted exactly once on a page); the wide card sets its copy left and lets
 * the illustration run off the right edge.
 */

/**
 * One tint per card, in four parts.
 *
 * `bg` is the card. `wash` is the illustration's body colour — the same hue
 * carried far enough from `bg` to read as a drawn object on it, but never so
 * far that the picture competes with the copy; the reference this grid is
 * built from does the same thing in greys. `accent` is the line weight and
 * the small details inside an illustration. `slab` is the solid shadow under
 * the card's bottom edge, the same construction as the page's own CTA
 * button.
 *
 * The slab colour is the tint darkened *along its own hue*, not toward grey —
 * a neutral-darkened pale blue reads as dirt on the card, not as its own
 * edge in shadow. It is a `box-shadow`, not a `border-bottom`: a border sits
 * *inside* the element, so `overflow-hidden` (which crops every illustration
 * here) would clip it at the border's inner edge.
 */
const TINTS = {
  sky: {
    bg: "bg-[#e7effa]",
    wash: "#c3d8f1",
    accent: "#4f7fc2",
    slab: "shadow-[0_8px_0_#b0c9ea,0_22px_34px_-18px_rgba(24,44,84,0.30)]",
  },
  coral: {
    bg: "bg-[#fbe7e1]",
    wash: "#f4cbba",
    accent: "#d97a52",
    slab: "shadow-[0_8px_0_#e3ac97,0_22px_34px_-18px_rgba(94,36,24,0.28)]",
  },
  sage: {
    bg: "bg-[#e5f2ea]",
    wash: "#c1e1d0",
    accent: "#4a9b70",
    slab: "shadow-[0_8px_0_#a8d3bd,0_22px_34px_-18px_rgba(18,64,40,0.30)]",
  },
  lilac: {
    bg: "bg-[#efeafa]",
    wash: "#d9caf2",
    accent: "#8467c9",
    slab: "shadow-[0_8px_0_#c6b6ea,0_22px_34px_-18px_rgba(56,40,96,0.30)]",
  },
} as const;

/* ══════════════════════════════════════════════════════════════════════════
   The illustrations

   Four inline SVGs, one per card. Inline rather than commissioned art
   because this section already lost three months to a PNG pipeline that
   never delivered three of its four renders (see
   `public/landing/pillars/README.md`): a missing file is indistinguishable
   from a slow one at review time, and `alt=""` hid the failure until all
   four cards rendered at once. An illustration with no `<svg>` behind it is
   a compile error instead.

   They are built from three materials only — white surfaces, the card's
   `wash` for solid bodies, its `accent` for lines and details — plus the
   brand green for the single "this one is done" mark each picture carries.
   White is not decoration here: every real surface in this product (the
   exam screen, a drill card, a result panel) is white on a tint, so the
   illustrations are made of the same stuff as the screens they promise.

   Every one is `aria-hidden`: each says exactly what the copy beside it
   already says, and a screen reader reading four described pictures would
   hear the section twice.
   ══════════════════════════════════════════════════════════════════════════ */

/** A four-pointed sparkle — the one flourish carried over from the original
 *  art brief, which asked for two or three of them floating off every
 *  object's upper-left edge. */
function Spark({
  x,
  y,
  r,
  fill,
  opacity = 0.6,
}: {
  x: number;
  y: number;
  r: number;
  fill: string;
  opacity?: number;
}) {
  const k = r * 0.32;
  return (
    <path
      d={`M${x} ${y - r}L${x + k} ${y - k}L${x + r} ${y}L${x + k} ${y + k}L${x} ${y + r}L${x - k} ${y + k}L${x - r} ${y}L${x - k} ${y - k}Z`}
      fill={fill}
      opacity={opacity}
    />
  );
}

/* 01 — the test-day screen itself, at full height, running off the bottom of
   the tall card. Not a symbol of an exam (a pencil, a certificate) but the
   thing the card is actually selling: the rebuilt Inspera player, with its
   header, its part banner, its answer boxes and its question navigator all
   where `CdExamShell` really puts them. */
function ExamArt({ wash, accent }: { wash: string; accent: string }) {
  /* The viewBox is deliberately taller than the space it is given (2:3 in a
     box closer to 2:2.9), so `meet` scales it to the box's *height* and the
     screen runs off the bottom of the card while keeping its own left and
     right edges — and therefore its rounded top corners — inside it. `slice`
     was the first attempt and it does the opposite: fills the width, crops
     both sides, and the device stops reading as a device. */
  return (
    <svg viewBox="0 0 200 300" className="h-full w-full" aria-hidden preserveAspectRatio="xMidYMin meet">
      <defs>
        <clipPath id="pillar-exam-screen">
          <rect x="8" y="8" width="184" height="292" rx="18" />
        </clipPath>
      </defs>

      <rect x="8" y="8" width="184" height="292" rx="18" fill="#fff" />

      <g clipPath="url(#pillar-exam-screen)">
        {/* header: the mark on the left, the two round tools on the right */}
        <rect x="8" y="8" width="184" height="32" fill={wash} />
        <rect x="20" y="18" width="40" height="11" rx="5.5" fill="#fff" opacity="0.8" />
        <circle cx="158" cy="24" r="7" fill="#fff" opacity="0.8" />
        <circle cx="176" cy="24" r="7" fill="#fff" opacity="0.8" />

        {/* part banner */}
        <rect x="20" y="54" width="160" height="16" rx="3" fill={wash} opacity="0.5" />

        {/* the passage */}
        {[
          { y: 88, w: 152 },
          { y: 101, w: 136 },
          { y: 114, w: 148 },
          { y: 127, w: 120 },
          { y: 140, w: 88 },
        ].map((l) => (
          <rect key={l.y} x="20" y={l.y} width={l.w} height="7" rx="3.5" fill={wash} opacity="0.75" />
        ))}

        {/* two answer boxes — square, 1px ruled, as the real player draws
            them; the first one is answered */}
        <rect x="20" y="168" width="116" height="22" rx="2" fill="#fff" stroke={accent} strokeWidth="2" />
        <rect x="20" y="202" width="116" height="22" rx="2" fill="#fff" stroke={accent} strokeWidth="2" opacity="0.4" />
        <path
          className="pf-pop"
          d="M148 174l6 7 13-15"
          fill="none"
          stroke="var(--green)"
          strokeWidth="4.5"
          strokeLinecap="round"
          strokeLinejoin="round"
          style={{ transitionDelay: "420ms" }}
        />

        {/* the navigator, ticked cells and all */}
        <rect x="8" y="248" width="184" height="52" fill={wash} opacity="0.45" />
        {[0, 1, 2, 3, 4, 5, 6, 7].map((i) => (
          <rect
            key={i}
            className="pf-fade"
            x={20 + i * 21}
            y={266}
            width={15}
            height={15}
            rx={2}
            fill={i < 3 ? "var(--green)" : "#fff"}
            opacity={i < 3 ? 0.85 : 0.9}
            style={{ transitionDelay: `${300 + i * 60}ms` }}
          />
        ))}
      </g>

      <Spark x={186} y={76} r={5} fill={accent} opacity={0.5} />
      <Spark x={196} y={100} r={3} fill={accent} opacity={0.35} />
    </svg>
  );
}

/* 02 — three major cards dealt out like a hand, which is what choosing among
   85 of them looks like, and what `/majors` literally draws when the quiz
   hands back its matches. Sits above the headline number, in the slot the
   reference grid gives its browser chrome. */
function MajorArt({ wash, accent }: { wash: string; accent: string }) {
  const plates = [
    { x: 6, y: 22, rot: -9, delay: 120 },
    { x: 78, y: 10, rot: -1, delay: 240 },
    { x: 150, y: 20, rot: 8, delay: 360 },
  ];
  return (
    <svg viewBox="0 0 240 120" className="h-full w-full" aria-hidden preserveAspectRatio="xMidYMin meet">
      {plates.map((p, i) => (
        <g key={p.x} className="pf-pop" transform={`rotate(${p.rot} ${p.x + 42} ${p.y + 50})`} style={{ transitionDelay: `${p.delay}ms` }}>
          <rect x={p.x} y={p.y} width="84" height="100" rx="10" fill="#fff" stroke={wash} strokeWidth="2.5" />
          <rect x={p.x + 12} y={p.y + 16} width="42" height="7" rx="3.5" fill={wash} />
          <rect x={p.x + 12} y={p.y + 30} width="58" height="7" rx="3.5" fill={wash} opacity="0.6" />
          {/* the years-to-a-paycheck bar every major card carries */}
          <rect x={p.x + 12} y={p.y + 56} width="60" height="6" rx="3" fill={wash} opacity="0.45" />
          <rect
            x={p.x + 12}
            y={p.y + 56}
            width={[22, 40, 54][i]}
            height="6"
            rx="3"
            fill={i === 1 ? "var(--green)" : accent}
            opacity={i === 1 ? 0.9 : 0.55}
          />
          <rect x={p.x + 12} y={p.y + 74} width="30" height="7" rx="3.5" fill={wash} opacity="0.5" />
        </g>
      ))}
      <Spark x={228} y={16} r={4.5} fill={accent} opacity={0.5} />
    </svg>
  );
}

/* 03 — a dial of ticks with an approved document hanging from it: the
   admission track, which is a series of dated gates rather than a single
   decision. Mirrors the composition the reference grid uses for its
   third card, where a pendulum drops from an arc of ticks. */
function CountryArt({ wash, accent }: { wash: string; accent: string }) {
  const PIVOT_X = 110;
  const PIVOT_Y = 6;
  /* Every tick is struck along a ray from the same pivot the hanger drops
     from, which is what makes them read as one dial rather than as loose
     dashes: 17 of them over a ±64° sweep, close enough together that the eye
     joins them into an arc without a drawn arc to do it. An earlier pass had
     11 over ±72° with a connecting curve, and the curve — struck from a
     different centre than the ticks — crossed them at angles and read as a
     scribble. */
  const ticks = Array.from({ length: 17 }, (_, i) => {
    const a = (-64 + i * 8) * (Math.PI / 180);
    const inner = i % 4 === 0 ? 70 : 78;
    return {
      x1: PIVOT_X + Math.sin(a) * inner,
      y1: PIVOT_Y + Math.cos(a) * inner,
      x2: PIVOT_X + Math.sin(a) * 88,
      y2: PIVOT_Y + Math.cos(a) * 88,
      major: i % 4 === 0,
    };
  });

  return (
    <svg viewBox="0 0 220 156" className="h-full w-full" aria-hidden preserveAspectRatio="xMidYMin meet">
      {ticks.map((t, i) => (
        <line
          key={i}
          className="pf-fade"
          x1={t.x1}
          y1={t.y1}
          x2={t.x2}
          y2={t.y2}
          stroke={wash}
          strokeWidth={t.major ? 4 : 2.5}
          strokeLinecap="round"
          style={{ transitionDelay: `${120 + i * 28}ms` }}
        />
      ))}

      {/* the hanger */}
      <line x1={PIVOT_X} y1={PIVOT_Y + 4} x2={PIVOT_X} y2={78} stroke={wash} strokeWidth="3" strokeLinecap="round" />
      <circle cx={PIVOT_X} cy={PIVOT_Y + 4} r="5" fill={wash} />

      {/* the document, stamped */}
      <g className="pf-pop" style={{ transitionDelay: "560ms" }}>
        <rect x="84" y="78" width="52" height="64" rx="7" fill="#fff" stroke={wash} strokeWidth="3" />
        <rect x="95" y="90" width="30" height="6" rx="3" fill={wash} opacity="0.7" />
        <rect x="95" y="102" width="20" height="6" rx="3" fill={wash} opacity="0.5" />
        <path
          d="M97 122l7 8 15-17"
          fill="none"
          stroke="var(--green)"
          strokeWidth="5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </g>

      <Spark x={26} y={26} r={5} fill={accent} opacity={0.45} />
      <Spark x={198} y={40} r={3.5} fill={accent} opacity={0.35} />
    </svg>
  );
}

/* 04 — the route out of the quiz: a card at one end, a path with its dashed
   run, a briefcase and a rising chart at the other, running off the right
   edge of the wide card the way the reference grid runs its phones off the
   corner. */
function WorkArt({ wash, accent }: { wash: string; accent: string }) {
  const ROUTE = "M-6 168C60 168 78 96 152 96C226 96 236 42 330 42";
  return (
    <svg viewBox="0 0 380 200" className="h-full w-full" aria-hidden preserveAspectRatio="xMinYMax meet">
      <path d={ROUTE} fill="none" stroke={wash} strokeWidth="16" strokeLinecap="round" opacity="0.55" />
      <path
        className="pf-draw"
        d={ROUTE}
        pathLength={1}
        fill="none"
        stroke={accent}
        strokeWidth="3"
        strokeLinecap="round"
        opacity="0.55"
      />

      {/* the quiz card at the near end */}
      <g className="pf-pop" transform="rotate(-8 62 150)" style={{ transitionDelay: "160ms" }}>
        <rect x="22" y="112" width="80" height="76" rx="9" fill="#fff" stroke={wash} strokeWidth="2.5" />
        <rect x="34" y="126" width="42" height="7" rx="3.5" fill={wash} />
        <rect x="34" y="140" width="56" height="7" rx="3.5" fill={wash} opacity="0.6" />
        <circle cx="40" cy="166" r="6" fill="var(--green)" opacity="0.85" />
        <rect x="52" y="162" width="34" height="7" rx="3.5" fill={wash} opacity="0.5" />
      </g>

      {/* the rising bars behind the briefcase */}
      {[
        { x: 236, h: 34 },
        { x: 262, h: 56 },
        { x: 288, h: 82 },
      ].map((b, i) => (
        <rect
          key={b.x}
          className="pf-rise"
          x={b.x}
          y={188 - b.h}
          width="16"
          height={b.h}
          rx="4"
          fill={wash}
          opacity="0.75"
          style={{ transitionDelay: `${420 + i * 120}ms` }}
        />
      ))}

      {/* the briefcase */}
      <g className="pf-pop" style={{ transitionDelay: "760ms" }}>
        <path
          d="M296 118v-10a11 11 0 0 1 11-11h16a11 11 0 0 1 11 11v10"
          fill="none"
          stroke={accent}
          strokeWidth="4"
          strokeLinecap="round"
        />
        <rect x="272" y="118" width="86" height="60" rx="10" fill="#fff" stroke={wash} strokeWidth="3" />
        <rect x="303" y="140" width="24" height="14" rx="3" fill={accent} opacity="0.65" />
      </g>

      <Spark x={196} y={34} r={5} fill={accent} opacity={0.45} />
      <Spark x={214} y={58} r={3} fill={accent} opacity={0.3} />
    </svg>
  );
}

/* ══════════════════════════════════════════════════════════════════════════
   The four decisions
   ══════════════════════════════════════════════════════════════════════════ */

/**
 * `step`/`stepLabel` print as each card's eyebrow — "01 · Prepare" — so the
 * order of the journey is stated rather than left to the grid's own
 * geometry, which a phone's single-column stack cannot carry anyway.
 *
 * `caption` is the one line of copy a card gets, and it is where every
 * pinned count now lives: `landing-facts.test.ts` re-derives each of them
 * from the corpus it counts (the books directory, `ADMISSION_PACKAGES`,
 * `MAJORS`, `FIELDS`, the two quiz decks) and fails the build if a figure
 * here drifts. Retype one only against the data it names, never round one
 * for rhythm.
 *
 * `hero` is the headline number, and only card 02 has one. A page can shout
 * a figure exactly once before the shouting stops meaning anything; the
 * other three cards carry their counts inside their caption.
 */
type PillarSpec = {
  step: string;
  stepLabel: string;
  title: string;
  caption: string;
  hero?: string;
  tint: keyof typeof TINTS;
};

const PILLARS: PillarSpec[] = [
  {
    step: "01",
    stepLabel: "Prepare",
    title: "The exam, exactly",
    caption:
      "206 papers and 2,700+ drills on a rebuilt test-day screen — 4 skills marked against all four official criteria.",
    tint: "sky",
  },
  {
    step: "02",
    stepLabel: "Choose",
    title: "The subject the degree is in",
    hero: "85 majors",
    caption:
      "Ranked by years to a paycheck across 10 clusters, then 12–28 adaptive questions narrow it to 6 best matches.",
    tint: "coral",
  },
  {
    step: "03",
    stepLabel: "Apply",
    title: "The country, and the way in",
    caption:
      "Real fees, real deadlines and a mentor for 29 countries — and 7 of the 29 aren’t gated on IELTS.",
    tint: "sage",
  },
  {
    step: "04",
    stepLabel: "Work",
    title: "The job the degree is for",
    caption:
      "A 28-card quiz, done in as few as 22, matched across 55 fields and 800+ jobs.",
    tint: "lilac",
  },
];

/* ══════════════════════════════════════════════════════════════════════════
   Card parts

   Four compositions share these atoms rather than one `<PillarCard>` taking
   a `layout` prop: the slots differ in what goes above what, and a single
   component reordering itself through three booleans is harder to read than
   four short JSX blocks that each say plainly what they draw.
   ══════════════════════════════════════════════════════════════════════════ */

function Card({
  p,
  className = "",
  children,
}: {
  p: PillarSpec;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <article
      className={`pillar-stage-in relative isolate flex flex-col overflow-hidden rounded-[24px] p-6 transition-[transform,box-shadow] duration-300 hover:-translate-y-0.5 sm:p-7 ${TINTS[p.tint].bg} ${TINTS[p.tint].slab} ${className}`}
    >
      {children}
    </article>
  );
}

function Eyebrow({ p }: { p: PillarSpec }) {
  return (
    <span className="block text-[10px] font-bold uppercase tracking-[0.16em] text-neutral-500">
      {p.step} · {p.stepLabel}
    </span>
  );
}

/* h3, not h2: the section heading above is this grid's h2, so a card title at
   the same level would tell a screen reader the page has four peers here
   rather than one section with four cards. */
function Title({ children }: { children: React.ReactNode }) {
  return (
    <h3 className="mt-1.5 max-w-[19ch] text-[clamp(1.15rem,2.1vw,1.4rem)] font-medium leading-[1.2] tracking-[-0.015em] text-neutral-950">
      {children}
    </h3>
  );
}

function Caption({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return <p className={`mt-2 text-[12.5px] leading-[1.55] text-neutral-600 ${className}`}>{children}</p>;
}

/**
 * The headline number, split into figure and noun at the first space.
 *
 * The split happens here rather than in the data because the data has to
 * keep the two adjacent — `landing-facts.test.ts` scans this file's source
 * for "85 majors" as one string, and a hero written as two fields would read
 * as two unrelated literals to the guard that checks the major count.
 */
function Hero({ text }: { text: string }) {
  const [figure, ...rest] = text.split(" ");
  return (
    <p className="mt-2 flex items-baseline gap-1.5">
      <span className="text-[clamp(2.1rem,4.6vw,2.9rem)] font-semibold leading-none tracking-[-0.03em] text-neutral-950">
        {figure}
      </span>
      <span className="text-[15px] font-medium text-neutral-700">{rest.join(" ")}</span>
    </p>
  );
}

/** The absolutely-positioned box every illustration is drawn into. */
function Art({ className, children }: { className: string; children: React.ReactNode }) {
  return <div className={`pointer-events-none absolute select-none ${className}`}>{children}</div>;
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
 * The bento. CSS Grid's default auto-flow fills cards in DOM order, left to
 * right, top to bottom, skipping cells a span has already claimed, which is
 * all this shape needs:
 *
 *   [ 01 exam   ] [ 02 choose ] [ 03 apply ]
 *   [ (rows 1-2)] [   04 work (2 columns)  ]
 *
 * At `sm` there are two columns and the same two spans still land somewhere
 * sane; below that it is one column and every span is off, so the four cards
 * stack in journey order.
 */
function PillarGrid() {
  const [exam, major, country, work] = PILLARS;

  return (
    <div className="mx-auto mt-10 grid max-w-5xl grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {/* 01 — title on top, the screen filling everything under it. */}
      <Card p={exam} className="min-h-[420px] lg:row-span-2 lg:min-h-[520px]">
        <Eyebrow p={exam} />
        <Title>{exam.title}</Title>
        <Caption className="max-w-[34ch]">{exam.caption}</Caption>
        <Art className="inset-x-6 -bottom-12 top-[172px] sm:top-[186px]">
          <ExamArt wash={TINTS[exam.tint].wash} accent={TINTS[exam.tint].accent} />
        </Art>
      </Card>

      {/* 02 — picture first, then the one number this page shouts. */}
      <Card p={major} className="min-h-[300px]">
        <Eyebrow p={major} />
        <Art className="inset-x-6 top-9 h-[124px]">
          <MajorArt wash={TINTS[major.tint].wash} accent={TINTS[major.tint].accent} />
        </Art>
        <div className="mt-auto pt-[132px]">
          <Hero text={major.hero!} />
          <p className="mt-1 text-[13px] font-medium text-neutral-800">{major.title}</p>
          <Caption className="mt-1">{major.caption}</Caption>
        </div>
      </Card>

      {/* 03 — picture first, title under it. */}
      <Card p={country} className="min-h-[300px]">
        <Eyebrow p={country} />
        <Art className="inset-x-4 top-8 h-[150px]">
          <CountryArt wash={TINTS[country.tint].wash} accent={TINTS[country.tint].accent} />
        </Art>
        <div className="mt-auto pt-[150px]">
          <Title>{country.title}</Title>
          <Caption>{country.caption}</Caption>
        </div>
      </Card>

      {/* 04 — copy left, route running off the right edge. */}
      <Card p={work} className="min-h-[260px] sm:col-span-2">
        <Eyebrow p={work} />
        <Title>{work.title}</Title>
        <Caption className="max-w-[38ch]">{work.caption}</Caption>
        <Art className="-bottom-2 -right-4 h-[210px] w-[70%] sm:w-[62%]">
          <WorkArt wash={TINTS[work.tint].wash} accent={TINTS[work.tint].accent} />
        </Art>
      </Card>
    </div>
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

        <PillarGrid />
      </div>
    </section>
  );
}
