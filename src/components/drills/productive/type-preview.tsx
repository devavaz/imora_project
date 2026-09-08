/**
 * The Task 1 type cards' chart previews.
 *
 * The hub's Task 1 tab promises "every Task 1 visual, one at a time", and
 * until now said it only in words: seven cards carrying seven near-identical
 * Phosphor glyphs. A miniature of the thing the drill actually deals is the
 * one change that makes the grid readable at a glance.
 *
 * Three decisions worth keeping:
 *
 * **These are archetypes, not the real sets.** The live specs sit in
 * `task-content.ts` — 64KB carrying every exercise, option, answer and
 * explanation for both tasks — and the hub is a client component, so reaching
 * into it for a thumbnail would ship all of that to the browser (the mistake
 * `pools.ts` and `packages.tsx` are documented for elsewhere). There is a
 * product reason too: `bar-chart` has four sets and the reel deals one at
 * random, so a card drawn from set #1 would promise a chart the drill may not
 * deal.
 *
 * **They are not `VisualView` shrunk down.** That renders axis ticks,
 * gridlines, a legend and a caption sized for a 34vh pane; at 88px those
 * collapse into grey noise. Everything here is drawn axis-free, and each
 * archetype carries the one feature its drill asks about — the line graph's
 * crossover, the map's new blocks, the table's one row worth reporting.
 *
 * **They follow the theme, unlike the in-run visual.** `VisualView` is
 * deliberately white-paper Arial because that is what the test looks like. A
 * card thumbnail is chrome, not paper, and a white panel in a dark card is a
 * bright hole — so the ink here is a token that flips.
 */

const BOX = "0 0 200 76";

/** Baseline every archetype that has one shares, so the seven align optically. */
const FLOOR = 66;

const INK = "var(--pv-ink)";
const ACCENT = "var(--pv-accent)";
const SOFT = "var(--pv-soft)";
/** Between the two: a real element that is neither the subject nor the ground. */
const MID = "var(--pv-mid)";

/**
 * The palette, carried on the drawing itself rather than on whatever frames
 * it.
 *
 * It began on the card banner, which was enough while the card was the only
 * caller. The landing page and the sign-in screen draw the same archetypes on
 * their own grounds, and a drawing whose colours live on someone else's
 * wrapper renders as seven invisible shapes the first time it is reused.
 */
const PALETTE =
  "[--pv-ink:#2a3a55] [--pv-accent:#6db802] [--pv-mid:#a9b6ca] [--pv-soft:#dfe3ec] [--pv-ground:#ffffff] " +
  "dark:[--pv-ink:#93a7c9] dark:[--pv-accent:#7ecc10] dark:[--pv-mid:#55617a] dark:[--pv-soft:#333a4a] dark:[--pv-ground:#1c1c26]";

function Art({ children }: { children: React.ReactNode }) {
  return (
    <svg
      viewBox={BOX}
      preserveAspectRatio="xMidYMid meet"
      aria-hidden="true"
      focusable="false"
      className={`h-full w-auto max-w-full ${PALETTE}`}
    >
      {children}
    </svg>
  );
}

/**
 * The axis rule, drawn to the span of the data above it.
 *
 * Length is a parameter rather than the full 200 because a rule that runs
 * past the last mark stops reading as an axis and starts reading as a stray
 * line someone forgot to delete.
 */
function Floor({ from = 10, to = 190 }: { from?: number; to?: number }) {
  return <line x1={from} y1={FLOOR} x2={to} y2={FLOOR} stroke={SOFT} strokeWidth={2} strokeLinecap="round" />;
}

/** Four categories, two series — the shape the overview has to group. */
function BarArt() {
  const pairs: [number, number][] = [
    [52, 34],
    [24, 30],
    [17, 44],
    [10, 24],
  ];
  return (
    <Art>
      <Floor from={14} to={186} />
      {pairs.map(([a, b], i) => {
        const x = 16 + i * 46;
        return (
          <g key={x}>
            <rect x={x} y={FLOOR - a} width={15} height={a} rx={2} fill={INK} />
            <rect x={x + 17} y={FLOOR - b} width={15} height={b} rx={2} fill={ACCENT} />
          </g>
        );
      })}
    </Art>
  );
}

/** Two lines and the crossover, which is the sentence the drill wants. */
function LineArt() {
  const fall = "14,20 57,28 100,42 143,52 186,58";
  const rise = "14,58 57,52 100,42 143,26 186,16";
  const stroke = { fill: "none", strokeWidth: 3.5, strokeLinecap: "round", strokeLinejoin: "round" } as const;
  return (
    <Art>
      <Floor from={14} to={186} />
      <polyline points={fall} stroke={INK} {...stroke} />
      <polyline points={rise} stroke={ACCENT} {...stroke} />
      <circle cx={100} cy={42} r={5.5} fill="var(--pv-ground)" stroke={INK} strokeWidth={3} />
    </Art>
  );
}

