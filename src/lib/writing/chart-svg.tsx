/**
 * Draws a Task 1 chart from a spec.
 *
 * Generated rather than photographed for the same reason the map drills draw
 * their plans: when the picture comes from the data, the answer key can be
 * derived from it and a set can ship a fresh chart every time. Deliberately
 * plain — Cambridge charts are black lines on white with a legend, and a
 * reader should practise on what the paper looks like. That plainness is a
 * constraint on decoration, **not** on legibility: the candidate's whole task
 * is reading values off this drawing, so every change here is judged by
 * whether the numbers come off it faster.
 *
 * **Ten forms, not three.** The corpus was 45 charts drawn as a grouped column
 * chart, a line graph and a pie, which is the same failure the process
 * diagrams had before `ProcessLayout` existed — the shape is part of what the
 * drill teaches, and a candidate who has only ever met grouped columns has
 * never had to write "the composition shifted while the total is not shown at
 * all". `ChartForm` in `content.ts` lists the forms and says what language each
 * one exists to teach; `chart-rules.ts` says what makes each one drawable.
 *
 * The families below are split by *geometry*, not by form, because that is what
 * the drawing code actually differs on: categories on the x-axis and values on
 * the y (columns, lines, bands), categories down the left (horizontal bars),
 * or categories down the middle (a pyramid). The round forms — pie and donut —
 * are drawn in `visuals.tsx`, which owns the paper the drawings sit on.
 */

import type { ChartForm, ChartSpec } from "@/data/drills/productive/content";

/**
 * Six, because a stacked column may be cut into six segments and a legend of
 * repeating colours is a legend that lies. The first four are unchanged, so no
 * chart already in the corpus is redrawn by this.
 */
export const SERIES_COLOURS = ["#25344c", "#6db802", "#ff6b6b", "#4a90d9", "#b08a3e", "#8b5cf6"];

/**
 * Dash patterns and marker shapes, so a line chart survives being read in one
 * colour. The paper is printed in black and white and the real exam
 * distinguishes its lines by shape for that reason; four lines in four hues
 * are four identical lines to a colourblind reader.
 */
const SERIES_DASH = ["", "6 4", "2 3", "8 3 2 3"];
const SERIES_MARKER = ["circle", "square", "triangle", "diamond"] as const;

const ARIAL = { fontFamily: "Arial, Helvetica, sans-serif" } as const;

/**
 * Two geometries, because a chart's type size is decided by the viewBox and
 * the width it is drawn into — not by the numbers written here.
 *
 * `full` is wide: the chart shares a pane with the question below it and is
 * capped in *height* (`.drill-visual` in globals.css), so the aspect ratio is
 * what decides how large it actually renders. At a 300px cap a 1.75 frame
 * draws 525px across and leaves a third of the pane white on either side.
 *
 * `half` exists because a "mixed" task prints two charts side by side. Drawn
 * at the full geometry each one is scaled to about half, which took the tick
 * labels to roughly 7px — a chart whose numbers cannot be read is not a
 * smaller chart, it is a picture of one. Fewer viewBox units for the same
 * physical width is what puts the type back at a readable size.
 */
const GEOM = {
  full: {
    W: 800,
    H: 380,
    pad: { top: 22, right: 22, bottom: 74, left: 62 },
    font: { tick: 13, label: 13, legend: 13, unit: 12, value: 11 },
  },
  half: {
    W: 440,
    H: 320,
    pad: { top: 16, right: 14, bottom: 60, left: 46 },
    font: { tick: 11, label: 11, legend: 11, unit: 10, value: 9 },
  },
} as const;

export type ChartVariant = keyof typeof GEOM;
type Geom = (typeof GEOM)[ChartVariant];

/** Arial's average advance is a little over half its size; near enough to lay out by. */
function textWidth(text: string, size: number): number {
  return text.length * size * 0.55;
}

/** Kill the float dust `0.1 * 3` leaves behind, so a tick reads 0.3 and not 0.30000000000000004. */
const snap = (v: number) => Number(v.toFixed(6));

/**
 * A round axis maximum that the data comes close to filling.
 *
 * The old rule took the first "nice" number at or above the maximum from a
 * fixed list, which for a chart peaking at 58 returned **100** — the bars then
 * used the bottom half of the plot and the drill's questions ("cycling more
 * than doubled its share") had to be answered off stubs. Here the step is
 * chosen first, from the size of one tick rather than of the whole axis, and
 * the maximum falls out of it: 58 gets 0–60 in tens, 3.4 gets 0–4 in ones.
 */
