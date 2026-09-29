"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowDown, ArrowUp } from "@phosphor-icons/react";
import { AnimatePresence, MotionConfig, motion } from "motion/react";
import { cn } from "@/lib/utils";
import { levelFromXp } from "@/lib/levels";
import Avatar, { initialsOf, tintFor } from "./avatar";
import SeasonClock, { type BoardWindow } from "./season-clock";

/**
 * The leaderboard as a field, in three windows. Weekly and monthly plot XP in
 * the window against days practised in it; all-time plots lifetime XP against
 * the current day streak. Either way the y-axis is √-scaled so the top
 * learner cannot flatten everyone else onto the axis.
 *
 * Dots are faces — see `avatar.tsx`, shared with the standing strip so a
 * learner is never two different people on one screen. The top three wear
 * medal rings, and are named in a row above the plot — the head of the race
 * bunches up at the right edge, where labels on the dots would collide.
 *
 * Most learners are outside the top N, so the caller's own row arrives
 * appended and flagged `inField: false`. It is plotted like any other dot —
 * that dot is the whole reason the page is about you — but it is kept out of
 * the statistics: the trend line, r and pace describe *the field*, and one
 * point far below it would bend all three.
 *
 * The dashed line is a least-squares fit through the field: above it means
 * more XP than that streak predicts. There is no promotion cut on a lifetime
 * board, only the relationship between showing up and getting somewhere.
 *
 * Motion: dots arrive on staggered springs and grow on hover; the tooltip is
 * a spring popover. All of it collapses to fades under `prefers-reduced-
 * motion` via MotionConfig.
 */

export type FieldMode = "weekly" | "monthly" | "alltime";

interface FieldRow {
  uid: string;
  name: string;
  /** XP inside the board's window (week / month / lifetime). */
  xp: number;
  rank: number;
  /** Days practised inside the window — the x-axis for weekly/monthly. */
  days: number;
  /** Current day streak — the x-axis for all-time. */
  streak: number;
  photo: string;
  /** Lifetime XP, whatever the window — level in the tooltip reads this. */
  lifetimeXp: number;
  isYou: boolean;
  /** False for the caller's row when the top-N left them out. */
  inField: boolean;
}

interface FieldChartProps {
  mode: FieldMode;
  rows: FieldRow[];
  /** Which window this board covers, and when it closes. */
  window: BoardWindow;
  /** Everyone ranked in the window, so the field can say what it is a top of. */
  total?: number;
}

const MODE_COPY: Record<FieldMode, { title: string; above: string }> = {
  weekly: {
    title: "XP vs days practised",
    above: "Above the line — more XP than those days predict",
  },
  monthly: {
    title: "XP vs days practised",
    above: "Above the line — more XP than those days predict",
  },
  alltime: {
    title: "XP vs streak",
    above: "Above the line — more XP than that streak predicts",
  },
};

interface FieldPoint {
  row: FieldRow;
  x: number;
  y: number;
  r: number;
}

/** Deterministic per-learner jitter so dots do not reshuffle between renders. */
function hash01(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return ((h >>> 0) % 1000) / 1000;
}

function niceCeil(v: number): number {
  const p = 10 ** Math.floor(Math.log10(Math.max(v, 1)));
  for (const m of [1, 1.2, 1.5, 2, 2.5, 3, 4, 5, 6, 8]) {
    if (m * p >= v) return m * p;
  }
  return 10 * p;
}

function fmtXp(v: number): string {
  if (v >= 1000) {
    const k = v / 1000;
    return `${Number.isInteger(k) ? k : k.toFixed(1)}K`;
  }
  return String(Math.round(v));
}

/** Integer x ticks: the first step that keeps the axis under nine labels. */
function streakTicks(max: number): number[] {
  const step = [1, 2, 5, 10, 20, 25, 50, 100].find((s) => max / s <= 8) ?? 100;
  const ticks: number[] = [];
  for (let t = step; t <= max; t += step) ticks.push(t);
  return ticks;
}

/** Ring and badge colours for the podium; everyone else gets a hairline. */
const MEDAL: Record<number, string> = {
  1: "var(--color-gold)",
  2: "#a3acb7",
  3: "#bf8a5f",
};

