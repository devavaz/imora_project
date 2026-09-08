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
 */

import type { ChartSpec } from "@/data/drills/productive/content";

const SERIES_COLOURS = ["#25344c", "#6db802", "#ff6b6b", "#4a90d9"];

/**
 * Dash patterns and marker shapes, so a line chart survives being read in one
 * colour. The paper is printed in black and white and the real exam
 * distinguishes its lines by shape for that reason; four lines in four hues
 * are four identical lines to a colourblind reader.
 */
const SERIES_DASH = ["", "6 4", "2 3", "8 3 2 3"];
const SERIES_MARKER = ["circle", "square", "triangle", "diamond"] as const;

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
    font: { tick: 13, label: 13, legend: 13, unit: 12 },
  },
  half: {
    W: 440,
    H: 320,
    pad: { top: 16, right: 14, bottom: 60, left: 46 },
    font: { tick: 11, label: 11, legend: 11, unit: 10 },
  },
} as const;

export type ChartVariant = keyof typeof GEOM;

/** Arial's average advance is a little over half its size; near enough to lay out by. */
function textWidth(text: string, size: number): number {
  return text.length * size * 0.55;
}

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

function tickLabel(v: number, step: number): string {
  if (Number.isInteger(step) && Number.isInteger(v)) return String(v);
  const decimals = Math.max(0, -Math.floor(Math.log10(step)));
  return v.toFixed(Math.min(decimals, 2));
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
  const { W, H, pad: PAD, font: FONT } = GEOM[variant];
  const plotW = W - PAD.left - PAD.right;
  const plotH = H - PAD.top - PAD.bottom;
  const peak = Math.max(...spec.series.flatMap((s) => s.values));
  const { max, step } = niceScale(peak);
  const y = (v: number) => PAD.top + plotH - (v / max) * plotH;
  const base = PAD.top + plotH;

  const n = Math.max(spec.categories.length, 1);
  const slot = plotW / n;

  /**
   * Where a category sits on the x-axis.
   *
   * A bar owns a slot and is centred in it. A line does not: it is a series
   * over time, and the paper draws the first reading *on* the vertical axis
   * and the last at the right-hand end. Putting line points at slot centres
   * cost a full slot of plot — an eighth of the drawing at each end, empty —
   * and, worse, drew a 2010–2022 span that visibly stopped short of the axis
   * it was measured against.
   */
  const isLine = spec.kind !== "bar";
  const centre = (i: number) =>
    isLine && n > 1 ? PAD.left + (plotW * i) / (n - 1) : PAD.left + slot * i + slot / 2;

  const ticks = Math.round(max / step);
  const labelSize = slot < W * 0.1 ? FONT.label - 1 : FONT.label;

  /**
   * The legend is centred under the axis and laid out on measured widths.
   * A fixed 120px column per series put "Agricultural raw materials" through
   * the name beside it, and left a two-series legend hanging off to the left.
   */
  const legendGap = variant === "half" ? 16 : 26;
  const swatch = variant === "half" ? 12 : 16;
  const legendWidths = spec.series.map((s) => swatch + 7 + textWidth(s.name, FONT.legend));
  const legendWidth =
    legendWidths.reduce((a, b) => a + b, 0) + legendGap * (legendWidths.length - 1);
  const legendStart = Math.max(PAD.left, (W - legendWidth) / 2);
  // Offsets are accumulated up front rather than as the list is drawn: the
  // renderer may re-run this body, and a running total mutated inside `map`
  // would keep adding to itself.
  const legendItems = spec.series.map((s, i) => ({
    name: s.name,
    x: legendStart + legendWidths.slice(0, i).reduce((a, b) => a + b + legendGap, 0),
  }));

  return (
    <svg
      viewBox={`0 0 ${W} ${H}`}
      role="img"
      aria-label={spec.title}
      className={className}
      style={{ fontFamily: "Arial, Helvetica, sans-serif" }}
    >
      {/* Gridlines first, so every mark the reader measures against sits behind
          the thing being measured. */}
      {Array.from({ length: ticks + 1 }, (_, i) => {
        const v = step * i;
        return (
          <g key={i}>
            <line x1={PAD.left} x2={W - PAD.right} y1={y(v)} y2={y(v)} stroke="#e6e6e6" strokeWidth={1} />
            <line x1={PAD.left - 5} x2={PAD.left} y1={y(v)} y2={y(v)} stroke="#333" strokeWidth={1} />
            <text x={PAD.left - 10} y={y(v) + 4} textAnchor="end" fontSize={FONT.tick} fill="#444">
              {tickLabel(v, step)}
            </text>
          </g>
        );
      })}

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

      <line x1={PAD.left} x2={PAD.left} y1={PAD.top} y2={base} stroke="#333" strokeWidth={1.25} />
      <line x1={PAD.left} x2={W - PAD.right} y1={base} y2={base} stroke="#333" strokeWidth={1.25} />

      {spec.categories.map((c, i) => {
        const lines = wrapLabel(c, slot - 8, labelSize);

        return (
          <text key={c} x={centre(i)} y={base + 20} textAnchor="middle" fontSize={labelSize} fill="#333">
            {lines.map((line, li) => (
              <tspan key={line} x={centre(i)} dy={li === 0 ? 0 : labelSize + 2}>
                {line}
              </tspan>
            ))}
          </text>
        );
      })}

      {spec.kind === "bar"
        ? spec.series.map((s, si) => {
            // The group is centred in its slot and the bars inside it are laid
            // out on a real gap, so two series read as a pair and four do not
            // merge into one block.
            const groupW = slot * (spec.series.length === 1 ? 0.5 : 0.66);
            const gap = spec.series.length > 1 ? 3 : 0;
            const barW = (groupW - gap * (spec.series.length - 1)) / spec.series.length;
            return s.values.map((v, i) => {
              const x = PAD.left + slot * i + (slot - groupW) / 2 + si * (barW + gap);
              return (
                <rect
                  key={`${s.name}-${i}`}
                  x={x}
                  y={y(v)}
                  width={barW}
                  height={Math.max(base - y(v), 0)}
                  fill={SERIES_COLOURS[si % SERIES_COLOURS.length]}
                />
              );
            });
          })
        : spec.series.map((s, si) => {
            const colour = SERIES_COLOURS[si % SERIES_COLOURS.length];
            const pts = s.values.map((v, i) => `${centre(i)},${y(v)}`).join(" ");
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
                    y={y(v)}
                    colour={colour}
                  />
                ))}
              </g>
            );
          })}

      {/* Legend last: it sits below the labels and must not be drawn over. */}
      {legendItems.map((item, si) => {
        const x = item.x;
        const ly = H - 16;
        const colour = SERIES_COLOURS[si % SERIES_COLOURS.length];
        return (
          <g key={item.name}>
            {spec.kind === "bar" ? (
              <rect x={x} y={ly - 10} width={swatch} height={12} fill={colour} />
            ) : (
              <>
                <line
                  x1={x}
                  x2={x + swatch}
                  y1={ly - 4}
                  y2={ly - 4}
                  stroke={colour}
                  strokeWidth={2.5}
                  strokeDasharray={SERIES_DASH[si % SERIES_DASH.length] || undefined}
                />
                <Marker
                  shape={SERIES_MARKER[si % SERIES_MARKER.length]}
                  x={x + swatch / 2}
                  y={ly - 4}
                  colour={colour}
                />
              </>
            )}
            <text x={x + swatch + 7} y={ly} fontSize={FONT.legend} fill="#333">
              {item.name}
            </text>
          </g>
        );
      })}
    </svg>
  );
}