function niceScale(max: number): { max: number; step: number } {
  if (!Number.isFinite(max) || max <= 0) return { max: 1, step: 1 };
  const pow = 10 ** Math.floor(Math.log10(max / 5));
  for (const m of [1, 2, 2.5, 5, 10]) {
    const step = m * pow;
    const intervals = Math.ceil(max / step);
    // Four to seven gridlines: fewer and the reader interpolates over too wide
    // a gap, more and the plot turns into ruled paper. Seven is worth allowing
    // because the alternative is usually the next step up, which buys the
    // tidier axis by leaving a fifth of the plot empty above the tallest bar.
    if (intervals >= 4 && intervals <= 7) return { max: intervals * step, step };
  }
  const step = 5 * pow;
  return { max: Math.ceil(max / step) * step, step };
}

/**
 * The axis a chart that goes below zero needs.
 *
 * A net-change chart — a town that lost residents in two districts and gained
 * them in three — is a column chart with a baseline in the middle of the plot,
 * and it is the one shape that makes "a fall of" and "a rise of" the same
 * sentence with the sign changed. `niceScale` cannot express it, because it
 * pins the floor at zero. The all-positive case still delegates to it, so
 * every chart already in the corpus keeps the axis it was authored against.
 */
export function niceBounds(min: number, max: number): { min: number; max: number; step: number } {
  if (min >= 0) {
    const s = niceScale(max);
    return { min: 0, max: s.max, step: s.step };
  }
  const span = max - min || Math.abs(min) || 1;
  const pow = 10 ** Math.floor(Math.log10(span / 5));
  for (const m of [1, 2, 2.5, 5, 10]) {
    const step = m * pow;
    const lo = Math.floor(snap(min / step)) * step;
    const hi = Math.ceil(snap(max / step)) * step;
    const intervals = Math.round((hi - lo) / step);
    if (intervals >= 4 && intervals <= 8) return { min: snap(lo), max: snap(hi), step };
  }
  const step = 5 * pow;
  return { min: snap(Math.floor(min / step) * step), max: snap(Math.ceil(max / step) * step), step };
}

function tickLabel(v: number, step: number): string {
  if (Number.isInteger(step) && Number.isInteger(v)) return String(v);
  const decimals = Math.max(0, -Math.floor(Math.log10(step)));
  return v.toFixed(Math.min(decimals, 2));
}

/** Every tick on an axis, floor to ceiling. */
function ticksOf(bounds: { min: number; max: number; step: number }): number[] {
  const n = Math.round((bounds.max - bounds.min) / bounds.step);
  return Array.from({ length: n + 1 }, (_, i) => snap(bounds.min + bounds.step * i));
}

/**
 * A category label on at most two lines.
 *
 * "Agricultural raw materials" under a 95px slot is either two lines or an
 * overlap with its neighbour, and the corpus has labels that long. Split at
 * the space nearest the middle so neither line is a stray word.
 */
function wrapLabel(label: string, width: number, size: number): string[] {
  if (textWidth(label, size) <= width) return [label];
  const words = label.split(" ");
  if (words.length < 2) return [label];
  const mid = label.length / 2;
  let best = 0;
  let bestDist = Infinity;
  let at = 0;
  words.slice(0, -1).forEach((w, i) => {
    at += w.length + 1;
    const dist = Math.abs(at - mid);
    if (dist < bestDist) {
      bestDist = dist;
      best = i + 1;
    }
  });
  return [words.slice(0, best).join(" "), words.slice(best).join(" ")];
}

function Marker({ shape, x, y, colour }: { shape: string; x: number; y: number; colour: string }) {
  const r = 4.5;
  if (shape === "square") {
    return <rect x={x - r} y={y - r} width={r * 2} height={r * 2} fill="#fff" stroke={colour} strokeWidth={2} />;
  }
  if (shape === "triangle") {
    return (
      <polygon
        points={`${x},${y - r - 1} ${x + r + 1},${y + r} ${x - r - 1},${y + r}`}
        fill="#fff"
        stroke={colour}
        strokeWidth={2}
      />
    );
  }
  if (shape === "diamond") {
    return (
      <polygon
        points={`${x},${y - r - 1} ${x + r + 1},${y} ${x},${y + r + 1} ${x - r - 1},${y}`}
        fill="#fff"
        stroke={colour}
        strokeWidth={2}
      />
    );
  }
  return <circle cx={x} cy={y} r={r} fill="#fff" stroke={colour} strokeWidth={2} />;
}

