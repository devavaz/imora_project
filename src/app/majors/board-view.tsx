"use client";

import { useEffect, useMemo, useRef, useState } from "react";

import { cn } from "@/lib/utils";
import { clusterOf, say, type ClusterSlug, type Lang, type Major } from "@/data/majors/layout";
import { AXIS_W, NODE_H, NODE_W, layoutYears } from "@/data/majors/board";

/**
 * The map view: every major that survived the filters, placed on a years scale.
 *
 * See `data/majors/board.ts` for why there are no connecting lines and why x
 * carries an ordering rather than an axis. What is here is the drawing: a
 * washed band per year, and the neighbourhood reveal that stands in for a
 * legend — pointing at a plate dims every field but its own, so the tints
 * become readable on demand instead of from a key nobody looks at twice.
 *
 * The board owns its own scroller so that the **years rail can sit outside
 * it**. Inside, the labels scroll away with the plates, and on a board twice
 * the height of the frame a reader loses the one thing the picture is about.
 * Each label is clamped between the top of the frame and the foot of its own
 * band, which is `position: sticky` computed by hand — the plates are
 * absolutely positioned, so there is no flow for the real thing to stick to.
 * Same reason the career map nudges its axis by `scrollTop`.
 *
 * ## Zoom
 *
 * `zoom` is owned by the catalogue, because the buttons sit on its toolbar
 * rather than over the board — the career map floats them in its top-right
 * corner, and this board has no free corner to float them in: the grid is
 * packed eight across from the first row down, so anything laid over it covers
 * a plate. The toolbar has the room the view switch used to take.
 *
 * Two things do **not** scale with the plates, and both are chrome rather than
 * data: the years rail keeps its width (a 52px rail at 0.6 is 31px, which no
 * label fits in) and the band strips keep running the full width of the card.
 * That is what `pad` and `stageW` are for — the plates are pushed clear of the
 * rail by whatever the zoom took off it, and the drawn space is widened as the
 * zoom falls so the wash and its rules never stop mid-card with white beside
 * them. Same argument as the career map's `span`.
 */

const COPY = {
  yrs: { uz: "yil", en: "yrs" },
  count: { uz: "ta", en: "" },
} as const;

