/**
 * Draws a Task 1 chart from a spec.
 *
 * Generated rather than photographed for the same reason the map drills draw
 * their plans: when the picture comes from the data, the answer key can be
 * derived from it and a set can ship a fresh chart every time. Deliberately
 * plain — Cambridge charts are black lines on white with a legend, and a
 * reader should practise on what the paper looks like.
 */

import type { ChartSpec } from "@/data/drills/productive/content";

const SERIES_COLOURS = ["#25344c", "#6db802", "#ff6b6b", "#4a90d9"];

const W = 560;
const H = 320;
const PAD = { top: 16, right: 16, bottom: 56, left: 48 };

function niceMax(max: number): number {
  const pow = 10 ** Math.floor(Math.log10(Math.max(max, 1)));
  const steps = [1, 2, 2.5, 5, 10];
  for (const s of steps) if (max <= s * pow) return s * pow;
  return 10 * pow;
}

export function ChartSvg({ spec, className }: { spec: ChartSpec; className?: string }) {
  const plotW = W - PAD.left - PAD.right;
  const plotH = H - PAD.top - PAD.bottom;
  const max = niceMax(Math.max(...spec.series.flatMap((s) => s.values)));
  const ticks = 5;
  const y = (v: number) => PAD.top + plotH - (v / max) * plotH;

  const n = spec.categories.length;
  const slot = plotW / n;

  return (
    <svg
      viewBox={`0 0 ${W} ${H}`}
      role="img"
      aria-label={spec.title}
      className={className}
      style={{ fontFamily: "Arial, Helvetica, sans-serif" }}
    >
      {/* gridlines + y axis */}
      {Array.from({ length: ticks + 1 }, (_, i) => {
        const v = (max / ticks) * i;
        return (
          <g key={i}>
            <line x1={PAD.left} x2={W - PAD.right} y1={y(v)} y2={y(v)} stroke="#e5e5e5" strokeWidth={1} />
            <text x={PAD.left - 8} y={y(v) + 4} textAnchor="end" fontSize={11} fill="#555">
              {Number.isInteger(v) ? v : v.toFixed(1)}
            </text>
          </g>
        );
      })}
      <text
        x={12}
        y={PAD.top + plotH / 2}
        fontSize={11}
        fill="#555"
        textAnchor="middle"
        transform={`rotate(-90 12 ${PAD.top + plotH / 2})`}
      >
        {spec.unit}
      </text>
      <line x1={PAD.left} x2={PAD.left} y1={PAD.top} y2={PAD.top + plotH} stroke="#333" />
      <line x1={PAD.left} x2={W - PAD.right} y1={PAD.top + plotH} y2={PAD.top + plotH} stroke="#333" />

      {/* x labels */}
      {spec.categories.map((c, i) => (
        <text
          key={c}
          x={PAD.left + slot * i + slot / 2}
          y={PAD.top + plotH + 18}
          textAnchor="middle"
          fontSize={11}
          fill="#333"
        >
          {c}
        </text>
      ))}

      {spec.kind === "bar"
        ? spec.series.map((s, si) => {
            const groupW = slot * 0.7;
            const barW = groupW / spec.series.length;
            return s.values.map((v, i) => {
              const x = PAD.left + slot * i + (slot - groupW) / 2 + barW * si;
              return (
                <rect
                  key={`${s.name}-${i}`}
                  x={x}
                  y={y(v)}
                  width={barW - 2}
                  height={PAD.top + plotH - y(v)}
                  fill={SERIES_COLOURS[si % SERIES_COLOURS.length]}
                />
              );
            });
          })
        : spec.series.map((s, si) => {
            const pts = s.values.map((v, i) => `${PAD.left + slot * i + slot / 2},${y(v)}`).join(" ");
            const colour = SERIES_COLOURS[si % SERIES_COLOURS.length];
            return (
              <g key={s.name}>
                <polyline points={pts} fill="none" stroke={colour} strokeWidth={2.5} strokeLinejoin="round" />
                {s.values.map((v, i) => (
                  <circle key={i} cx={PAD.left + slot * i + slot / 2} cy={y(v)} r={3.5} fill="#fff" stroke={colour} strokeWidth={2} />
                ))}
              </g>
            );
          })}

      {/* legend */}
      {spec.series.map((s, si) => {
        const lx = PAD.left + si * 120;
        const ly = H - 14;
        return (
          <g key={s.name}>
            <rect x={lx} y={ly - 9} width={12} height={12} fill={SERIES_COLOURS[si % SERIES_COLOURS.length]} rx={2} />
            <text x={lx + 18} y={ly + 1} fontSize={11} fill="#333">
              {s.name}
            </text>
          </g>
        );
      })}
    </svg>
  );
}