/** Three slices: about a half, about a third, the rest. */
function PieArt() {
  const cx = 100;
  const cy = 38;
  const r = 30;
  const parts: { frac: number; fill: string }[] = [
    { frac: 0.46, fill: INK },
    { frac: 0.32, fill: ACCENT },
    { frac: 0.22, fill: SOFT },
  ];
  let a0 = -Math.PI / 2;
  const paths = parts.map((p) => {
    const a1 = a0 + p.frac * Math.PI * 2;
    const large = a1 - a0 > Math.PI ? 1 : 0;
    const x0 = cx + r * Math.cos(a0);
    const y0 = cy + r * Math.sin(a0);
    const x1 = cx + r * Math.cos(a1);
    const y1 = cy + r * Math.sin(a1);
    a0 = a1;
    return {
      key: p.fill + p.frac,
      d: `M${cx},${cy} L${x0.toFixed(2)},${y0.toFixed(2)} A${r},${r} 0 ${large} 1 ${x1.toFixed(2)},${y1.toFixed(2)} Z`,
      fill: p.fill,
    };
  });
  return (
    <Art>
      {paths.map((p) => (
        <path key={p.key} d={p.d} fill={p.fill} stroke="var(--pv-ground)" strokeWidth={2} />
      ))}
    </Art>
  );
}

/** A grid of numbers with the one row worth reporting picked out. */
function TableArt() {
  return (
    <Art>
      <rect x={20} y={12} width={160} height={12} rx={3} fill={INK} />
      {[0, 1, 2].map((row) =>
        [0, 1, 2, 3].map((col) => (
          <rect
            key={`${row}-${col}`}
            x={20 + col * 41}
            y={30 + row * 13}
            width={37}
            height={10}
            rx={2}
            fill={row === 1 ? ACCENT : SOFT}
          />
        )),
      )}
    </Art>
  );
}

/** Three stages: the first and the last are the two a passive paragraph names. */
function ProcessArt() {
  const xs = [14, 78, 142];
  // The middle stage takes a mid tone, not the neutral: filled with `SOFT` it
  // read as an empty slot the diagram was still waiting for rather than as a
  // stage between the two the drill asks you to name.
  const fills = [INK, MID, ACCENT];
  return (
    <Art>
      {xs.map((x, i) => (
        <rect key={x} x={x} y={25} width={44} height={26} rx={7} fill={fills[i]} />
      ))}
      {[58, 122].map((x) => (
        <g key={x} stroke={INK} strokeWidth={3} strokeLinecap="round" strokeLinejoin="round" fill="none">
          <line x1={x + 1} y1={38} x2={x + 15} y2={38} />
          <polyline points={`${x + 10},33 ${x + 16},38 ${x + 10},43`} />
        </g>
      ))}
    </Art>
  );
}

/** Before and after. What is new is what the report is about, so it is green. */
function MapArt() {
  const panel = (ox: number, blocks: [number, number, number, number, string][]) => (
    <g key={ox}>
      <rect x={ox} y={9} width={86} height={58} rx={7} fill="none" stroke={SOFT} strokeWidth={2} />
      {blocks.map(([bx, by, bw, bh, fill]) => (
        <rect key={`${ox}-${bx}-${by}`} x={ox + bx} y={by} width={bw} height={bh} rx={2.5} fill={fill} />
      ))}
    </g>
  );
  return (
    <Art>
      {panel(6, [
        [12, 22, 28, 18, INK],
        [46, 42, 26, 16, INK],
      ])}
      <line x1={100} y1={12} x2={100} y2={64} stroke={SOFT} strokeWidth={2} strokeDasharray="4 5" strokeLinecap="round" />
      {panel(108, [
        [12, 22, 28, 18, INK],
        [46, 42, 26, 16, ACCENT],
        [12, 46, 26, 12, ACCENT],
      ])}
    </Art>
  );
}

