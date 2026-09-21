/**
 * The other Task 1 visuals, drawn from specs like the charts are.
 *
 * Pie, table, process and map, plus "mixed" (two charts side by side). All
 * black-on-white and Arial, because that is what the paper looks like, and
 * all generated so that a future pipeline can ship a fresh one per set and
 * derive the exercise key from the same data the drawing came from.
 */

import type { ChartSpec } from "@/data/drills/productive/content";
import { ChartSvg, isRoundForm, SERIES_COLOURS } from "./chart-svg";
import { ProcessSvg, wrapStep } from "./process-svg";

/**
 * Where a drawing's numbers came from.
 *
 * Reading the 125 real Task 1 prompts in `src/data/cambridge/books/**` settles
 * a question nobody states outright: a macro topic in a real paper is a real
 * published statistic. "The percentage of households in owned and rented
 * accommodation in England and Wales between 1918 and 2011" is the census
 * tenure series; water use by world region is FAO; four Asian countries
 * urbanising with projections to 2040 is UN World Urbanization Prospects.
 * Cambridge selects and rounds — it does not invent.
 *
 * So the drills' macro charts are real too, and this is the receipt. It is
 * filled from `task1-figures.json`, which `scripts/writing/fetch-task1-figures.mjs`
 * writes straight from the publisher's API, and `task1-figures.test.ts` fails
 * if a figure printed on a chart is not in it.
 *
 * **The caption is drawn outside the white frame, not on it.** The paper is a
 * reconstruction of what the candidate meets on test day, and the real paper
 * prints no source line — putting one inside the frame would make the drill
 * less like the exam in order to look more trustworthy. Outside, it is app
 * chrome, which is what it is.
 *
 * `figureId` keys into `task1-figures.json`. A visual whose numbers are a
 * deliberate fiction — every map in the corpus is a town that does not exist,
 * and so is every museum and library — carries no source at all rather than a
 * vague one.
 */
export interface VisualSource {
  /** Who published it: "World Bank", "FAO", "Britannica". */
  publisher: string;
  /** The series or page, named the way the publisher names it. */
  series: string;
  /** The key in `task1-figures.json`, when the figures were fetched. */
  figureId?: string;
  /** Indicator code, article slug — whatever makes the citation exact. */
  ref?: string;
  url?: string;
}

export interface TableSpec {
  kind: "table";
  title: string;
  columns: string[];
  rows: (string | number)[][];
  source?: VisualSource;
}

/**
 * The seven shapes a Task 1 process diagram is actually printed in.
 *
 * Not decoration. Each one needs language the others do not — a ring needs
 * "at which point the cycle begins again", a branch needs "part of the
 * mixture is diverted while the remainder …", a merge needs "X, Y and Z are
 * combined" — and a candidate who has only ever practised on a straight chain
 * writes the wrong final sentence. `process-layouts.test.ts` caps how much of
 * the corpus any one shape may take, for exactly that reason.
 */
export type ProcessLayout =
  /** One row, left to right. The commonest shape on the paper. */
  | "linear"
  /** Four across, then back the other way. The default for a long process. */
  | "snake"
  /** One column, top to bottom, with room for a clause per stage. */
  | "vertical"
  /** A ring: the last stage feeds the first. Every life cycle is one. */
  | "cycle"
  /** A stem that splits into two named outputs. */
  | "branch"
  /** Several ingredients converging on one chain. */
  | "merge"
  /** Two related diagrams side by side, both to be covered by one overview. */
  | "panels";

export interface ProcessSpec {
  kind: "process";
  title: string;
  /**
   * The stages. For `merge` this is the chain *after* the inputs converge;
   * for `branch` it is the stem before the split; for `panels` it is the
   * left-hand panel.
   */
  steps: string[];
  /** Defaults to `snake`, or to `cycle` when the legacy `cycle` flag is set. */
  layout?: ProcessLayout;
  /**
   * The last stage feeds the first — a life cycle rather than a production
   * line. Kept because sets already carry it; `layout: "cycle"` is the same
   * thing said properly. The distinction is not decorative: Cambridge sets
   * cyclical diagrams (the salmon in Cambridge 10, the silkworm in Cambridge
   * 6) and they need language a linear process never does.
   */
  cycle?: boolean;
  /** `cycle` only: what sits in the middle of the ring. */
  centre?: string;
  /** `branch` only: the outputs the stem splits into, each with its own label. */
  arms?: { label: string; steps: string[] }[];
  /** `merge` only: the ingredients feeding stage 1. Drawn unnumbered — an input is not a stage. */
  inputs?: string[];
  /** `panels` only: the right-hand panel's stages. */
  second?: string[];
  /** `panels` only: the heading over each panel. */
  panelLabels?: [string, string];
  /** `panels` only: how each panel is drawn. Defaults to two verticals. */
  panelLayouts?: [ProcessLayout, ProcessLayout];
  source?: VisualSource;
}