/**
 * The legend, centred under the axis and laid out on measured widths.
 *
 * A fixed 120px column per series put "Agricultural raw materials" through the
 * name beside it, and left a two-series legend hanging off to the left. `mark`
 * decides whether an entry is drawn as a filled block or as a line with its
 * marker, because a combo chart's legend has to carry both.
 */
function Legend({
  names,
  mark,
  geom,
  y,
  colourAt = (i) => SERIES_COLOURS[i % SERIES_COLOURS.length]!,
}: {
  names: readonly string[];
  mark: (i: number) => "block" | "line";
  geom: Geom;
  y: number;
  colourAt?: (i: number) => string;
}) {
  const { W, pad: PAD, font: FONT } = geom;
  const gap = FONT.legend > 11 ? 26 : 16;
  const swatch = FONT.legend > 11 ? 16 : 12;
  const widths = names.map((n) => swatch + 7 + textWidth(n, FONT.legend));
  const total = widths.reduce((a, b) => a + b, 0) + gap * (widths.length - 1);
  const start = Math.max(Math.min(PAD.left, 12), (W - total) / 2);
  // Offsets are accumulated up front rather than as the list is drawn: the
  // renderer may re-run this body, and a running total mutated inside `map`
  // would keep adding to itself.
  const items = names.map((name, i) => ({
    name,
    x: start + widths.slice(0, i).reduce((a, b) => a + b + gap, 0),
  }));
  return (
    <>
      {items.map((item, i) => {
        const colour = colourAt(i);
        return (
          <g key={`${item.name}-${i}`}>
            {mark(i) === "block" ? (
              <rect x={item.x} y={y - 10} width={swatch} height={12} fill={colour} />
            ) : (
              <>
                <line
                  x1={item.x}
                  x2={item.x + swatch}
                  y1={y - 4}
                  y2={y - 4}
                  stroke={colour}
                  strokeWidth={2.5}
                  strokeDasharray={SERIES_DASH[i % SERIES_DASH.length] || undefined}
                />
                <Marker shape={SERIES_MARKER[i % SERIES_MARKER.length]} x={item.x + swatch / 2} y={y - 4} colour={colour} />
              </>
            )}
            <text x={item.x + swatch + 7} y={y} fontSize={FONT.legend} fill="#333">
              {item.name}
            </text>
          </g>
        );
      })}
    </>
  );
}

/* ─────────── categories across, values up: columns, lines and bands ─────────── */

/** Per-category running totals, so a stacked segment knows where it starts. */
function stackBases(spec: ChartSpec, normalise: boolean): number[][] {
  const bases: number[][] = [];
  const totals = spec.categories.map((_, i) => spec.series.reduce((a, s) => a + s.values[i]!, 0));
  let running = spec.categories.map(() => 0);
  for (const s of spec.series) {
    bases.push(running.slice());
    running = running.map((v, i) => v + (normalise ? (s.values[i]! / totals[i]!) * 100 : s.values[i]!));
  }
  return bases;
}

/** A stacked value, normalised to its column's total when the form asks for it. */
function stackValue(spec: ChartSpec, si: number, i: number, normalise: boolean): number {
  const raw = spec.series[si]!.values[i]!;
  if (!normalise) return raw;
  const total = spec.series.reduce((a, s) => a + s.values[i]!, 0);
  return total ? (raw / total) * 100 : 0;
}