export function BoardView({
  majors,
  lang,
  zoom,
  selectedId,
  seen,
  fits,
  onSelect,
}: {
  /** Already filtered — the board lays out what it is given. */
  majors: Major[];
  lang: Lang;
  /** 1 is the authored size. Owned by the catalogue — see the note above. */
  zoom: number;
  selectedId: string | null;
  seen: readonly string[];
  fits: Map<string, number> | null;
  onSelect: (id: string) => void;
}) {
  const board = useMemo(() => layoutYears(majors), [majors]);
  const [hovered, setHovered] = useState<ClusterSlug | null>(null);

  const [scroll, setScroll] = useState(0);
  const scroller = useRef<HTMLDivElement>(null);

  /* The scroller's own width, watched rather than read once: the card is a
   * share of the viewport, so it moves for reasons a window resize does not
   * cover — the sale bar being dismissed, the filter sheet opening. */
  const [viewW, setViewW] = useState(0);
  useEffect(() => {
    const el = scroller.current;
    if (!el) return;
    const ro = new ResizeObserver(([entry]) => setViewW(entry.contentRect.width));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  /* What the zoom takes off the rail, given back to the plates so the first
   * column never slides under it. */
  const pad = AXIS_W * (1 - zoom);
  /* The drawn space: the board, or the card — whichever is wider once scaled. */
  const stageW = Math.max(board.width, (viewW - pad) / (zoom || 1));

  return (
    <div className="relative h-full overflow-hidden rounded-xl bg-card shadow-sm ring-1 ring-foreground/10">
      <div
        ref={scroller}
        onScroll={(e) => setScroll(e.currentTarget.scrollTop)}
        className="mm-plot h-full overflow-auto"
      >
        <div style={{ width: stageW * zoom + pad, height: board.height * zoom }}>
          <div
            className="relative origin-top-left"
            style={{
              width: stageW,
              height: board.height,
              marginLeft: pad,
              transform: `scale(${zoom})`,
            }}
          >
            {board.rows.map((r, i) => (
              <div
                key={r.band}
                aria-hidden
                className="absolute inset-x-0"
                style={{
                  top: r.top,
                  height: r.height,
                  background:
                    i % 2
                      ? "color-mix(in oklab, var(--color-foreground) 3%, transparent)"
                      : "transparent",
                  borderTop: i === 0 ? undefined : "1px solid var(--color-border)",
                }}
              />
            ))}
            {board.majors.map(({ major, px, py }) => {
              const cluster = clusterOf(major.cluster);
              const fitPct = fits?.get(major.id);
              return (
                <button
                  key={major.id}
                  type="button"
                  onClick={() => onSelect(major.id)}
                  onMouseEnter={() => setHovered(major.cluster)}
                  onMouseLeave={() => setHovered(null)}
                  onFocus={() => setHovered(major.cluster)}
                  onBlur={() => setHovered(null)}
                  data-active={major.id === selectedId}
                  data-muted={hovered !== null && hovered !== major.cluster}
                  aria-pressed={major.id === selectedId}
                  aria-label={`${say(major.name, lang)} — ${say(cluster.name, lang)}, ${major.years} ${say(COPY.yrs, lang)}${fitPct != null ? `, ${fitPct}%` : ""}`}
                  style={
                    {
                      "--cluster": cluster.color,
                      "--fit": fitPct ?? 0,
                      left: px,
                      top: py,
                      width: NODE_W,
                      minHeight: NODE_H,
                    } as React.CSSProperties
                  }
                  className={cn(
                    "mm-node mm-node-plot text-foreground shadow-sm ring-1 ring-foreground/10 outline-none",
                    "hover:shadow-md hover:ring-foreground/20 focus-visible:ring-2 focus-visible:ring-primary",
                    major.id === selectedId && "shadow-md ring-2",
                  )}
                >
                  {fitPct != null && <span aria-hidden className="mm-fit" />}
                  <span className="mm-node-name font-semibold tracking-tight">
                    {say(major.name, lang)}
                  </span>
                  <span className="mm-node-meta text-muted-foreground">
                    <span className="tabular-nums">
                      {major.years} {say(COPY.yrs, lang)}
                    </span>
                    <span aria-hidden className="opacity-40">
                      ·
                    </span>
                    <span className="tabular-nums opacity-80">{"$".repeat(major.cost)}</span>
                  </span>
                  {seen.includes(major.id) && (
                    <span
                      aria-hidden
                      className="absolute right-1.5 top-1.5 h-1.5 w-1.5 rounded-full bg-foreground/25"
                    />
                  )}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* The years rail, over the scroller rather than inside it. It keeps its
          width at every zoom — see the note at the top of the file. */}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-y-0 left-0 border-r border-border bg-card/85 backdrop-blur-sm"
        style={{ width: AXIS_W }}
      />
      {board.rows.map((r) => {
        /* Clamped between the frame's top and the foot of its own band: the
         * label leads its plates in, holds while they pass, and is pushed out
         * by the next band rather than overlapping it. */
        const raw = r.top * zoom - scroll;
        const floor = (r.top + r.height) * zoom - LABEL_H - scroll;
        if (floor < 0) return null;
        return (
          <div
            key={`label-${r.band}`}
            className="pointer-events-none absolute text-right"
            style={{
              left: 0,
              width: AXIS_W - 10,
              top: Math.max(0, Math.min(raw, floor)) + 10,
            }}
          >
            <div className="text-xs font-semibold leading-none tracking-tight">
              {say(r.label, lang)}
            </div>
            <div className="mt-1 text-[10px] leading-none tabular-nums text-muted-foreground">
              {r.count}
            </div>
          </div>
        );
      })}
    </div>
  );
}

/** Height of a rail label, for the clamp above. Two lines at 12 and 10px. */
const LABEL_H = 30;
