"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowDown, ArrowUp } from "@phosphor-icons/react";
import { AnimatePresence, MotionConfig, motion } from "motion/react";
import { createAvatar } from "@dicebear/core";
import { notionists } from "@dicebear/collection";
import { cn } from "@/lib/utils";
import { levelFromXp } from "@/lib/levels";

/**
 * The leaderboard as a field, in three windows. Weekly and monthly plot XP in
 * the window against days practised in it; all-time plots lifetime XP against
 * the current day streak. Either way the y-axis is √-scaled so the top
 * learner cannot flatten everyone else onto the axis.
 *
 * Dots are faces: the account's Auth photo when it has one (mirrored onto the
 * profile doc by resolveProfile), otherwise a deterministic Notion-style
 * doodle generated locally from the uid (DiceBear `notionists`, CC0) — no
 * network fetch, and the same learner always gets the same face.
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
}

interface FieldChartProps {
  mode: FieldMode;
  rows: FieldRow[];
}

const MODE_COPY: Record<
  FieldMode,
  { title: string; xAxis: string; yAxis: string; above: string; right: string; strong: string; weak: string }
> = {
  weekly: {
    title: "XP vs days practised",
    xAxis: "Days practised this week",
    yAxis: "XP this week",
    above: "Above the line — more XP than those days predict",
    right: "Further right — more days practised this week",
    strong: "XP climbs with days practised — the week pays for showing up",
    weak: "Days are an open lane this week — big sessions still rule",
  },
  monthly: {
    title: "XP vs days practised",
    xAxis: "Days practised this month",
    yAxis: "XP this month",
    above: "Above the line — more XP than those days predict",
    right: "Further right — more days practised this month",
    strong: "XP climbs with days practised — the month pays for showing up",
    weak: "Days are an open lane this month — big sessions still rule",
  },
  alltime: {
    title: "XP vs streak",
    xAxis: "Day streak",
    yAxis: "Lifetime XP",
    above: "Above the line — more XP than that streak predicts",
    right: "Further right — a longer daily streak",
    strong: "XP climbs with streak — the field pays for showing up daily",
    weak: "Streaks are an open lane — the top is reachable without one",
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

function pearson(pts: { x: number; y: number }[]): number | null {
  const n = pts.length;
  if (n < 4) return null;
  const mx = pts.reduce((s, p) => s + p.x, 0) / n;
  const my = pts.reduce((s, p) => s + p.y, 0) / n;
  let cov = 0;
  let vx = 0;
  let vy = 0;
  for (const p of pts) {
    cov += (p.x - mx) * (p.y - my);
    vx += (p.x - mx) ** 2;
    vy += (p.y - my) ** 2;
  }
  if (vx === 0 || vy === 0) return null;
  return cov / Math.sqrt(vx * vy);
}

/** A three-point crown sitting just above the leader's dot. */
function crownPath(r: number): string {
  const b = -r - 4;
  return `M -6 ${b - 2} L -4 ${b - 7} L -1.6 ${b - 3.5} L 0 ${b - 8} L 1.6 ${b - 3.5} L 4 ${b - 7} L 6 ${b - 2} L 5 ${b} L -5 ${b} Z`;
}

/* Doodle backgrounds pull from the app's own skill-surface tints, so faces
   without a photo still sit on the palette. */
const DOODLE_BG = ["e9f9f0", "eaf3fb", "fef3e2", "f2edfe", "ffeceb"];

const springIn = { type: "spring", stiffness: 320, damping: 22 } as const;