function VerticalChart({
  spec,
  geom,
  className,
}: {
  spec: ChartSpec;
  geom: Geom;
  className?: string;
}) {
  const { W, H, font: FONT } = geom;
  const n = Math.max(spec.categories.length, 1);

  const stacking = spec.kind === "stacked" || spec.kind === "stacked100" || spec.kind === "area";
  const normalise = spec.kind === "stacked100";
  const banded = spec.kind === "area";
  const columns = spec.kind === "bar" || stacking || spec.kind === "combo";

  /**
   * The left-hand axis.
   *
   * A stacked form measures the *total*, so the peak is the tallest column and
   * not the tallest segment — scaling to the segment would run every column off
   * the top of the plot. A normalised one is 0–100 by definition, and printing
   * a "nice" 0–100 from the data would give 0–100 in steps of 20 anyway, so it
   * is stated rather than derived: the axis of a 100% column chart is a fact
   * about the form, not about the numbers.
   */
  const leftValues = spec.kind === "combo" ? spec.series[0]!.values : spec.series.flatMap((s) => s.values);
  const totals = spec.categories.map((_, i) => spec.series.reduce((a, s) => a + s.values[i]!, 0));
  const bounds = normalise
    ? { min: 0, max: 100, step: 20 }
    : niceBounds(
        Math.min(0, ...leftValues),
        stacking ? Math.max(...totals) : Math.max(...leftValues),
      );

  /**
   * The right-hand axis a combo chart's line is measured against.
   *
   * Two axes is the whole point of the form — a count of visitors and a
   * percentage who came back cannot share a scale, and forcing them onto one
   * flattens whichever has the smaller numbers into a line along the floor.
   * It takes the same number of intervals as the left axis so the two share
   * gridlines; a second set of rules across the plot is a chart nobody can
   * read a value off.
   */
  const lineSeries = spec.kind === "combo" ? spec.series.slice(1) : [];
  const rightBounds = lineSeries.length
    ? (() => {
        const vs = lineSeries.flatMap((s) => s.values);
        const intervals = Math.round((bounds.max - bounds.min) / bounds.step);
        const raw = niceBounds(Math.min(0, ...vs), Math.max(...vs));
        const step = snap((raw.max - raw.min) / intervals);
        return { min: raw.min, max: snap(raw.min + step * intervals), step };
      })()
    : null;

  /**
   * The geometry, last — because a combo chart's right-hand pad is measured
   * from the tick labels that axis will print. At the shared 22 units, "100"
   * ran 8 units off the edge of the viewBox and rendered as "10": a chart
   * whose top tick reads ten when it means a hundred is worse than one with
   * no second axis at all.
   */
  const rightTickW = rightBounds
    ? Math.max(...ticksOf(rightBounds).map((v) => textWidth(tickLabel(v, rightBounds.step), FONT.tick)))
    : 0;
  const PAD = {
    ...geom.pad,
    right: rightBounds ? geom.pad.right + rightTickW + FONT.unit + 14 : geom.pad.right,
  };
  const plotW = W - PAD.left - PAD.right;
  const plotH = H - PAD.top - PAD.bottom;
  const slot = plotW / n;

  const y = (v: number) => PAD.top + plotH - ((v - bounds.min) / (bounds.max - bounds.min)) * plotH;
  const base = y(Math.max(bounds.min, 0));
  const floor = PAD.top + plotH;
  const y2 = (v: number) =>
    rightBounds ? PAD.top + plotH - ((v - rightBounds.min) / (rightBounds.max - rightBounds.min)) * plotH : 0;

  /**
   * Where a category sits on the x-axis.
   *
   * A bar owns a slot and is centred in it. A line does not: it is a series
   * over time, and the paper draws the first reading *on* the vertical axis
   * and the last at the right-hand end. Putting line points at slot centres
   * cost a full slot of plot — an eighth of the drawing at each end, empty —
   * and, worse, drew a 2010–2022 span that visibly stopped short of the axis
   * it was measured against.
   *
   * A combo chart is the exception that proves the rule: its line belongs
   * *above its own columns*, so it is drawn on the slot centres they own.
   */
  const spanned = !columns;
  const centre = (i: number) =>
    spanned && n > 1 ? PAD.left + (plotW * i) / (n - 1) : PAD.left + slot * i + slot / 2;

  const labelSize = slot < W * 0.1 ? FONT.label - 1 : FONT.label;
  const bases = stacking ? stackBases(spec, normalise) : [];
  const colourAt = (i: number) => SERIES_COLOURS[i % SERIES_COLOURS.length]!;

  /** One column's width and where its group starts, shared by bar and combo. */
  const grouped = spec.kind === "bar" ? spec.series.length : 1;
  const groupW = slot * (grouped === 1 ? 0.5 : 0.66);
  const barGap = grouped > 1 ? 3 : 0;
  const barW = (groupW - barGap * (grouped - 1)) / grouped;

  return (
    <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={spec.title} className={className} style={ARIAL}>
      {/* Gridlines first, so every mark the reader measures against sits behind
          the thing being measured. */}
      {ticksOf(bounds).map((v) => (
        <g key={v}>
          <line x1={PAD.left} x2={W - PAD.right} y1={y(v)} y2={y(v)} stroke="#e6e6e6" strokeWidth={1} />
          <line x1={PAD.left - 5} x2={PAD.left} y1={y(v)} y2={y(v)} stroke="#333" strokeWidth={1} />
          <text x={PAD.left - 10} y={y(v) + 4} textAnchor="end" fontSize={FONT.tick} fill="#444">
            {tickLabel(v, bounds.step)}
          </text>
        </g>
      ))}

      {rightBounds &&
        ticksOf(rightBounds).map((v) => (
          <g key={`r-${v}`}>
            <line x1={W - PAD.right} x2={W - PAD.right + 5} y1={y2(v)} y2={y2(v)} stroke="#333" strokeWidth={1} />
            <text x={W - PAD.right + 9} y={y2(v) + 4} fontSize={FONT.tick} fill="#444">
              {tickLabel(v, rightBounds.step)}
            </text>
          </g>
        ))}

      <text
        x={16}
        y={PAD.top + plotH / 2}
        fontSize={FONT.unit}
        fill="#444"
        textAnchor="middle"
        transform={`rotate(-90 16 ${PAD.top + plotH / 2})`}
      >
        {spec.unit}
      </text>
      {rightBounds && spec.secondaryUnit && (
        <text
          x={W - PAD.right + rightTickW + 18}
          y={PAD.top + plotH / 2}
          fontSize={FONT.unit}
          fill="#444"
          textAnchor="middle"
          transform={`rotate(90 ${W - PAD.right + rightTickW + 18} ${PAD.top + plotH / 2})`}
        >
          {spec.secondaryUnit}
        </text>
      )}

      <line x1={PAD.left} x2={PAD.left} y1={PAD.top} y2={floor} stroke="#333" strokeWidth={1.25} />
      <line x1={PAD.left} x2={W - PAD.right} y1={floor} y2={floor} stroke="#333" strokeWidth={1.25} />
      {rightBounds && (
        <line x1={W - PAD.right} x2={W - PAD.right} y1={PAD.top} y2={floor} stroke="#333" strokeWidth={1.25} />
      )}
      {/* The baseline a chart with negative values is measured from. Without it
          a column reading -8 and one reading +8 look like two bars of the same
          length pointing the same way. */}
      {bounds.min < 0 && (
        <line x1={PAD.left} x2={W - PAD.right} y1={base} y2={base} stroke="#333" strokeWidth={1.25} />
      )}

      {spec.categories.map((c, i) => {
        const lines = wrapLabel(c, (spanned ? plotW / n : slot) - 8, labelSize);
        return (
          <text key={c} x={centre(i)} y={floor + 20} textAnchor="middle" fontSize={labelSize} fill="#333">
            {lines.map((line, li) => (
              <tspan key={line} x={centre(i)} dy={li === 0 ? 0 : labelSize + 2}>
                {line}
              </tspan>
            ))}
          </text>
        );
      })}

      {/* Stacked bands, drawn before anything else so the separators sit on top. */}
      {banded &&
        spec.series.map((s, si) => {
          const top = s.values.map((_, i) => y(bases[si]![i]! + stackValue(spec, si, i, normalise)));
          const bottom = s.values.map((_, i) => y(bases[si]![i]!));
          const up = top.map((v, i) => `${centre(i)},${v}`).join(" ");
          const down = bottom
            .map((v, i) => `${centre(bottom.length - 1 - i)},${bottom[bottom.length - 1 - i]!}`)
            .join(" ");
          return (
            <g key={s.name}>
              <polygon points={`${up} ${down}`} fill={colourAt(si)} fillOpacity={0.85} />
              <polyline points={up} fill="none" stroke="#fff" strokeWidth={1.25} />
            </g>
          );
        })}

      {/* Stacked columns. The figure goes inside its own segment: a stacked
          column with the numbers only in a legend is a picture of proportions
          the candidate then has to estimate with a ruler. */}
      {stacking &&
        !banded &&
        spec.series.map((s, si) =>
          s.values.map((_, i) => {
            const v = stackValue(spec, si, i, normalise);
            const top = y(bases[si]![i]! + v);
            const height = Math.max(y(bases[si]![i]!) - top, 0);
            const x = PAD.left + slot * i + (slot - groupW) / 2;
            return (
              <g key={`${s.name}-${i}`}>
                <rect x={x} y={top} width={groupW} height={height} fill={colourAt(si)} stroke="#fff" strokeWidth={1} />
                {height > FONT.value + 6 && groupW > textWidth(String(Math.round(v)), FONT.value) + 12 && (
                  <text
                    x={x + groupW / 2}
                    y={top + height / 2 + FONT.value / 2 - 1}
                    textAnchor="middle"
                    fontSize={FONT.value}
                    fill="#fff"
                    fontWeight={700}
                  >
                    {normalise ? `${Math.round(v)}%` : tickLabel(snap(v), bounds.step)}
                  </text>
                )}
              </g>
            );
          }),
        )}

      {/* Grouped columns, and the columns half of a combo chart. */}
      {columns &&
        !stacking &&
        (spec.kind === "combo" ? spec.series.slice(0, 1) : spec.series).map((s, si) =>
          s.values.map((v, i) => {
            const x = PAD.left + slot * i + (slot - groupW) / 2 + si * (barW + barGap);
            const top = Math.min(y(v), base);
            return (
              <rect
                key={`${s.name}-${i}`}
                x={x}
                y={top}
                width={barW}
                height={Math.max(Math.abs(y(v) - base), 0)}
                fill={colourAt(si)}
              />
            );
          }),
        )}

      {/* Lines: a plain line graph's series, or the line half of a combo. */}
      {(spec.kind === "line" || spec.kind === "combo") &&
        (spec.kind === "combo" ? lineSeries : spec.series).map((s, li) => {
          const si = spec.kind === "combo" ? li + 1 : li;
          const at = spec.kind === "combo" ? y2 : y;
          const colour = colourAt(si);
          const pts = s.values.map((v, i) => `${centre(i)},${at(v)}`).join(" ");
          return (
            <g key={s.name}>
              <polyline
                points={pts}
                fill="none"
                stroke={colour}
                strokeWidth={2.5}
                strokeLinejoin="round"
                strokeLinecap="round"
                strokeDasharray={SERIES_DASH[si % SERIES_DASH.length] || undefined}
              />
              {s.values.map((v, i) => (
                <Marker
                  key={i}
                  shape={SERIES_MARKER[si % SERIES_MARKER.length]}
                  x={centre(i)}
                  y={at(v)}
                  colour={colour}
                />
              ))}
            </g>
          );
        })}

      {/* Legend last: it sits below the labels and must not be drawn over. */}
      <Legend
        names={spec.series.map((s) => s.name)}
        mark={(i) => (spec.kind === "line" ? "line" : spec.kind === "combo" && i > 0 ? "line" : "block")}
        geom={geom}
        y={H - 16}
      />
    </svg>
  );
}

