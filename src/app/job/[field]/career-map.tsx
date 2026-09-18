"use client";

import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Dialog } from "@base-ui/react/dialog";
import { ArrowLeft, Minus, Plus, ShieldCheck, Star } from "@phosphor-icons/react";

import LessonProvenance from "@/components/lesson/LessonProvenance";
import { cn } from "@/lib/utils";
import {
  AXIS_W,
  BANDS,
  KIND_META,
  MAP_H,
  NODE_H,
  NODE_W,
  bandOf,
  boardWidth,
  formatUsd,
  jobHeadline,
  say,
  type Edge,
  type Field,
  type JobKind,
  type Lang,
} from "@/data/kasb/layout";
import type { TeaserJob } from "@/lib/kasb/body";
import { COUNTRY_CODE, peakPay } from "@/data/kasb/pay";
import { fieldCopy } from "@/data/kasb/field-copy";
import { sourcedIdsOf, type KasbSource } from "@/data/kasb/sources-core";
import { useKasbLang } from "@/components/kasb/lang-switch";
import { useKasbIntent } from "@/hooks/useKasbIntent";
import type { Intent } from "@/lib/kasb/intent-core";
import { JobPanel } from "./job-panel";

type Filter = "all" | JobKind;

/**
 * The kind filter, at the foot of the board and set as a legend rather than a
 * control.
 *
 * It was a segmented tab row in the top-right corner, which is the shape the
 * app switches *pages* with — so a row of chrome that reads as navigation sat
 * over a board it only tints. And the three kinds already have a legend: the
 * colour down the left edge of every plate. Printing the same three words in
 * the same three colours twice, once as a key and once as tabs, is one idea
 * paying for two bands.
 *
 * So this is the key, and clicking a line of it filters. Small text and a dot,
 * no pill, no segment, no border between the four; the active one is simply
 * the one that is not greyed. At the foot of the card because that is where a
 * chart's key goes, and floating over the board rather than under it because
 * every row beneath the frame is a row of map the reader does not get.
 */
const FILTERS: readonly { key: Filter; color?: string }[] = [
  { key: "all" },
  { key: "remote", color: KIND_META.remote.color },
  { key: "local", color: KIND_META.local.color },
  { key: "abroad", color: KIND_META.abroad.color },
];

function filterLabel(key: Filter, lang: Lang): string {
  return key === "all" ? COPY.all[lang] : say(KIND_META[key].label, lang);
}

const PARAM = "ish";
/** One dialog, one heading — the popup labels itself from the panel's h2. */
const TITLE_ID = "kasb-job-title";

/**
 * The map's own chrome, in both languages.
 *
 * The panel behind a plate has carried a `COPY` dict since the switch shipped;
 * the board around it did not, so picking English left the axis labels and the
 * plate names translated and the buttons between them in Uzbek. Same shape as
 * `job-panel.tsx`'s, deliberately — one dict per surface, read through `t`.
 */
const COPY = {
  back: { uz: "Kasb yoʻllariga qaytish", en: "Back to all career paths" },
  all: { uz: "Hammasi", en: "All" },
  youAreHere: { uz: "Siz shu yerdasiz", en: "You are here" },
  zoomOut: { uz: "Kichraytirish", en: "Zoom out" },
  zoomIn: { uz: "Kattalashtirish", en: "Zoom in" },
  fit: { uz: "Ekranga sigʻdirish", en: "Fit to screen" },
  sourced: { uz: "Maosh manbaga ulangan", en: "Pay is traced to a source" },
  perMonth: { uz: "oy", en: "mo" },
} as const;

const ZOOM_MIN = 0.5;
/* How far the opening fit may shrink the board. Past this the plate names stop
 * being readable, and a map you have to zoom into to read is worse than one
 * you have to push sideways — so below it the board opens pannable instead. */
const FIT_MIN = 0.8;
const ZOOM_MAX = 1.4;
const ZOOM_STEP = 0.15;