/** A three-point crown sitting just above the leader's dot. */
function crownPath(r: number): string {
  const b = -r - 4;
  return `M -6 ${b - 2} L -4 ${b - 7} L -1.6 ${b - 3.5} L 0 ${b - 8} L 1.6 ${b - 3.5} L 4 ${b - 7} L 6 ${b - 2} L 5 ${b} L -5 ${b} Z`;
}

const springIn = { type: "spring", stiffness: 320, damping: 22 } as const;

/**
 * The chart is the whole board, so it takes the whole screen: the pane's
 * header and caption keep their natural height and the plot flexes into
 * everything in between. The subtracted figure is the page chrome above it —
 * navbar, page header, and the standing strip — so the loading skeleton has
 * to reuse the same value or the board jumps on arrival.
 */
export const CHART_MIN_H =
  "min-h-[max(600px,min(calc(100dvh-250px),880px))] max-md:min-h-[max(520px,min(calc(100dvh-330px),700px))]";

export default function FieldChart({ mode, rows, window: boardWindow, total }: FieldChartProps) {
  const copy = MODE_COPY[mode];
  const containerRef = useRef<HTMLDivElement>(null);
  const [box, setBox] = useState({ w: 0, h: 0 });
  const [hover, setHover] = useState<string | null>(null);
  const [pinned, setPinned] = useState<string | null>(null);
  /* The last dot that ever showed the tooltip — kept so the popover's anchor
     holds its position while the exit animation plays. */
  const [anchorUid, setAnchorUid] = useState<string | null>(null);
  const [broken, setBroken] = useState<ReadonlySet<string>>(new Set());

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const ro = new ResizeObserver(([entry]) =>
      setBox({ w: entry.contentRect.width, h: entry.contentRect.height }),
    );
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const scored = useMemo(() => rows.filter((r) => r.xp > 0), [rows]);

  /** The photo when it has one that loads; initials are drawn otherwise. */
  const photoFor = (row: FieldRow): string =>
    row.photo && !broken.has(row.uid) ? row.photo : "";

  const width = box.w;
  const compact = width > 0 && width < 560;
  const height = Math.max(380, box.h);
  const M = compact
    ? { top: 26, right: 14, bottom: 28, left: 34 }
    : { top: 30, right: 30, bottom: 32, left: 44 };
  const innerW = Math.max(0, width - M.left - M.right);
  const innerH = height - M.top - M.bottom;

  const geometry = useMemo(() => {
    if (width === 0) return null;
    const xOf = (r: FieldRow) => (mode === "alltime" ? r.streak : r.days);
    /* The axes must contain every dot, including the caller's appended one;
       everything below the plotting block describes the field alone. */
    const field = scored.filter((r) => r.inField);
    const stat = field.length >= 3 ? field : scored;
    /* An empty board still draws its axes. A grid with no dots on it says
       "nobody has scored yet" better than any sentence, where a blank pane
       just reads as a chart that failed to load. 100 XP across a week is the
       shape of a first week, so the empty axes are the ones the first learner
       will actually land on. */
    const maxXp = scored.length ? Math.max(...scored.map((r) => r.xp)) : 100;
    const maxX = scored.length ? Math.max(...scored.map(xOf)) : 7;
    const yMax = niceCeil(maxXp * 1.12);
    // A week is always a seven-day axis; the other windows scale to the data.
    const xMax = mode === "weekly" ? 7.6 : Math.max(7, Math.ceil(maxX * 1.15));
    const yPos = (xp: number) => M.top + (1 - Math.sqrt(Math.max(0, xp) / yMax)) * innerH;
    const xPos = (s: number) => M.left + (s / xMax) * innerW;

    const jitterUnits = Math.max(0.3, xMax * 0.015);
    const baseR = compact ? 10 : 13;
    const points: FieldPoint[] = scored.map((row) => {
      const jitter = (hash01(row.uid) - 0.5) * 2 * jitterUnits;
      const s = Math.min(xMax * 0.99, Math.max(jitterUnits, xOf(row) + jitter));
      return {
        row,
        x: xPos(s),
        y: yPos(row.xp),
        r: baseR + (compact ? 3.5 : 5.5) * Math.sqrt(row.xp / maxXp) + (row.isYou ? 2 : 0),
      };
    });

    // Big scores paint last so the top of the board sits on top of the pile,
    // the podium above that, and your own dot last of all.
    const layer = (r: FieldRow) => (r.isYou ? 2 : r.rank <= 3 ? 1 : 0);
    const drawOrder = [...points].sort(
      (a, b) => layer(a.row) - layer(b.row) || a.row.xp - b.row.xp,
    );

    // Ticks are √-spaced (even on screen), then rounded to honest numbers.
    const yTicks = [...new Set([0.25, 0.5, 0.75, 1].map((t) => niceCeil(yMax * t * t * 0.999)))].filter(
      (v) => v <= yMax,
    );
    const xTicks = mode === "weekly" ? [1, 2, 3, 4, 5, 6, 7] : streakTicks(xMax);

    // Least-squares fit in data space, drawn as a sampled path because the
    // √ y-scale bends a straight line.
    /* Three points minimum, as before — the chart used to refuse to render
       below that, so the line has never been drawn through fewer. Two define
       a line but not a trend, and zero define NaN, which the sampled path
       below would happily emit as `M NaN NaN`. */
    const n = stat.length;
    const mx = n ? stat.reduce((s, r) => s + xOf(r), 0) / n : 0;
    const my = n ? stat.reduce((s, r) => s + r.xp, 0) / n : 0;
    const vx = stat.reduce((s, r) => s + (xOf(r) - mx) ** 2, 0);
    const slope =
      n < 3 || vx === 0
        ? null
        : stat.reduce((s, r) => s + (xOf(r) - mx) * (r.xp - my), 0) / vx;
    const intercept = slope == null ? null : my - slope * mx;
    const predict =
      slope == null || intercept == null ? null : (s: number) => intercept + slope * s;

    let trendPath: string | null = null;
    if (predict) {
      const seg: string[] = [];
      for (let i = 0; i <= 32; i++) {
        const s = (i / 32) * xMax;
        const v = predict(s);
        if (v < 0 || v > yMax) continue;
        seg.push(`${seg.length === 0 ? "M" : "L"} ${xPos(s).toFixed(1)} ${yPos(v).toFixed(1)}`);
      }
      if (seg.length >= 2) trendPath = seg.join(" ");
    }

    // Third caption chip: streak record for all-time, pace for the windows.
    const maxStreak = stat.length ? Math.max(...stat.map((p) => p.streak)) : 0;
    const paces = stat
      .filter((p) => xOf(p) > 0)
      .map((p) => p.xp / xOf(p))
      .sort((a, b) => a - b);
    const pace = paces.length ? Math.round(paces[Math.floor(paces.length / 2)] / 5) * 5 : 0;

    return { points, drawOrder, yTicks, xTicks, yPos, xPos, xMax, predict, trendPath, maxStreak, pace, xOf, fieldSize: field.length };
  }, [width, scored, compact, innerW, innerH, M.left, M.top, mode]);

  const activeUid = pinned ?? hover;
  const leaders = scored.filter((r) => r.inField && r.rank <= 3).sort((a, b) => a.rank - b.rank);
  /* On a crowded field your own dot is one face among sixty, so you lead the
     row whenever the podium does not already name you. */
  const youRow = scored.find((r) => r.isYou && !(r.inField && r.rank <= 3)) ?? null;
  const chips = youRow ? [youRow, ...leaders] : leaders;
  const activePt = geometry?.points.find((p) => p.row.uid === activeUid) ?? null;
  const anchorPt =
    activePt ?? geometry?.points.find((p) => p.row.uid === anchorUid) ?? null;

  const tooltipLeft = anchorPt ? Math.min(Math.max(anchorPt.x, 124), Math.max(width - 124, 124)) : 0;
  const tooltipAbove = anchorPt ? anchorPt.y - anchorPt.r - 12 > 140 : true;

  const trendDiff =
    activePt && geometry?.predict
      ? Math.round(activePt.row.xp - geometry.predict(geometry.xOf(activePt.row)))
      : null;
  const activeLevel = activePt ? levelFromXp(activePt.row.lifetimeXp) : null;
  const activeDaysText = activePt
    ? mode === "weekly"
      ? `${activePt.row.days}/7 days`
      : mode === "monthly"
        ? `${activePt.row.days} ${activePt.row.days === 1 ? "day" : "days"} this month`
        : activePt.row.streak > 0
          ? `${activePt.row.streak}-day streak`
          : "no streak going"
    : "";

  return (
    <MotionConfig reducedMotion="user">
      <section className={`pane flex flex-col p-5 max-md:p-4 ${CHART_MIN_H}`}>
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 className="text-xl font-black tracking-tight text-foreground max-md:text-lg">
              {copy.title}
            </h2>
            <p className="mt-2 flex items-center gap-1.5 text-xs font-semibold text-muted">
              <span className="h-px w-4 shrink-0 border-t border-dashed border-muted" aria-hidden />
              {copy.above}
            </p>
          </div>
          <SeasonClock window={boardWindow} />
        </div>

        {chips.length > 0 && (
          <div className="mt-4 flex flex-wrap items-center gap-2.5">
            {chips.map((r) => (
              <button
                key={r.uid}
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setAnchorUid(r.uid);
                  setPinned((cur) => (cur === r.uid ? null : r.uid));
                }}
                className={cn(
                  "flex items-center gap-2.5 rounded-full py-1.5 pl-1.5 pr-4 ring-1 transition-colors",
                  r === youRow
                    ? "bg-primary/10 ring-primary/40 hover:bg-primary/15 mr-2"
                    : activeUid === r.uid
                      ? "bg-surface ring-foreground/20"
                      : "ring-border hover:bg-surface",
                )}
              >
                <span className="relative">
                  <Avatar id={r.uid} name={r.name} photo={photoFor(r)} size={34} />
                  {MEDAL[r.rank] && r !== youRow && (
                    <span
                      className="absolute -bottom-1 -right-1 flex h-4 w-4 items-center justify-center rounded-full text-[9px] font-black text-white ring-2 ring-background"
                      style={{ background: MEDAL[r.rank] }}
                    >
                      {r.rank}
                    </span>
                  )}
                </span>
                <span className="max-w-[10rem] truncate text-sm font-bold tracking-tight text-foreground">
                  {r.isYou ? "You" : r.name}
                </span>
                {r === youRow && (
                  <span className="text-[13px] font-black tabular-nums text-primary">
                    #{r.rank.toLocaleString()}
                  </span>
                )}
                <span className="text-[13px] font-bold tabular-nums text-muted">
                  {fmtXp(r.xp)} XP
                </span>
              </button>
            ))}
          </div>
        )}

        <div
          /* The svg is absolutely positioned so its size can never feed back
             into the flex measurement it is derived from. */
          ref={containerRef}
          className="relative mt-4 min-h-[380px] flex-1"
          onClick={() => setPinned(null)}
        >
          {geometry && (
            <svg
              width={width}
              height={height}
              className="absolute inset-0"
              aria-hidden={false}
              role="group"
            >
              {/* grid */}
              {geometry.yTicks.map((t) => (
                <g key={t}>
                  <line
                    x1={M.left}
                    x2={width - M.right}
                    y1={geometry.yPos(t)}
                    y2={geometry.yPos(t)}
                    stroke="var(--color-border)"
                    strokeOpacity="0.8"
                  />
                  <text
                    x={M.left - 8}
                    y={geometry.yPos(t) + 3}
                    textAnchor="end"
                    className="fill-muted text-[10px] font-semibold tabular-nums"
                  >
                    {fmtXp(t)}
                  </text>
                </g>
              ))}
              {geometry.xTicks.map((s) => (
                <g key={s}>
                  <line
                    x1={geometry.xPos(s)}
                    x2={geometry.xPos(s)}
                    y1={M.top}
                    y2={height - M.bottom}
                    stroke="var(--color-border)"
                    strokeOpacity="0.4"
                  />
                  <text
                    x={geometry.xPos(s)}
                    y={height - M.bottom + 16}
                    textAnchor="middle"
                    className="fill-muted text-[10px] font-semibold tabular-nums"
                  >
                    {s}
                  </text>
                </g>
              ))}
              <line
                x1={M.left}
                x2={width - M.right}
                y1={height - M.bottom}
                y2={height - M.bottom}
                stroke="var(--color-border)"
              />

              {/* the trend — what a streak of that length usually earns */}
              {geometry.trendPath && (
                <path
                  d={geometry.trendPath}
                  fill="none"
                  stroke="var(--color-foreground)"
                  strokeOpacity="0.35"
                  strokeWidth="1.5"
                  strokeDasharray="7 6"
                  className="field-fade-in"
                />
              )}

              {/* crosshair for the hovered learner */}
              {activePt && (
                <g aria-hidden>
                  <line
                    x1={M.left}
                    x2={activePt.x}
                    y1={activePt.y}
                    y2={activePt.y}
                    stroke="var(--color-foreground)"
                    strokeOpacity="0.3"
                    strokeDasharray="2 5"
                  />
                  <line
                    x1={activePt.x}
                    x2={activePt.x}
                    y1={activePt.y}
                    y2={height - M.bottom}
                    stroke="var(--color-foreground)"
                    strokeOpacity="0.3"
                    strokeDasharray="2 5"
                  />
                </g>
              )}

              {/* learners */}
              {geometry.drawOrder.map((p, i) => (
                <g
                  /* Position via the SVG transform attribute; the motion group
                     inside only ever scales, so the two transforms never
                     fight and hit-testing stays on the dot. */
                  key={p.row.uid || `dot-${i}`}
                  transform={`translate(${p.x} ${p.y})`}
                >
                  <motion.g
                    className="field-dot-hit"
                    initial={{ scale: 0, opacity: 0 }}
                    animate={{ scale: 1, opacity: 1 }}
                    transition={{ ...springIn, delay: Math.min(i, 24) * 0.028 + 0.1 }}
                    whileHover={{ scale: 1.16 }}
                    whileTap={{ scale: 0.94 }}
                    role="img"
                    tabIndex={0}
                    aria-label={`${p.row.isYou ? "You" : p.row.name} — rank ${p.row.rank}, ${p.row.xp.toLocaleString()} XP, ${
                      mode === "alltime"
                        ? `${p.row.streak}-day streak`
                        : `${p.row.days} ${p.row.days === 1 ? "day" : "days"} practised`
                    }`}
                    onMouseEnter={() => {
                      setHover(p.row.uid);
                      setAnchorUid(p.row.uid);
                    }}
                    onMouseLeave={() => setHover(null)}
                    onFocus={() => {
                      setHover(p.row.uid);
                      setAnchorUid(p.row.uid);
                    }}
                    onBlur={() => setHover(null)}
                    onClick={(e) => {
                      e.stopPropagation();
                      setPinned((cur) => (cur === p.row.uid ? null : p.row.uid));
                    }}
                  >
                    <defs>
                      <clipPath id={`fc-clip-${i}`}>
                        <circle r={p.r} />
                      </clipPath>
                    </defs>
                    {p.row.isYou && (
                      <circle
                        r={p.r + 5}
                        fill="none"
                        stroke="var(--color-primary)"
                        strokeOpacity="0.4"
                        strokeWidth="2.5"
                      />
                    )}
                    {photoFor(p.row) ? (
                      <>
                        <circle r={p.r} fill="var(--color-surface)" />
                        <image
                          href={photoFor(p.row)}
                          x={-p.r}
                          y={-p.r}
                          width={p.r * 2}
                          height={p.r * 2}
                          preserveAspectRatio="xMidYMid slice"
                          clipPath={`url(#fc-clip-${i})`}
                          onError={() =>
                            setBroken((prev) => {
                              if (prev.has(p.row.uid)) return prev;
                              const next = new Set(prev);
                              next.add(p.row.uid);
                              return next;
                            })
                          }
                        />
                      </>
                    ) : (
                      <>
                        <circle r={p.r} className={tintFor(p.row.uid).bg} />
                        <text
                          dy="0.35em"
                          textAnchor="middle"
                          className={cn(
                            "pointer-events-none select-none font-black",
                            tintFor(p.row.uid).ink,
                          )}
                          style={{ fontSize: Math.max(8, p.r * 0.8), letterSpacing: "-0.02em" }}
                        >
                          {initialsOf(p.row.name)}
                        </text>
                      </>
                    )}
                    <circle
                      r={p.r}
                      fill="none"
                      stroke={
                        MEDAL[p.row.rank] ??
                        (p.row.isYou ? "var(--color-primary)" : "var(--color-border)")
                      }
                      strokeWidth={MEDAL[p.row.rank] || p.row.isYou ? 2.5 : 1.5}
                    />
                    {MEDAL[p.row.rank] && (
                      <g transform={`translate(${p.r * 0.72} ${p.r * 0.72})`}>
                        <circle r={7} fill={MEDAL[p.row.rank]} stroke="var(--color-background)" strokeWidth="1.5" />
                        <text
                          dy="0.35em"
                          textAnchor="middle"
                          className="pointer-events-none select-none fill-white text-[9px] font-black"
                        >
                          {p.row.rank}
                        </text>
                      </g>
                    )}
                    {p.row.isYou && (
                      <text
                        y={p.r + 14}
                        textAnchor="middle"
                        paintOrder="stroke"
                        stroke="var(--color-background)"
                        strokeWidth="3"
                        className="pointer-events-none select-none fill-primary text-[9px] font-black uppercase tracking-[0.14em]"
                      >
                        You
                      </text>
                    )}
                    {p.row.rank === 1 && <path d={crownPath(p.r)} fill="var(--color-gold)" />}
                  </motion.g>
                </g>
              ))}
            </svg>
          )}

          {/* tooltip — spring popover, anchored by a wrapper that outlives it
              so the exit animation plays in place */}
          {anchorPt && (
            <div
              className="pointer-events-none absolute z-10"
              style={{
                left: tooltipLeft,
                top: tooltipAbove ? anchorPt.y - anchorPt.r - 12 : anchorPt.y + anchorPt.r + 12,
                transform: tooltipAbove ? "translate(-50%, -100%)" : "translate(-50%, 0)",
              }}
            >
              <AnimatePresence>
                {activePt && (
                  <motion.div
                    key={activePt.row.uid}
                    className="pane pane-overlay w-60 p-3"
                    style={{ transformOrigin: tooltipAbove ? "bottom center" : "top center" }}
                    initial={{ opacity: 0, scale: 0.92 }}
                    animate={{ opacity: 1, scale: 1 }}
                    exit={{ opacity: 0, scale: 0.96 }}
                    transition={{ type: "spring", stiffness: 480, damping: 32 }}
                  >
                    <div className="flex items-center gap-2.5">
                      <Avatar
                        id={activePt.row.uid}
                        name={activePt.row.name}
                        photo={photoFor(activePt.row)}
                        size={32}
                      />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-[13px] font-bold tracking-tight text-foreground">
                          {activePt.row.isYou ? "You" : activePt.row.name}
                        </span>
                        {activeLevel && (
                          <span className="block text-[10px] font-semibold text-muted">
                            Level {activeLevel.level} · {activeLevel.title}
                          </span>
                        )}
                      </span>
                      <span className="shrink-0 text-sm font-black tabular-nums text-foreground">
                        #{activePt.row.rank}
                      </span>
                    </div>
                    <p className="mt-2.5 text-xs font-semibold tabular-nums text-muted">
                      <strong className="font-black text-foreground">
                        {activePt.row.xp.toLocaleString()}
                      </strong>{" "}
                      XP · {activeDaysText}
                    </p>
                    {trendDiff != null && (
                      <p
                        className={cn(
                          "mt-2 flex items-center gap-1 text-[10px] font-black uppercase tracking-[0.12em]",
                          trendDiff >= 0 ? "text-primary" : "text-muted",
                        )}
                      >
                        {trendDiff >= 0 ? (
                          <ArrowUp size={10} weight="bold" />
                        ) : (
                          <ArrowDown size={10} weight="bold" />
                        )}
                        {Math.abs(trendDiff).toLocaleString()} XP {trendDiff >= 0 ? "above" : "below"}{" "}
                        the line
                      </p>
                    )}
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          )}
        </div>

        {/* No chips on an empty board: "n=0" and "pace ~ 0 XP / active day"
            are statements about nobody, and a pace of zero is the one number
            here that could be read as a fact about the reader. */}
        {geometry && scored.length > 0 && (
          <>
            <div className="mt-3 flex flex-wrap items-center justify-center gap-2">
              <span className="rounded-full bg-surface px-3 py-1 text-[11px] font-bold tabular-nums text-muted ring-1 ring-black/[0.06]">
                {total && total > geometry.fieldSize
                  ? `top ${geometry.fieldSize} of ${total.toLocaleString()}`
                  : `n=${geometry.fieldSize}`}
              </span>
              <span className="rounded-full bg-surface px-3 py-1 text-[11px] font-bold tabular-nums text-muted ring-1 ring-black/[0.06]">
                {mode === "alltime"
                  ? `longest streak ${geometry.maxStreak} ${geometry.maxStreak === 1 ? "day" : "days"}`
                  : `pace ≈ ${geometry.pace} XP / active day`}
              </span>
            </div>
          </>
        )}
      </section>
    </MotionConfig>
  );
}