/** Two charts, one report — the pairing is the whole point of the type. */
function MixedArt() {
  const bars: [number, number, string][] = [
    [18, 34, INK],
    [44, 20, ACCENT],
    [70, 44, INK],
  ];
  const cx = 148;
  const cy = 38;
  const r = 28;
  const end = -Math.PI / 2 + 0.42 * Math.PI * 2;
  return (
    <Art>
      <line x1="12" y1={FLOOR} x2="96" y2={FLOOR} stroke={SOFT} strokeWidth={2} strokeLinecap="round" />
      {bars.map(([x, h, fill]) => (
        <rect key={x} x={x} y={FLOOR - h} width={20} height={h} rx={2} fill={fill} />
      ))}
      <circle cx={cx} cy={cy} r={r} fill={SOFT} />
      <path
        d={`M${cx},${cy} L${cx},${cy - r} A${r},${r} 0 ${end + Math.PI / 2 > Math.PI ? 1 : 0} 1 ${(cx + r * Math.cos(end)).toFixed(2)},${(cy + r * Math.sin(end)).toFixed(2)} Z`}
        fill={ACCENT}
      />
    </Art>
  );
}

/* ────────────────────────────────────────────────────────────────────────────
 * Task 2: written pages, in a vocabulary the charts do not share.
 *
 * Two constraints pull against each other here, and both are real.
 *
 * **It must not look like a chart.** Drawn once in the charts' own language —
 * solid filled bars, an axis — "Advantages & disadvantages" read as a
 * diverging bar chart and "Two-part" as a stacked one. That is precisely the
 * wrong signal on the one tab whose defining feature is that there is no
 * visual: Task 2 prints a question and asks for prose. So these are drawn as
 * *text* — thin rules, a ragged edge, paragraphs separated by space — a page
 * of writing rather than a diagram of one.
 *
 * **It must not be five identical pages.** A literal miniature of the printed
 * prompt is the same grey block five times over, and a grid that says nothing
 * is worse than the five distinct glyphs it replaced.
 *
 * What resolves them is that each type already states its own paragraph plan
 * in its `improve` line — "Paragraph 2 is view A, paragraph 3 is view B, and
 * your opinion is in both the intro and the conclusion". So the page is
 * real prose, and the *accent falls where that type's argument lives*: the
 * repeated thesis line, the two differently-toned bodies, the side given three
 * lines against one, the problem-then-solution pairing, the marked answers.
 * Colour and box are shared with the charts; the drawing vocabulary is not.
 * ────────────────────────────────────────────────────────────────────────── */

/* ── The page ────────────────────────────────────────────────────────────── */

/** A written line: thin, rounded, ragged at the end of a paragraph. */
interface Line {
  w: number;
  fill: string;
}

/** Line widths, so a page's rag is composed rather than arbitrary. */
const FULL = 148;
const LONG = 132;
const MID_W = 112;
const SHORT = 88;

const TEXT_X = 28;
const LINE_H = 4;
const LINE_STEP = 7;
const PARA_GAP = 7;

/**
 * A page of prose, centred in the box.
 *
 * `markers` numbers the paragraphs that carry a margin mark — used only where
 * the type's structure is "this paragraph answers that question".
 */
function Page({ paras, markers = [] }: { paras: Line[][]; markers?: number[] }) {
  const heights = paras.map((p) => (p.length - 1) * LINE_STEP + LINE_H);
  const total = heights.reduce((a, b) => a + b, 0) + PARA_GAP * (paras.length - 1);
  let y = (76 - total) / 2;
  const out: React.ReactElement[] = [];
  paras.forEach((para, pi) => {
    const top = y;
    if (markers.includes(pi)) {
      out.push(<rect key={`m${pi}`} x={14} y={top} width={7} height={7} rx={2} fill={ACCENT} />);
    }
    para.forEach((line, li) => {
      out.push(
        <rect
          key={`${pi}-${li}`}
          x={TEXT_X}
          y={top + li * LINE_STEP}
          width={line.w}
          height={LINE_H}
          rx={2}
          fill={line.fill}
        />,
      );
    });
    y += heights[pi] + PARA_GAP;
  });
  return <>{out}</>;
}

const soft = (w: number): Line => ({ w, fill: SOFT });
const ink = (w: number): Line => ({ w, fill: INK });
const mid = (w: number): Line => ({ w, fill: MID });
const lead = (w: number): Line => ({ w, fill: ACCENT });

/** One position, stated in the introduction and still there at the end. */
function OpinionArt() {
  return (
    <Art>
      <Page
        paras={[
          [lead(FULL), soft(MID_W)],
          [soft(FULL), soft(LONG)],
          [soft(FULL), soft(MID_W)],
          [lead(FULL), soft(SHORT)],
        ]}
      />
    </Art>
  );
}

/** Two views, visibly two, with your own opinion opening and closing. */
function DiscussionArt() {
  return (
    <Art>
      <Page
        paras={[
          [lead(FULL), soft(MID_W)],
          [ink(FULL), ink(LONG)],
          [mid(FULL), mid(MID_W)],
          [lead(FULL), soft(SHORT)],
        ]}
      />
    </Art>
  );
}