/* ─────────────────── categories down the left: horizontal bars ─────────────────── */

/**
 * A bar chart turned on its side.
 *
 * It exists for two things a column chart cannot do. Ranking reads down the
 * page the way a list does, so "the most common reason, by some distance, was
 * …" is the sentence the drawing asks for; and a category label gets a whole
 * row of width, which is what lets a question print "Difficulty finding
 * affordable housing" as a category instead of shortening it until the drill
 * stops being about the real answer.
 *
 * Every bar carries its own figure at the tip. On a column chart the reader
 * measures up to the gridline; sideways, the gridlines run vertically through
 * the labels and measuring is harder, so the number is printed.
 */
function HorizontalChart({ spec, geom, className }: { spec: ChartSpec; geom: Geom; className?: string }) {
  const { W, H, font: FONT } = geom;
  const values = spec.series.flatMap((s) => s.values);
  const bounds = niceBounds(Math.min(0, ...values), Math.max(...values));

  // The left pad is measured from the longest label, capped so a runaway name
  // cannot squeeze the plot to nothing. Above the cap the label wraps instead.
  const widest = Math.max(...spec.categories.map((c) => textWidth(c, FONT.label)));
  const left = Math.min(Math.max(widest + 12, 70), W * 0.34);
  // Three things stack under the plot: the tick row, the unit, and — when
  // there is more than one bar per row — the legend. Guessing at 26 units put
  // the unit through the legend and then off the bottom of the viewBox.
  const legend = spec.series.length > 1;
  const PAD = { top: 16, right: 34, bottom: 18 + FONT.unit + 10 + (legend ? 22 : 0), left };
  const plotW = W - PAD.left - PAD.right;
  const plotH = H - PAD.top - PAD.bottom;
  const n = Math.max(spec.categories.length, 1);
  const row = plotH / n;

  const x = (v: number) => PAD.left + ((v - bounds.min) / (bounds.max - bounds.min)) * plotW;
  const zero = x(Math.max(bounds.min, 0));
  const groupH = row * (spec.series.length === 1 ? 0.52 : 0.68);
  const gap = spec.series.length > 1 ? 3 : 0;
  const barH = (groupH - gap * (spec.series.length - 1)) / spec.series.length;

  return (
    <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={spec.title} className={className} style={ARIAL}>
      {ticksOf(bounds).map((v) => (
        <g key={v}>
          <line x1={x(v)} x2={x(v)} y1={PAD.top} y2={PAD.top + plotH} stroke="#e6e6e6" strokeWidth={1} />
          <line x1={x(v)} x2={x(v)} y1={PAD.top + plotH} y2={PAD.top + plotH + 5} stroke="#333" strokeWidth={1} />
          <text x={x(v)} y={PAD.top + plotH + 18} textAnchor="middle" fontSize={FONT.tick} fill="#444">
            {tickLabel(v, bounds.step)}
          </text>
        </g>
      ))}

      <line x1={zero} x2={zero} y1={PAD.top} y2={PAD.top + plotH} stroke="#333" strokeWidth={1.25} />
      <line x1={PAD.left} x2={W - PAD.right} y1={PAD.top + plotH} y2={PAD.top + plotH} stroke="#333" strokeWidth={1.25} />

      {spec.categories.map((c, i) => {
        const lines = wrapLabel(c, PAD.left - 10, FONT.label);
        const mid = PAD.top + row * i + row / 2;
        return (
          <text
            key={c}
            x={PAD.left - 8}
            y={mid + 4 - ((lines.length - 1) * (FONT.label + 1)) / 2}
            textAnchor="end"
            fontSize={FONT.label}
            fill="#333"
          >
            {lines.map((line, li) => (
              <tspan key={line} x={PAD.left - 8} dy={li === 0 ? 0 : FONT.label + 1}>
                {line}
              </tspan>
            ))}
          </text>
        );
      })}

      {spec.series.map((s, si) =>
        s.values.map((v, i) => {
          const top = PAD.top + row * i + (row - groupH) / 2 + si * (barH + gap);
          const from = Math.min(x(v), zero);
          const width = Math.abs(x(v) - zero);
          const colour = SERIES_COLOURS[si % SERIES_COLOURS.length]!;
          return (
            <g key={`${s.name}-${i}`}>
              <rect x={from} y={top} width={width} height={barH} fill={colour} />
              <text
                x={v < 0 ? from - 4 : from + width + 4}
                y={top + barH / 2 + FONT.value / 2 - 1}
                textAnchor={v < 0 ? "end" : "start"}
                fontSize={FONT.value}
                fill="#333"
              >
                {tickLabel(v, bounds.step)}
              </text>
            </g>
          );
        }),
      )}

      <text x={PAD.left + plotW / 2} y={PAD.top + plotH + 18 + FONT.unit + 2} textAnchor="middle" fontSize={FONT.unit} fill="#444">
        {spec.unit}
      </text>

      {legend && <Legend names={spec.series.map((s) => s.name)} mark={() => "block"} geom={geom} y={H - 6} />}
    </svg>
  );
}