export interface MapItem {
  label: string;
  x: number;
  y: number;
  w: number;
  h: number;
  fill?: "building" | "green" | "water" | "road";
}

export interface MapSpec {
  kind: "map";
  title: string;
  before: { year: string; items: MapItem[] };
  after: { year: string; items: MapItem[] };
  source?: VisualSource;
}

export interface MixedSpec {
  kind: "mixed";
  title: string;
  charts: ChartSpec[];
  source?: VisualSource;
}

/**
 * A Task 2 question, printed the way the paper prints it.
 *
 * The charts above are black-on-white Arial because that is what the test
 * looks like, and the same argument holds for a question: a candidate has
 * read "Write about the following topic:" a hundred times, and the drill
 * should look like the hundred-and-first, not like an app card quoting it.
 * `rubric` picks the surrounding lines — the Task 2 rubric by default, or
 * none for a bare statement a paraphrase drill hands over as its source.
 */
export interface PromptSpec {
  kind: "prompt";
  text: string;
  rubric?: "task2" | "source";
}

export type Visual =
  | { kind: "chart"; title: string; chart: ChartSpec; source?: VisualSource }
  | TableSpec
  | ProcessSpec
  | MapSpec
  | MixedSpec
  | PromptSpec;

const ARIAL = { fontFamily: "Arial, Helvetica, sans-serif" } as const;

/**
 * The white paper the drawings sit on.
 *
 * It fills the width it is given and the drawings fill it. It briefly
 * shrink-wrapped to the chart instead, which looked right in a screenshot and
 * was wrong: an `<svg>` sized `w-full` inside a shrink-to-fit parent has no
 * width to resolve against, so it falls back to the replaced-element default
 * of 300x150 — a chart a quarter of the width of the board it sits in,
 * whatever the screen. The height cap alone keeps it inside the viewport.
 */
function Frame({
  title,
  wide = false,
  children,
}: {
  title: string;
  /**
   * A frame holding two drawings side by side, or a table of columns, needs
   * the width the single-chart frame gives up.
   *
   * The narrow frame is sized to the height ceiling (`.drill-visual`): one
   * chart is 2.1:1, so anything wider than `ceiling x 2.1` only adds white
   * inside the border. A "mixed" pair splits that width in two before it
   * draws anything, and at `max-w-xl` each half rendered its tick labels at
   * about 7px — which is not a smaller chart, it is a picture of one.
   */
  wide?: boolean;
  children: React.ReactNode;
}) {
  return (
    <div
      className={`drill-frame mx-auto w-full rounded-xl border border-border/70 bg-white text-black ${wide ? "max-w-3xl" : "max-w-xl"}`}
      style={ARIAL}
    >
      <p className="mb-1.5 text-center text-[13px] font-semibold leading-snug">{title}</p>
      {children}
    </div>
  );
}

/**
 * A pie, or the same pie with its middle cut out.
 *
 * The hole is not decoration. A pie chart's one real weakness as a Task 1
 * stimulus is that it shows shares and hides the whole they are shares *of*,
 * and a candidate who writes "housing spending rose" about two pies for two
 * years has read a change in proportion as a change in amount — the single
 * commonest misreading of the type. A donut prints that missing whole in the
 * hole ("4,800 students"), so the drill can ask the question both ways: what
 * the shares say, and what they cannot.
 */