/** Outweigh means weigh: one side is given the room, the other is not. */
function AdvantagesArt() {
  return (
    <Art>
      <Page
        paras={[
          [soft(FULL), soft(MID_W)],
          [lead(FULL), ink(LONG), ink(MID_W)],
          [mid(FULL)],
          [soft(FULL), soft(SHORT)],
        ]}
      />
    </Art>
  );
}

/** One problem, its solution, in the same paragraph. Twice. */
function ProblemSolutionArt() {
  return (
    <Art>
      <Page
        paras={[
          [soft(FULL), soft(MID_W)],
          [ink(FULL), lead(LONG)],
          [ink(FULL), lead(MID_W)],
          [soft(FULL), soft(SHORT)],
        ]}
      />
    </Art>
  );
}

/** Two questions, two paragraphs, each one marked as answering its own. */
function TwoPartArt() {
  return (
    <Art>
      <Page
        markers={[1, 2]}
        paras={[
          [soft(FULL), soft(MID_W)],
          [ink(FULL), soft(LONG)],
          [ink(FULL), soft(MID_W)],
          [soft(FULL), soft(SHORT)],
        ]}
      />
    </Art>
  );
}

const ART: Record<string, () => React.ReactElement> = {
  // Task 1 — the visual the paper prints.
  "bar-chart": BarArt,
  "line-graph": LineArt,
  "pie-chart": PieArt,
  table: TableArt,
  process: ProcessArt,
  map: MapArt,
  mixed: MixedArt,
  // Task 2 — the essay the question demands.
  opinion: OpinionArt,
  discussion: DiscussionArt,
  advantages: AdvantagesArt,
  "problem-solution": ProblemSolutionArt,
  "two-part": TwoPartArt,
};

/**
 * Whether this type has a preview at all.
 *
 * True for both task tabs; false for the skill drills, which isolate a *move*
 * (paraphrase, cohesion, the examiner's eye) rather than a question type, and
 * so have no one shape to draw. Those keep the glyph.
 */
export function hasTypePreview(slug: string): boolean {
  return slug in ART;
}

/**
 * One archetype on its own, at whatever size its container gives it.
 *
 * The drill card wraps this in a banner; the landing page and the sign-in
 * screen frame it their own way. Sized by height (`h-full w-auto`), so a
 * caller sets the box and the drawing fits it.
 */
export function TypeArt({ slug }: { slug: string }) {
  const Drawing = ART[slug];
  return Drawing ? <Drawing /> : null;
}

/** The Task 1 types, in the order the hub lists them. */
export const TASK1_PREVIEWS = ["bar-chart", "line-graph", "pie-chart", "table", "process", "map", "mixed"] as const;

/** The Task 2 types, likewise. */
export const TASK2_PREVIEWS = ["opinion", "discussion", "advantages", "problem-solution", "two-part"] as const;

/**
 * The banner that sits across the top of a type card.
 *
 * Decorative: the card's own heading already names the type, so a screen
 * reader gains nothing from a second description and loses a beat to it.
 */
export function TypePreview({ slug }: { slug: string }) {
  const Drawing = ART[slug];
  if (!Drawing) return null;
  return (
    <PreviewBanner>
      <Drawing />
    </PreviewBanner>
  );
}

/**
 * The banner itself, without an archetype in it.
 *
 * Exported because the Speaking hub draws its own six archetypes
 * (`speaking-preview.tsx`) and has to frame them identically — the two grids
 * sit one click apart under the same "Drills" heading, and a banner whose
 * height, gradient or hover scale differed by a hair would read as two
 * products. The frame lives here, with the file that first needed it, rather
 * than in a third module holding twelve lines.
 */
export function PreviewBanner({ children }: { children: React.ReactNode }) {
  return (
    // Symmetric padding, because nothing shares the banner. This briefly had a
    // 96px right inset reserving a corner for the grade badge — at three
    // columns the banner is ~260px and the badge ~95px, so a centred drawing
    // could not clear it at any size worth drawing, and the table's header and
    // the map's second panel ran underneath it. Removing a pill that read
    // "Instant check" identically on all twelve type cards was the better fix:
    // the drawing gets the full width and the composition needs no compromise.
    <div
      className={[
        "relative flex h-[88px] items-center justify-center overflow-hidden px-5 py-3",
        "border-b border-border/40 bg-gradient-to-b from-surface/70 to-card",
      ].join(" ")}
    >
      <div className="h-full w-full transition-transform duration-300 ease-out group-hover:scale-[1.04] motion-reduce:transform-none motion-reduce:transition-none flex items-center justify-center">
        {children}
      </div>
    </div>
  );
}