/* Width is what the fit is fighting for — nine columns of plates — and height
 * is what is left over, so a board fitted sideways ends two-thirds of the way
 * down its frame with a band of empty card under it. The rows take that space
 * instead of the map floating in it: `stretch` multiplies the row spacing only,
 * so plates keep their size and the connectors simply run longer. Capped
 * because past this the rows stop reading as one landscape. */
const STRETCH_MAX = 1.35;

/**
 * The field map, with a job opening in a dialog over it.
 *
 * The map keeps the full width at every state and the job slides in over it
 * from the right, rather than taking a column and squeezing the landscape.
 * The scrim does not blur for the same reason: the reader should still see
 * where the open job sits on the map. What carries over from the grammar path
 * is the part that matters — selection is local state, not a route, so opening
 * a job never re-renders the map.
 *
 * It still lives on the URL as `?ish=` through `history.replaceState`, so a
 * reload comes back to the same job and the address bar is shareable. That
 * param is a view state, not an address: the page a link should point at is the
 * job's own `/job/<field>/<job>`, which is what search indexes.
 *
 * Base UI's dialog owns the focus trap, Escape and scroll lock; this only says
 * when it is open and which heading labels it.
 */
export function CareerMap({
  field,
  jobs,
  edges,
  sources,
}: {
  field: Field;
  /**
   * The field's own map and citations, handed down by the server page.
   *
   * Read here through `fieldJobs`/`fieldSources` once, which meant this
   * client component imported the module that reaches all 51 fields' dossiers
   * and citations — ~5MB of research in every visitor's bundle to draw one
   * landscape. Props keep the reader's download to the field they opened, and
   * are now the only option besides: both loaders are async.
   */
  jobs: TeaserJob[];
  edges: Edge[];
  sources: KasbSource[];
}) {
  const lang = useKasbLang();
  const byId = useMemo(() => new Map(jobs.map((j) => [j.id, j])), [jobs]);

  const params = useSearchParams();
  const fromUrl = params.get(PARAM);
  const [selectedId, setSelectedId] = useState<string | null>(
    fromUrl && byId.has(fromUrl) ? fromUrl : null,
  );
  const [filter, setFilter] = useState<Filter>("all");
  const [hovered, setHovered] = useState<string | null>(null);

  /* Canvas view. A field is only as wide as its widest row, and the board
   * opens fitted to the viewport: the first thing the map has to answer is
   * "what is there", which a corner of it cannot. Zooming in is the reader's
   * move, not the landing state. `scroll` is mirrored into state only to keep
   * the pinned year axis lined up with the plates. */
  const viewportRef = useRef<HTMLDivElement>(null);
  const frameRef = useRef<HTMLDivElement>(null);
  const frameSize = useRef({ w: 0, h: 0 });
  const mapW = useMemo(() => boardWidth(jobs), [jobs]);
  const [zoom, setZoom] = useState(1);
  /* Row spacing multiplier — see STRETCH_MAX. 1 is the authored geometry. */
  const [stretch, setStretch] = useState(1);
  const [scroll, setScroll] = useState(0);
  const [pannable, setPannable] = useState(false);
  /* How wide the board's own coordinate space is drawn, which is the board or
   * the frame — whichever is wider. A five-across field is narrower than the
   * card, and left as-is its band rules would stop halfway across with empty
   * white beside them; run to the frame's edge they read as a chart's
   * gridlines, which is what they are. Plates are unaffected: this only widens
   * the space they sit in.
   *
   * It is measured against the **live zoom**, not the opening fit. Pinned to
   * the fit, a zoom-out shrank the drawn space with the plates and the floor,
   * the gridlines and the wash all stopped mid-card with white beside them —
   * the chart ended where the data did. Widening it as the zoom falls keeps
   * the paper under the map whatever size the map is drawn at. */
  const [span, setSpan] = useState(0);
  /* Which side of the board continues past the frame. Drawn as a fade, so a
   * plate at the edge reads as "the map goes on" rather than as a cut-off. */
  const [more, setMore] = useState({ left: false, right: false });
  /* The scroller's own height — used to park a zoomed-out board on the
   * baseline instead of letting it shrink toward the top of the card. */
  const [viewH, setViewH] = useState(0);

  const readEdges = useCallback((el: HTMLDivElement) => {
    setMore({
      left: el.scrollLeft > 8,
      right: el.scrollLeft + el.clientWidth < el.scrollWidth - 8,
    });
  }, []);

  /* Whether the reader has taken the zoom into their own hands. A refit is
   * right on a resize and wrong on top of a deliberate zoom. */
  const ownZoom = useRef(false);

  const nudgeZoom = useCallback((delta: number) => {
    ownZoom.current = true;
    setZoom((z) => Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, Number((z + delta).toFixed(2)))));
  }, []);

  const fitToWidth = useCallback(() => {
    const el = viewportRef.current;
    if (!el) return;
    ownZoom.current = false;
    /* Both axes: a board that fits sideways but is cropped at the top opens on
     * a headless map. Never past 1 either — a five-across field would
     * otherwise be blown up to fill the window, and the plates are drawn at
     * their real size. */
    /* Desktop hands the scroller a fixed share of the viewport, so its own
     * height is the frame. Below the pane breakpoint it is capped instead and
     * shrinks to the board, where measuring the element after a zoom-out would
     * only re-report that zoom — hence the cap first, the element second. */
    const capH = parseFloat(getComputedStyle(el).maxHeight) || el.clientHeight;
    const room = Math.min((el.clientWidth - AXIS_W - 4) / mapW, capH / MAP_H);
    const fit = Math.min(1, Math.max(FIT_MIN, room));
    setZoom(Number(fit.toFixed(3)));
    /* Whatever height the fitted board leaves, the rows spend. */
    setStretch(Number(Math.min(STRETCH_MAX, Math.max(1, capH / (MAP_H * fit))).toFixed(3)));
    setPannable(fit > room);
    /* The board has not been re-laid out yet, so measure the fit, not the DOM. */
    setMore({ left: false, right: fit > room });
  }, [mapW]);

  /* Fit before the first paint. */
  useLayoutEffect(() => {
    fitToWidth();
  }, [fitToWidth]);

  const measure = useCallback(() => {
    const port = viewportRef.current;
    if (!port) return;
    setViewH(port.clientHeight);
    setSpan(Math.max(mapW, (port.clientWidth - AXIS_W - 4) / zoom));
  }, [mapW, zoom]);

  useLayoutEffect(measure, [measure, stretch]);

  /* Then rest on the entry row — the reader stands at the bottom of the map,
   * not the top. It has to wait for the fit to be committed: the fit is state,
   * so the board is still its old height while `fitToWidth` runs, and a
   * scrollTop set against that height is clamped to the wrong place. Once
   * only — after the first pan, where the reader left it is the right answer. */
  const rested = useRef(false);
  useEffect(() => {
    const el = viewportRef.current;
    if (!el || rested.current) return;
    el.scrollTop = el.scrollHeight;
    rested.current = true;
  }, [zoom, stretch]);

  /* The frame is a share of the viewport, so it moves for reasons a window
   * resize does not cover — dismissing the sale bar gives the page back its
   * height, and the bar publishes that height in a layout effect of its own,
   * which may land after this one. So watch the frame itself.
   *
   * The observed element is the card, not the scroller: below the pane
   * breakpoint the scroller is capped and shrinks to the board, so a zoom
   * change moves its height and would feed straight back into the fit. The
   * size guard is the second half of that — a fit that leaves the frame
   * untouched must not schedule another. */
  useEffect(() => {
    const el = frameRef.current;
    if (!el) return;
    const ro = new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect;
      const last = frameSize.current;
      if (Math.abs(width - last.w) < 2 && Math.abs(height - last.h) < 2) return;
      frameSize.current = { w: width, h: height };
      if (!ownZoom.current) fitToWidth();
      measure();
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [fitToWidth, measure]);

  /* Drag anywhere on the board to pan — except on a plate, which is a click
   * target. Pointer capture keeps the drag alive outside the viewport. */
  const onPanStart = useCallback((e: React.PointerEvent<HTMLDivElement>) => {
    const el = viewportRef.current;
    if (!el || e.button !== 0) return;
    if ((e.target as HTMLElement).closest("button")) return;
    const startX = e.clientX;
    const startY = e.clientY;
    const fromLeft = el.scrollLeft;
    const fromTop = el.scrollTop;
    el.setPointerCapture(e.pointerId);
    el.style.cursor = "grabbing";

    const move = (ev: PointerEvent) => {
      el.scrollLeft = fromLeft - (ev.clientX - startX);
      el.scrollTop = fromTop - (ev.clientY - startY);
    };
    const end = (ev: PointerEvent) => {
      el.releasePointerCapture(ev.pointerId);
      el.style.cursor = "";
      el.removeEventListener("pointermove", move);
      el.removeEventListener("pointerup", end);
      el.removeEventListener("pointercancel", end);
    };
    el.addEventListener("pointermove", move);
    el.addEventListener("pointerup", end);
    el.addEventListener("pointercancel", end);
  }, []);

  /* Pointing at a job lights its route and fades the rest, so the map answers
   * "where does this lead" before anything is clicked. Selection keeps the
   * route lit while the drawer is open; hover wins while it is happening.
   * Plates raise this on focus too, so it is not a mouse-only affordance. */
  const focusId = hovered ?? selectedId;
  const onFocusPath = useMemo(() => {
    const ids = new Set<string>();
    if (!focusId) return ids;
    ids.add(focusId);
    for (const e of edges) {
      if (e.from === focusId) ids.add(e.to);
      if (e.to === focusId) ids.add(e.from);
    }
    return ids;
  }, [focusId, edges]);

  const { intents, setIntent } = useKasbIntent();

  const select = useCallback((id: string | null) => {
    setSelectedId(id);
    const url = new URL(window.location.href);
    if (id) url.searchParams.set(PARAM, id);
    else url.searchParams.delete(PARAM);
    window.history.replaceState(null, "", url);
  }, []);

  /* Board space after the stretch: the plates, the band rules and the SVG
   * connectors are all placed through these two, so they cannot drift apart. */
  const boardH = MAP_H * stretch;
  /* The plates never leave `mapW`; the board is only *drawn* this wide so its
   * gridlines reach the edge of the card. */
  const boardW = Math.max(mapW, span);
  /* A field with fewer jobs is a narrower board, and left against the axis it
   * reads as a wide chart someone cut the right half off. Centred in the space
   * the gridlines already cover, it reads as what it is: a smaller landscape.
   * The axis stays where an axis belongs — this moves the plates, not it. */
  const colX = useCallback(
    (x: number) => x + (boardW - mapW) / 2,
    [boardW, mapW],
  );
  const rowY = useCallback((y: number) => y * stretch, [stretch]);

  /* The floor — wash, baseline, "you are here" — lives in screen pixels on
   * the unscaled stage, the same trick as the year axis. Inside the zoom
   * transform it shrank toward the top-left with the plates; out here it
   * still sits on the entry row, it just does not change size. */
  const floorTop = (rowY(BANDS[BANDS.length - 1].y) - 100) * zoom;
  const screenH = boardH * zoom;
  const screenW = boardW * zoom;
  /* Extra space above the board when it no longer fills the card — so a zoom
   * out parks the floor on the baseline instead of shrinking it toward the
   * top-left. The year labels add the same offset; they live on the frame. */
  const lift = Math.max(0, viewH - screenH);

  const selected = selectedId ? (byId.get(selectedId) ?? null) : null;
  const sourced = new Set(sourcedIdsOf(sources));
  const sourceLayer = sourced.size > 0;

  return (
    <>
      {/* Chrome is a toolbar, not a stack of blocks: every row above the board
          is a row the board does not get, and on a laptop the board needs all
          of them. So the page carries its title and one way back, and nothing
          else — choosing a field is the hub's job at /job, and the tallies it
          used to end with are on that hub's cards, where they are read before
          a field is opened rather than after. */}
      {/* One line of chrome over the board: where you came from, what you are
          looking at, and how to filter it. The filters sit right because the
          left is spoken for and a tab row is a control, not a heading — it
          wraps under the title on a narrow window rather than squeezing it.
          The title is the whole of the left: the field's `description`
          explained how to read the map, which the map does for itself once it
          is on screen, and it still carries the page for search as the meta
          description and the hub card's blurb. */}
      <div className="flex shrink-0 flex-wrap items-center gap-x-3 gap-y-2">
        <Link
          href="/job"
          aria-label={COPY.back[lang]}
          className="grid h-8 w-8 shrink-0 place-items-center rounded-lg text-muted-foreground ring-1 ring-foreground/10 transition-colors hover:bg-surface hover:text-foreground"
        >
          <ArrowLeft size={15} weight="bold" />
        </Link>
        <h1 className="min-w-0 truncate text-lg font-semibold leading-tight tracking-tight">
          {fieldCopy(field, lang).title}
        </h1>
        {/* Same pill as a course lesson, over this field's whole citation
            list: the hand-written field-level sources plus every generated
            per-job one (`fieldSources`). `FIELD_SOURCES` is also what lights
            up the sourced-plate layer. */}
        <LessonProvenance sources={sources} lang={lang} variant="kasb" />
      </div>

      <div
        ref={frameRef}
        className="relative min-h-0 flex-1 overflow-hidden rounded-xl bg-card shadow-sm ring-1 ring-foreground/10"
      >
        {/* The years are this chart's y-axis, so they are pinned to the left
            edge of the card and never move: outside the scroller, nudged by
            its scrollTop so a row's label stays level with its plates however
            far the map is panned, and at `left: 0` whatever the board's own
            width — a field narrower than the card used to carry its axis into
            the middle of the frame, which is not where an axis lives. */}
        <div
          style={{ width: AXIS_W }}
          className="pointer-events-none absolute inset-y-0 left-0 z-10 border-r border-border bg-card/85 backdrop-blur-sm"
        >
          {BANDS.map((b) => (
            <div
              key={b.y}
              className="absolute right-2.5 -translate-y-1/2 text-right text-xs font-semibold tracking-tight"
              style={{ top: b.y * stretch * zoom - scroll + lift }}
            >
              {say(b.label, lang)}
            </div>
          ))}
        </div>

        <div
          ref={viewportRef}
          onScroll={(e) => {
            setScroll(e.currentTarget.scrollTop);
            readEdges(e.currentTarget);
          }}
          onPointerDown={onPanStart}
          data-pannable={pannable}
          className="km-viewport h-full max-h-[min(72vh,660px)] overflow-auto min-[1120px]:max-h-none"
        >
          {/* The rail is pinned over the scroller, so the board is inset by
              its width — otherwise the leftmost column of plates spends the
              whole time hidden underneath it. */}
          <div
            className="relative"
            style={{
              width: screenW + AXIS_W,
              height: screenH + lift,
              paddingLeft: AXIS_W,
              paddingTop: lift,
            }}
          >
            <div className="relative" style={{ width: screenW, height: screenH }}>
              {/* Floor chrome sits on this unscaled stage so a zoom cannot
                  shrink it. The wash still covers the entry band; only its
                  paint is in screen pixels, behind the plates. */}
              <div
                aria-hidden
                className="pointer-events-none absolute inset-x-0"
                style={{
                  top: floorTop,
                  height: Math.max(0, screenH - floorTop),
                  background:
                    "linear-gradient(to bottom, transparent, color-mix(in oklab, var(--color-primary) 7%, transparent))",
                }}
              />
              <div
                aria-hidden
                className="pointer-events-none absolute inset-x-0"
                style={{
                  top: screenH - 24 * zoom,
                  height: 1.5,
                  background: "var(--color-primary)",
                  opacity: 0.4,
                }}
              />

              <div
                className="absolute top-0 left-0 origin-top-left"
                style={{ width: boardW, height: boardH, transform: `scale(${zoom})` }}
              >
              <svg
                viewBox={`0 0 ${boardW} ${boardH}`}
                width={boardW}
                height={boardH}
                aria-hidden
                className="absolute inset-0"
              >
                {BANDS.slice(0, -1).map((b, i) => {
                  const next = BANDS[i + 1];
                  return (
                    <line
                      key={b.y}
                      x1="0"
                      y1={rowY((b.y + next.y) / 2)}
                      x2={boardW}
                      y2={rowY((b.y + next.y) / 2)}
                      stroke="var(--color-border)"
                      strokeWidth="1"
                    />
                  );
                })}

                {edges.map((e) => {
                  const a = byId.get(e.from);
                  const b = byId.get(e.to);
                  if (!a || !b) return null;
                  const ax = colX(a.x);
                  const bx = colX(b.x);
                  const y1 = rowY(a.y) - NODE_H / 2;
                  const y2 = rowY(b.y) + NODE_H / 2;
                  const mid = (y1 + y2) / 2;
                  const stroke = e.retrain ? "var(--color-border)" : "var(--color-primary)";
                  const onPath = !focusId || e.from === focusId || e.to === focusId;
                  const lit = Boolean(focusId) && onPath;
                  return (
                    <g
                      key={`${e.from}-${e.to}`}
                      opacity={onPath ? 1 : 0.12}
                      className="transition-opacity duration-200"
                    >
                      <path
                        d={`M ${ax} ${y1} C ${ax} ${mid}, ${bx} ${mid}, ${bx} ${y2}`}
                        fill="none"
                        stroke={stroke}
                        strokeWidth={lit ? 2.5 : 1.5}
                        strokeDasharray={e.retrain ? "5 5" : undefined}
                        /* At rest the routes are a texture the plates sit on;
                         * only the one being pointed at is a line to read. */
                        opacity={e.retrain ? 0.9 : lit ? 1 : 0.3}
                        className="transition-all duration-200"
                      />
                      <circle
                        cx={bx}
                        cy={y2}
                        r={lit ? 3.5 : 2.5}
                        fill={stroke}
                        opacity={e.retrain ? 0.9 : lit ? 1 : 0.4}
                        className="transition-all duration-200"
                      />
                    </g>
                  );
                })}
              </svg>

              {jobs.map((job, i) => (
                <Plate
                  key={job.id}
                  job={job}
                  left={colX(job.x)}
                  top={rowY(job.y)}
                  index={i}
                  active={job.id === selectedId}
                  dim={filter !== "all" && job.kind !== filter}
                  muted={Boolean(focusId) && !onFocusPath.has(job.id)}
                  sourced={sourceLayer && sourced.has(job.id)}
                  intent={intents[job.id]}
                  lang={lang}
                  onSelect={select}
                  onPeek={setHovered}
                />
              ))}
              </div>

              <span
                className="km-baseline pointer-events-none absolute z-[1] flex -translate-x-1/2 items-center gap-1.5 rounded-full bg-card px-3 py-0.5 text-xs font-medium text-muted-foreground ring-1 ring-foreground/10"
                style={{ top: (boardH - 34) * zoom, left: "50%" }}
              >
                <span className="h-1.5 w-1.5 rounded-full bg-primary" />
                {COPY.youAreHere[lang]}
              </span>
            </div>
          </div>
        </div>

        <Fade side="left" show={more.left} />
        <Fade side="right" show={more.right} />

        {/* The colour key, which is also the filter — see `FILTERS`. Bottom
            left: bottom-right is the global feedback launcher and top-right is
            the zoom, so it is the one free corner, and a key belongs at the
            foot of its chart anyway. It carries the card's own background
            because the board pans underneath it. */}
        <div className="absolute bottom-3 left-3 z-10 flex flex-wrap items-center gap-x-3 gap-y-1 rounded-lg bg-card/95 px-2.5 py-1 shadow-sm ring-1 ring-foreground/10 backdrop-blur-sm">
          {FILTERS.map(({ key, color }) => {
            const on = filter === key;
            return (
              <button
                key={key}
                type="button"
                aria-pressed={on}
                onClick={() => setFilter(key)}
                className={cn(
                  "flex items-center gap-1.5 text-[0.6875rem] leading-4 transition-colors",
                  /* Underlined rather than bolded: weight would move the three
                     words beside it every time the reader changed their mind. */
                  on
                    ? "font-medium text-foreground underline decoration-1 underline-offset-[3px]"
                    : "text-muted-foreground hover:text-foreground",
                )}
              >
                {color && (
                  <span
                    aria-hidden
                    className="h-[6px] w-[6px] shrink-0 rounded-full transition-opacity"
                    style={{ background: color, opacity: on || filter === "all" ? 1 : 0.35 }}
                  />
                )}
                {filterLabel(key, lang)}
              </button>
            );
          })}
        </div>

        {/* Zoom sits on the board, top-right — bottom-right is the global
            feedback launcher, and the two used to occupy the same corner. */}
        <div className="absolute top-3 right-3 z-10 flex items-center gap-1 rounded-lg bg-card/95 p-1 shadow-sm ring-1 ring-foreground/10 backdrop-blur-sm">
          <ZoomButton label={COPY.zoomOut[lang]} onClick={() => nudgeZoom(-ZOOM_STEP)} disabled={zoom <= ZOOM_MIN}>
            <Minus size={13} weight="bold" />
          </ZoomButton>
          <button
            type="button"
            onClick={fitToWidth}
            title={COPY.fit[lang]}
            className="h-7 min-w-[46px] rounded-md px-1.5 text-xs font-semibold tabular-nums text-muted-foreground hover:bg-surface hover:text-foreground"
          >
            {Math.round(zoom * 100)}%
          </button>
          <ZoomButton label={COPY.zoomIn[lang]} onClick={() => nudgeZoom(ZOOM_STEP)} disabled={zoom >= ZOOM_MAX}>
            <Plus size={13} weight="bold" />
          </ZoomButton>
        </div>
      </div>


      <Dialog.Root open={!!selected} onOpenChange={(open) => !open && select(null)}>
        <Dialog.Portal>
          {/* No blur: the reader is meant to keep seeing where the job sits on
              the map behind it, so the scrim only dims. */}
          <Dialog.Backdrop className="fixed inset-0 z-[100] bg-black/40 duration-200 animate-in fade-in" />
          <Dialog.Popup
            aria-labelledby={selected ? TITLE_ID : undefined}
            className="fixed inset-y-0 right-0 z-[110] flex h-full w-full max-w-2xl flex-col overflow-hidden border-l border-border bg-card shadow-2xl outline-none duration-300 animate-in slide-in-from-right"
          >
            {selected && (
              <JobPanel
                key={selected.id}
                field={field}
                job={selected}
                jobs={jobs}
                edges={edges}
                sources={sources}
                titleId={TITLE_ID}
                intent={intents[selected.id] ?? null}
                onIntent={(v) => setIntent(selected.id, v)}
                onClose={() => select(null)}
                onSelect={select}
              />
            )}
          </Dialog.Popup>
        </Dialog.Portal>
      </Dialog.Root>
    </>
  );
}