/* ─────────────────── categories down the middle: a pyramid ─────────────────── */

/**
 * Two series back to back about a shared centre column.
 *
 * The form a real paper uses for an age-and-sex breakdown, and the only one
 * whose overview is a statement about *symmetry*: "the two sides are near
 * mirror images below forty, above which women outnumber men in every band."
 * A candidate who has only drilled grouped columns writes that as two separate
 * paragraphs and never says the one thing the drawing is about.
 *
 * Both halves share one scale, because a pyramid drawn on two scales is not a
 * pyramid — the comparison it exists to make is between the lengths.
 */
function PyramidChart({ spec, geom, className }: { spec: ChartSpec; geom: Geom; className?: string }) {
  const { W, H, font: FONT } = geom;
  const [leftSeries, rightSeries] = spec.series;
  const bounds = niceBounds(0, Math.max(...spec.series.flatMap((s) => s.values)));

  const widest = Math.max(...spec.categories.map((c) => textWidth(c, FONT.label)));
  const centreW = Math.min(widest + 14, W * 0.22);
  const PAD = { top: 16, right: 14, bottom: 16 + FONT.unit + 10 + 22, left: 14 };
  const plotH = H - PAD.top - PAD.bottom;
  const half = (W - PAD.left - PAD.right - centreW) / 2;
  const leftEdge = PAD.left;
  const leftInner = PAD.left + half;
  const rightInner = leftInner + centreW;
  const rightEdge = rightInner + half;

  const n = Math.max(spec.categories.length, 1);
  const row = plotH / n;
  const barH = row * 0.66;
  const frac = (v: number) => (v - bounds.min) / (bounds.max - bounds.min);
  // Both halves grow away from the centre column, so the left one runs
  // backwards. Bands are drawn bottom-up, the way a paper prints them: the
  // youngest cohort at the foot of the pyramid.
  const rowTop = (i: number) => PAD.top + plotH - row * (i + 1) + (row - barH) / 2;

  return (
    <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={spec.title} className={className} style={ARIAL}>
      {ticksOf(bounds).map((v) => (
        <g key={v}>
          <line x1={leftInner - frac(v) * half} x2={leftInner - frac(v) * half} y1={PAD.top} y2={PAD.top + plotH} stroke="#e6e6e6" strokeWidth={1} />
          <line x1={rightInner + frac(v) * half} x2={rightInner + frac(v) * half} y1={PAD.top} y2={PAD.top + plotH} stroke="#e6e6e6" strokeWidth={1} />
          <text x={leftInner - frac(v) * half} y={PAD.top + plotH + 16} textAnchor="middle" fontSize={FONT.tick} fill="#444">
            {tickLabel(v, bounds.step)}
          </text>
          <text x={rightInner + frac(v) * half} y={PAD.top + plotH + 16} textAnchor="middle" fontSize={FONT.tick} fill="#444">
            {tickLabel(v, bounds.step)}
          </text>
        </g>
      ))}

      <line x1={leftEdge} x2={leftInner} y1={PAD.top + plotH} y2={PAD.top + plotH} stroke="#333" strokeWidth={1.25} />
      <line x1={rightInner} x2={rightEdge} y1={PAD.top + plotH} y2={PAD.top + plotH} stroke="#333" strokeWidth={1.25} />

      {spec.categories.map((c, i) => (
        <text key={c} x={(leftInner + rightInner) / 2} y={rowTop(i) + barH / 2 + FONT.label / 2 - 1} textAnchor="middle" fontSize={FONT.label} fill="#333">
          {c}
        </text>
      ))}

      {leftSeries!.values.map((v, i) => (
        <rect
          key={`l-${i}`}
          x={leftInner - frac(v) * half}
          y={rowTop(i)}
          width={frac(v) * half}
          height={barH}
          fill={SERIES_COLOURS[0]}
        />
      ))}
      {rightSeries!.values.map((v, i) => (
        <rect
          key={`r-${i}`}
          x={rightInner}
          y={rowTop(i)}
          width={frac(v) * half}
          height={barH}
          fill={SERIES_COLOURS[1]}
        />
      ))}

      <text x={W / 2} y={PAD.top + plotH + 16 + FONT.unit + 2} textAnchor="middle" fontSize={FONT.unit} fill="#444">
        {spec.unit}
      </text>

      <Legend names={spec.series.map((s) => s.name)} mark={() => "block"} geom={geom} y={H - 5} />
    </svg>
  );
}

/** The two round forms, drawn in `visuals.tsx` where the paper frame lives. */
export function isRoundForm(kind: ChartForm): boolean {
  return kind === "pie" || kind === "donut";
}

export function ChartSvg({
  spec,
  className,
  variant = "full",
}: {
  spec: ChartSpec;
  className?: string;
  /** "half" for a chart drawn at half the pane's width — see `GEOM`. */
  variant?: ChartVariant;
}) {
  const geom = GEOM[variant];
  if (spec.kind === "hbar") return <HorizontalChart spec={spec} geom={geom} className={className} />;
  if (spec.kind === "pyramid") return <PyramidChart spec={spec} geom={geom} className={className} />;
  return <VerticalChart spec={spec} geom={geom} className={className} />;
}