export function PieSvg({ spec }: { spec: ChartSpec }) {
  const donut = spec.kind === "donut";
  const series = spec.series[0]!;
  const total = series.values.reduce((a, b) => a + b, 0);
  const R = 90;
  /** The hole. Wide enough for a figure, narrow enough to leave a readable ring. */
  const inner = donut ? 50 : 0;
  const cx = 110;
  const cy = 110;
  // Cumulative start angles, computed up front so the map below is pure.
  const starts = series.values.reduce<number[]>((acc, v) => [...acc, acc[acc.length - 1]! + (v / total) * Math.PI * 2], [-Math.PI / 2]);
  const slices = series.values.map((v, i) => {
    const a0 = starts[i]!;
    const a1 = starts[i + 1]!;
    const large = a1 - a0 > Math.PI ? 1 : 0;
    const x0 = cx + R * Math.cos(a0);
    const y0 = cy + R * Math.sin(a0);
    const x1 = cx + R * Math.cos(a1);
    const y1 = cy + R * Math.sin(a1);
    const mid = (a0 + a1) / 2;
    // The label sits on the mid-radius of whatever band the slice occupies:
    // 62% of the way out on a pie, halfway across the ring on a donut, where
    // 62% would put it on the inner edge.
    const at = donut ? (R + inner) / 2 : R * 0.62;
    return {
      d: donut
        ? `M${x0},${y0} A${R},${R} 0 ${large} 1 ${x1},${y1} L${cx + inner * Math.cos(a1)},${cy + inner * Math.sin(a1)} A${inner},${inner} 0 ${large} 0 ${cx + inner * Math.cos(a0)},${cy + inner * Math.sin(a0)} Z`
        : `M${cx},${cy} L${x0},${y0} A${R},${R} 0 ${large} 1 ${x1},${y1} Z`,
      lx: cx + at * Math.cos(mid),
      ly: cy + at * Math.sin(mid),
      pct: Math.round((v / total) * 100),
      name: spec.categories[i]!,
      colour: SERIES_COLOURS[i % SERIES_COLOURS.length]!,
    };
  });
  // Centre the legend block vertically, so three slices are not stacked in the
  // top corner of a box sized for six.
  const legendTop = Math.max(16, 110 - (slices.length * 22) / 2);
  return (
    <svg viewBox="0 0 400 220" role="img" aria-label={spec.title} className="mx-auto h-auto drill-visual w-full" style={ARIAL}>
      {slices.map((s) => (
        <g key={s.name}>
          <path d={s.d} fill={s.colour} stroke="#fff" strokeWidth={1.5} />
          {/* A sliver has no room for a label, and three slivers side by side
              print their figures on top of one another — which is what a
              six-source energy pie looks like. Below 8% the figure moves to
              the legend, where every slice carries its percentage anyway, so
              nothing is lost and the small ones become readable. */}
          {s.pct >= 8 && (
            <text x={s.lx} y={s.ly + 4} textAnchor="middle" fontSize={11} fill="#fff" fontWeight={700}>
              {s.pct}%
            </text>
          )}
        </g>
      ))}
      {/* What the shares are shares of — the one number the form cannot draw. */}
      {donut && spec.centre && (
        <>
          <text x={cx} y={cy - 1} textAnchor="middle" fontSize={15} fontWeight={700} fill="#25344c">
            {spec.centre.split(" ")[0]}
          </text>
          <text x={cx} y={cy + 14} textAnchor="middle" fontSize={10} fill="#555">
            {spec.centre.split(" ").slice(1).join(" ")}
          </text>
        </>
      )}
      {slices.map((s, i) => (
        <g key={`l-${s.name}`}>
          <rect x={240} y={legendTop + i * 22} width={12} height={12} fill={s.colour} rx={2} />
          <text x={258} y={legendTop + 10 + i * 22} fontSize={12} fill="#333">
            {s.name} — {s.pct}%
          </text>
        </g>
      ))}
    </svg>
  );
}