function Plate({
  job,
  left,
  top,
  index,
  active,
  dim,
  muted,
  sourced,
  intent,
  lang,
  onSelect,
  onPeek,
}: {
  job: TeaserJob;
  /** Column centre in board pixels — `job.x` after the centring offset. */
  left: number;
  /** Row centre in board pixels — `job.y` after the row stretch. */
  top: number;
  index: number;
  active: boolean;
  dim: boolean;
  muted: boolean;
  /** Manbalar layer: this plate's headline traces to a listing. Off until data. */
  sourced: boolean;
  intent: Intent | undefined;
  lang: Lang;
  onSelect: (id: string) => void;
  onPeek: (id: string | null) => void;
}) {
  const meta = KIND_META[job.kind];
  return (
    <button
      type="button"
      onClick={() => onSelect(job.id)}
      onMouseEnter={() => onPeek(job.id)}
      onMouseLeave={() => onPeek(null)}
      onFocus={() => onPeek(job.id)}
      onBlur={() => onPeek(null)}
      data-active={active}
      data-dim={dim}
      data-muted={muted}
      aria-pressed={active}
      aria-label={`${say(job.name, lang)} — ${say(bandOf(job).label, lang)}, ${say(meta.label, lang)}, ${formatUsd(jobHeadline(job))} / ${COPY.perMonth[lang]}`}
      style={
        {
          "--kind": meta.color,
          "--i": index,
          left,
          top,
          width: NODE_W,
        } as React.CSSProperties
      }
      className={cn(
        "km-node bg-card text-foreground shadow-sm ring-1 ring-foreground/10 outline-none",
        "hover:shadow-md hover:ring-foreground/15 focus-visible:ring-2 focus-visible:ring-primary",
        active && "ring-2 shadow-md",
      )}
    >
      <span className="km-node-name font-semibold tracking-tight">
        {say(job.name, lang)}
      </span>
      <span className="km-node-pay text-muted-foreground tabular-nums">
        {formatUsd(jobHeadline(job))} · {COUNTRY_CODE[peakPay(job.pay).country]}
      </span>
      {sourced && (
        <span
          title={COPY.sourced[lang]}
          className="absolute -left-1.5 -top-1.5 grid h-[18px] w-[18px] place-items-center rounded-full bg-emerald-600 text-white ring-2 ring-card"
        >
          <ShieldCheck size={10} weight="fill" />
        </span>
      )}
      {intent === "goal" && (
        <span className="absolute -right-1.5 -top-1.5 grid h-[18px] w-[18px] place-items-center rounded-full bg-primary text-white ring-2 ring-card">
          <Star size={10} weight="fill" />
        </span>
      )}
      {intent === "interested" && (
        <span className="absolute -right-1.5 -top-1.5 h-[18px] w-[18px] rounded-full bg-muted ring-2 ring-card" />
      )}
    </button>
  );
}

/** The board continues this way. Sits inside the frame, over the scroller. */
function Fade({ side, show }: { side: "left" | "right"; show: boolean }) {
  return (
    <div
      aria-hidden
      className={cn(
        "pointer-events-none absolute inset-y-0 z-[5] w-14 transition-opacity duration-200",
        side === "left"
          ? "bg-gradient-to-r from-card to-transparent"
          : "bg-gradient-to-l from-card to-transparent",
        show ? "opacity-100" : "opacity-0",
      )}
      style={side === "left" ? { left: AXIS_W } : { right: 0 }}
    />
  );
}

function ZoomButton({
  label,
  onClick,
  disabled,
  children,
}: {
  label: string;
  onClick: () => void;
  disabled: boolean;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={label}
      className="grid h-7 w-7 place-items-center rounded-md text-muted-foreground transition-colors hover:bg-surface hover:text-foreground disabled:opacity-35 disabled:hover:bg-transparent"
    >
      {children}
    </button>
  );
}