export default function FieldChart({ mode, rows }: FieldChartProps) {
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

  /* One doodle per learner, generated once — used whenever there is no photo
     or the photo failed to load. */
  const doodles = useMemo(() => {
    const m = new Map<string, string>();
    for (const r of scored) {
      m.set(r.uid, createAvatar(notionists, { seed: r.uid, backgroundColor: DOODLE_BG }).toDataUri());
    }
    return m;
  }, [scored]);

  const faceFor = (row: FieldRow): string =>
    row.photo && !broken.has(row.uid) ? row.photo : (doodles.get(row.uid) ?? "");

  const width = box.w;
  const compact = width > 0 && width < 560;
  const height = Math.max(300, box.h);
  const M = compact
    ? { top: 26, right: 14, bottom: 44, left: 38 }
    : { top: 30, right: 30, bottom: 48, left: 50 };
  const innerW = Math.max(0, width - M.left - M.right);
  const innerH = height - M.top - M.bottom;

  const geometry = useMemo(() => {
    if (width === 0 || scored.length === 0) return null;
    const xOf = (r: FieldRow) => (mode === "alltime" ? r.streak : r.days);
    const maxXp = Math.max(...scored.map((r) => r.xp));
    const maxX = Math.max(...scored.map(xOf));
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

    // Big scores paint last so the top of the board sits on top of the pile;
    // your own dot paints last of all.
    const drawOrder = [...points].sort((a, b) =>
      a.row.isYou ? 1 : b.row.isYou ? -1 : a.row.xp - b.row.xp,
    );

    // Ticks are √-spaced (even on screen), then rounded to honest numbers.
    const yTicks = [...new Set([0.25, 0.5, 0.75, 1].map((t) => niceCeil(yMax * t * t * 0.999)))].filter(
      (v) => v <= yMax,
    );
    const xTicks = mode === "weekly" ? [1, 2, 3, 4, 5, 6, 7] : streakTicks(xMax);

    // Least-squares fit in data space, drawn as a sampled path because the
    // √ y-scale bends a straight line.
    const n = scored.length;
    const mx = scored.reduce((s, r) => s + xOf(r), 0) / n;
    const my = scored.reduce((s, r) => s + r.xp, 0) / n;
    const vx = scored.reduce((s, r) => s + (xOf(r) - mx) ** 2, 0);
    const slope = vx === 0 ? null : scored.reduce((s, r) => s + (xOf(r) - mx) * (r.xp - my), 0) / vx;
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

    const r = pearson(scored.map((p) => ({ x: xOf(p), y: p.xp })));

    // Third caption chip: streak record for all-time, pace for the windows.
    const maxStreak = Math.max(...scored.map((p) => p.streak));
    const paces = scored
      .filter((p) => xOf(p) > 0)
      .map((p) => p.xp / xOf(p))
      .sort((a, b) => a - b);
    const pace = paces.length ? Math.round(paces[Math.floor(paces.length / 2)] / 5) * 5 : 0;

    return { points, drawOrder, yTicks, xTicks, yPos, xPos, xMax, predict, trendPath, r, maxStreak, pace, xOf };
  }, [width, scored, compact, innerW, innerH, M.left, M.top, mode]);

  const activeUid = pinned ?? hover;
  const activePt = geometry?.points.find((p) => p.row.uid === activeUid) ?? null;
  const anchorPt =
    activePt ?? geometry?.points.find((p) => p.row.uid === anchorUid) ?? null;

  if (scored.length < 3) return null;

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
    /* The chart is the whole board, so the pane takes the whole screen: the
       header and caption keep their natural height and the plot flexes into
       everything in between. */
    <MotionConfig reducedMotion="user">
      <section className="pane flex min-h-[min(calc(100dvh-230px),860px)] flex-col p-5 max-md:min-h-[min(calc(100dvh-250px),700px)] max-md:p-4">
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="text-[11px] font-black uppercase tracking-[0.16em] text-muted">The field</p>
            <h2 className="mt-1 text-xl font-black tracking-tight text-foreground max-md:text-lg">
              {copy.title}
            </h2>
            <div className="mt-2 space-y-1">
              <p className="flex items-center gap-1.5 text-xs font-semibold text-muted">
                <span className="h-px w-4 shrink-0 border-t border-dashed border-muted" aria-hidden />
                {copy.above}
              </p>
              <p className="flex items-center gap-1.5 text-xs font-semibold text-muted">
                <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-border" aria-hidden />
                {copy.right}
              </p>
            </div>
          </div>
          <p className="shrink-0 text-[11px] font-bold tabular-nums text-muted">
            top {scored.length} learners
          </p>
        </div>

        <div
          /* The svg is absolutely positioned so its size can never feed back
             into the flex measurement it is derived from. */
          ref={containerRef}
          className="relative mt-4 min-h-[300px] flex-1"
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
              <text
                x={M.left + innerW / 2}
                y={height - 6}
                textAnchor="middle"
                className="fill-muted text-[9px] font-black uppercase tracking-[0.16em]"
              >
                {copy.xAxis}
              </text>
              <text
                transform={`translate(${compact ? 10 : 12} ${M.top + innerH / 2}) rotate(-90)`}
                textAnchor="middle"
                className="fill-muted text-[9px] font-black uppercase tracking-[0.16em]"
              >
                {copy.yAxis}
              </text>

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
                    <circle r={p.r} fill="var(--color-surface)" />
                    <image
                      href={faceFor(p.row)}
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
                    <circle
                      r={p.r}
                      fill="none"
                      stroke={
                        p.row.rank === 1
                          ? "var(--color-gold)"
                          : p.row.isYou
                            ? "var(--color-primary)"
                            : "rgb(0 0 0 / 0.1)"
                      }
                      strokeWidth={p.row.rank === 1 || p.row.isYou ? 2 : 1}
                    />
                    {p.row.isYou && (
                      <text
                        y={p.r + 14}
                        textAnchor="middle"
                        paintOrder="stroke"
                        stroke="#fff"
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
                      {/* eslint-disable-next-line @next/next/no-img-element -- avatar is a data URI or a tiny auth photo; next/image adds nothing here */}
                      <img
                        src={faceFor(activePt.row)}
                        alt=""
                        className="h-8 w-8 shrink-0 rounded-full object-cover ring-1 ring-black/[0.06]"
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

        {geometry && (
          <>
            <p className="mt-3 text-center text-[13px] font-black tracking-tight text-foreground">
              {geometry.r != null && geometry.r >= 0.35 ? copy.strong : copy.weak}
            </p>
            <div className="mt-2 flex flex-wrap items-center justify-center gap-2">
              {geometry.r != null && (
                <span className="rounded-full bg-surface px-3 py-1 text-[11px] font-bold tabular-nums text-muted ring-1 ring-black/[0.06]">
                  r={geometry.r.toFixed(2)}
                </span>
              )}
              <span className="rounded-full bg-surface px-3 py-1 text-[11px] font-bold tabular-nums text-muted ring-1 ring-black/[0.06]">
                n={scored.length}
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