export function TableView({ spec }: { spec: TableSpec }) {
  return (
    <table className="mx-auto w-full max-w-lg border-collapse text-[13px]">
      <thead>
        <tr>
          {spec.columns.map((c, i) => (
            <th key={c} className={`border border-black/60 bg-neutral-100 px-2 py-1.5 font-bold ${i === 0 ? "text-left" : "text-right"}`}>
              {c}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {spec.rows.map((r, ri) => (
          <tr key={ri}>
            {r.map((cell, ci) => (
              <td key={ci} className={`border border-black/60 px-2 py-1.5 tabular-nums ${ci === 0 ? "text-left font-semibold" : "text-right"}`}>
                {cell}
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

const MAP_FILL = { building: "#d9d4c7", green: "#cfe6b8", water: "#bcd9f0", road: "#9a9a9a" } as const;

/**
 * How many characters of the 7.5px label fit across a box this wide.
 *
 * Arial at 7.5px averages about 4.2 units per character in this 200-unit
 * viewBox. Without this, "Multi-storey car park" is 88 units of text in a
 * 58-unit box: it runs out through its own walls and across whatever is
 * beside it, which on a before/after pair is usually the feature the sentence
 * is about. The floor of six keeps a narrow strip — a road, a jetty — from
 * wrapping one letter per line.
 */
function labelChars(w: number): number {
  return Math.max(6, Math.floor(w / 4.2));
}

function MapPanel({ year, items }: { year: string; items: MapItem[] }) {
  return (
    <svg viewBox="0 0 200 150" className="h-auto w-full" style={ARIAL} role="img" aria-label={year}>
      <rect x={0} y={0} width={200} height={150} fill="#f6f4ee" stroke="#333" />
      {items.map((it) => {
        const lines = wrapStep(it.label, labelChars(it.w));
        const top = it.y + it.h / 2 + 3 - ((lines.length - 1) * 8) / 2;
        return (
          <g key={it.label + it.x + it.y}>
            <rect x={it.x} y={it.y} width={it.w} height={it.h} fill={MAP_FILL[it.fill ?? "building"]} stroke="#555" strokeWidth={0.8} />
            {lines.map((line, li) => (
              <text key={li} x={it.x + it.w / 2} y={top + li * 8} textAnchor="middle" fontSize={7.5} fill="#111">
                {line}
              </text>
            ))}
          </g>
        );
      })}
      <text x={6} y={12} fontSize={9} fontWeight={700} fill="#111">
        {year}
      </text>
      <text x={190} y={12} fontSize={8} fill="#111" textAnchor="end">
        N ↑
      </text>
    </svg>
  );
}

/**
 * The question as the paper sets it. Same frame as the charts — white,
 * Arial, a hairline border — so a Task 2 drill and a Task 1 drill open on the
 * same kind of object. The rubric lines are the real ones, verbatim; the
 * statement carries the weight the way it does on the page, and nothing here
 * is the app's own voice.
 */
export function PaperPrompt({ spec }: { spec: PromptSpec }) {
  const rubric = spec.rubric ?? "task2";
  return (
    <div className="mx-auto max-w-2xl rounded-xl border border-border/70 bg-white px-5 py-4 text-black sm:px-6" style={ARIAL}>
      {rubric === "task2" && <p className="text-[13px] leading-relaxed">Write about the following topic:</p>}
      <p className={`text-[15px] font-bold leading-[1.7] ${rubric === "task2" ? "mt-3" : ""}`}>{spec.text}</p>
      {rubric === "task2" && (
        <>
          <p className="mt-3 text-[13px] leading-relaxed">
            Give reasons for your answer and include any relevant examples from your own knowledge or experience.
          </p>
          <p className="mt-2 text-[13px] leading-relaxed">Write at least 250 words.</p>
        </>
      )}
    </div>
  );
}

/**
 * The one line of provenance, under the paper.
 *
 * Deliberately quiet: a candidate is here to describe a chart, not to read a
 * bibliography, and a caption competing with the drawing would be the second
 * thing on screen when the drawing should be the only one. It earns its place
 * by being checkable — the publisher and the series are enough to find the
 * number again, which is the whole claim the feature is making.
 */
function SourceLine({ source }: { source?: VisualSource }) {
  if (!source) return null;
  const cite = `${source.publisher}, ${source.series}${source.ref ? ` (${source.ref})` : ""}`;
  return (
    <p className="mx-auto mt-2 w-full max-w-3xl px-1 text-[10px] leading-snug text-muted-foreground/55">
      Source:{" "}
      {source.url ? (
        <a href={source.url} target="_blank" rel="noopener noreferrer" className="underline decoration-dotted underline-offset-2 hover:text-muted-foreground">
          {cite}
        </a>
      ) : (
        cite
      )}
    </p>
  );
}

/** The `source` on whichever member of the union this is. `prompt` has none. */
function sourceOf(visual: Visual): VisualSource | undefined {
  return visual.kind === "prompt" ? undefined : visual.source;
}

export function VisualView({ visual }: { visual: Visual }) {
  return (
    <>
      <VisualBody visual={visual} />
      <SourceLine source={sourceOf(visual)} />
    </>
  );
}

function VisualBody({ visual }: { visual: Visual }) {
  switch (visual.kind) {
    case "chart":
      return (
        <Frame title={visual.title}>
          {isRoundForm(visual.chart.kind) ? (
            <PieSvg spec={visual.chart} />
          ) : (
            <ChartSvg spec={visual.chart} className="mx-auto h-auto drill-visual w-full" />
          )}
        </Frame>
      );
    case "table":
      return (
        <Frame title={visual.title} wide>
          <TableView spec={visual} />
        </Frame>
      );
    case "process":
      return (
        <Frame title={visual.title}>
          <ProcessSvg spec={visual} />
        </Frame>
      );
    case "map":
      return (
        <Frame title={visual.title} wide>
          <div className="grid grid-cols-2 gap-3">
            <MapPanel year={visual.before.year} items={visual.before.items} />
            <MapPanel year={visual.after.year} items={visual.after.items} />
          </div>
        </Frame>
      );
    case "mixed":
      return (
        <Frame title={visual.title} wide>
          <div className="grid gap-3 sm:grid-cols-2">
            {visual.charts.map((c) => (
              <div key={c.title}>
                <p className="mb-1 text-center text-xs font-semibold">{c.title}</p>
                {isRoundForm(c.kind) ? (
                  <PieSvg spec={c} />
                ) : (
                  <ChartSvg spec={c} variant="half" className="h-auto w-full" />
                )}
              </div>
            ))}
          </div>
        </Frame>
      );
    case "prompt":
      return <PaperPrompt spec={visual} />;
  }
}
