"use client";

import { memo } from "react";

import { CLUSTERS, say, type ClusterSlug, type Lang } from "@/data/majors/layout";
import { cn } from "@/lib/utils";

/**
 * The rack the reader watches fill while they answer.
 *
 * Same job as `/kasb/test`'s compass and the same argument for having one at
 * all: two dozen questions with a progress bar is an exam, and two dozen
 * questions that visibly *build something* is a machine the reader is
 * operating. What changes is the reading. A career quiz produces a direction
 * and a needle is the instrument for that; this deck narrows eighty-five
 * programmes down to a corner of the map, and the instrument for *that* is ten
 * tubes filling — one per ISCED broad field, in the order the map itself is
 * laid out, painted in the colours the map's own sections carry.
 *
 * `lib/majors/rack.ts` owns what the numbers mean; this file only draws them.
 * The one thing worth repeating here is the datum: **half full is "no
 * opinion"**, so an untouched rack is level rather than reflecting the shape of
 * the catalogue, and the reader can see at a glance that nothing has been
 * decided for them yet.
 *
 * ## Why it is drawn tilted, and why in SVG
 *
 * Both inherited from the compass, which sets out the case in full. It is an
 * object on a bench, seen from a chair: the tubes have elliptical rims, the
 * liquid has a meniscus, the glass carries a highlight and the rack casts a
 * shadow. That reads as an instrument rather than a bar chart of one, and the
 * difference is the whole reason it is here — a bar chart is something the
 * reader is being *shown*, an instrument is something they are *working*.
 *
 * Every point is projected by hand against one tilt constant, so this stays one
 * inert SVG: server-renderable, themed by the same tokens as everything else,
 * no canvas and no animation frame beside a form the reader keeps on screen
 * through two dozen cards. `TILT` is the compass's, unchanged — both drawings
 * look at the same horizontal plane from the same chair, and a tube's rim is
 * just another circle lying in it.
 *
 * ## The one thing that is not drawn per frame
 *
 * A liquid level cannot be transitioned by redrawing a path: CSS does not
 * interpolate `d`, so a rising column would jump. Each tube therefore holds a
 * **full-height** column — a body and its meniscus — clipped to the tube's
 * interior and pushed *down* by a transform. At `level` 1 the column sits at
 * the top of its travel; at 0 it has been pushed entirely below the base and
 * the clip removes it. So the level animates as an ordinary `transform`
 * transition, exactly as the compass's bearing does, and the meniscus travels
 * with its own column rather than being redrawn under it.
 */

/* ── The instrument, in viewBox units ─────────────────────────────────── */

/** Cosine of the viewing tilt. The compass's, so both sit on the same plane. */
const TILT = 0.56;

const VB_W = 224;
const VB_H = 126;
/** Gutter each side. The bench overhangs into it; nothing else does. */
const PAD = 12;
const SLOTS = CLUSTERS.length;
const PITCH = (VB_W - PAD * 2) / SLOTS;

/** Outer radius of a tube, and the inner wall the liquid stands against. */
const R = 6.4;
const R_IN = R - 1.1;

/** The plane the tubes stand on, and the rack's visible front wall. */
const BENCH_Y = 70;
const BENCH_D = 9;
/** Rim height above the bench. */
const TUBE_H = 58;
const RIM_Y = BENCH_Y - TUBE_H;

/** Liquid never quite reaches the lip, so a full tube still reads as glass. */
const TOP_Y = RIM_Y + 4;
const TRAVEL = BENCH_Y - TOP_Y;

/**
 * Where the names go, and the reason they are turned on their side.
 *
 * Ten labels across 200 units is 20 units each, and "Muhandislik" needs about
 * thirty-three. Every horizontal fix costs something real: abbreviating gives
 * ten stumps with full stops, staggering two rows turns the instrument back
 * into a chart, and dropping to the ISCED code gives a rack numbered 07 06 05
 * 08 — accurate, and meaningless to the sixteen-year-old reading it.
 *
 * Turned upright they cost height instead, which is the direction this drawing
 * has to spare: it is wide and short. It also happens to be what a rack looks
 * like, where the slot is labelled along the slot.
 */
const LABEL_Y = BENCH_Y + BENCH_D + 6;

/** Centre of slot `i`. */
function slotX(i: number): number {
  return PAD + PITCH * (i + 0.5);
}

/**
 * The silhouette of a cylinder seen from above the horizon: the far half of the
 * top rim, down both walls, and the near half of the base.
 *
 * The two sweep flags are opposite because the two arcs are travelled in
 * opposite directions — left-to-right over the top, right-to-left under the
 * base. Getting the second one wrong does not draw a broken tube, it draws a
 * *concave* one, scooped upward at the foot, which reads as the tube being
 * sunk into the rack and is very nearly convincing. It is not: the liquid is
 * clipped to this same outline, so a scooped tube quietly loses the bottom of
 * its own column.
 */
function barrel(cx: number, r: number, top: number, base: number): string {
  const ry = r * TILT;
  return (
    `M ${cx - r},${top} A ${r},${ry} 0 0 1 ${cx + r},${top}` +
    ` L ${cx + r},${base} A ${r},${ry} 0 0 1 ${cx - r},${base} Z`
  );
}

/** The near lip of the hole a tube stands in — the half that is *in front*. */
const SOCKET_R = R + 1.4;
function socketNear(cx: number): string {
  return (
    `M ${cx - SOCKET_R},${BENCH_Y} ` +
    `A ${SOCKET_R},${SOCKET_R * TILT} 0 0 0 ${cx + SOCKET_R},${BENCH_Y} Z`
  );
}

export type RackProps = {
  /** One per `CLUSTERS`, 0–1. Half is the datum — see `lib/majors/rack.ts`. */
  levels: readonly number[];
  /** One per `CLUSTERS`. Zero strikes the tube out: nothing here is on offer. */
  survivors: readonly number[];
  lang: Lang;
  /** Grey and level until the reader has said something the model can read. */
  live?: boolean;
  /** The field pulling hardest, lit on the rack. */
  lead?: ClusterSlug | null;
  className?: string;
};

function RackView({ levels, survivors, lang, live = true, lead, className }: RackProps) {
  return (
    <svg
      viewBox={`0 0 ${VB_W} ${VB_H}`}
      className={cn("mq-rack", className)}
      role="img"
      aria-label={
        lang === "en"
          ? "Which field of study your answers point to"
          : "Javoblaring qaysi yoʻnalish sohasiga ishora qilyapti"
      }
    >
      <defs>
        {/* Light and shade are painted in black and white over an opaque
            surface, never as `--color-foreground` at an opacity — the compass's
            note explains why: foreground inverts with the theme, so an alpha
            that lightens the rack in one theme darkens it in the other. */}
        <linearGradient id="mq-bench-g" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#ffffff" stopOpacity="0.18" />
          <stop offset="100%" stopColor="#000000" stopOpacity="0.26" />
        </linearGradient>
        <linearGradient id="mq-glass-g" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stopColor="#ffffff" stopOpacity="0.02" />
          <stop offset="34%" stopColor="#ffffff" stopOpacity="0.16" />
          <stop offset="60%" stopColor="#ffffff" stopOpacity="0.01" />
          <stop offset="100%" stopColor="#000000" stopOpacity="0.10" />
        </linearGradient>
        <radialGradient id="mq-ground-g">
          <stop offset="0%" stopColor="#000000" stopOpacity="0.18" />
          <stop offset="100%" stopColor="#000000" stopOpacity="0" />
        </radialGradient>
        {CLUSTERS.map((cluster, i) => (
          <clipPath key={cluster.slug} id={`mq-bore-${i}`}>
            <path d={barrel(slotX(i), R_IN, RIM_Y + 1, BENCH_Y)} />
          </clipPath>
        ))}
      </defs>

      {/* It sits on something. Faint, like the compass's — the shadow's job is
          to stop the rack floating, not to be looked at. */}
      <ellipse
        cx={VB_W / 2}
        cy={BENCH_Y + BENCH_D + 1}
        rx={VB_W / 2 - PAD / 2}
        ry={5}
        fill="url(#mq-ground-g)"
      />

      {/* The rack: one slab, painted flat and then lit, so the shade over it can
          be plain black and white. Drawn before the tubes, with a socket under
          each, so the tubes read as standing *in* it. */}
      <rect
        x={PAD - 5}
        y={BENCH_Y - 2.5}
        width={VB_W - (PAD - 5) * 2}
        height={BENCH_D + 2.5}
        rx={2.5}
        className="mq-bench"
      />
      <rect
        x={PAD - 5}
        y={BENCH_Y - 2.5}
        width={VB_W - (PAD - 5) * 2}
        height={BENCH_D + 2.5}
        rx={2.5}
        fill="url(#mq-bench-g)"
      />

      {CLUSTERS.map((cluster, i) => {
        const cx = slotX(i);
        const out = survivors[i] === 0;
        const level = out ? 0 : Math.max(0, Math.min(1, levels[i] ?? 0.5));
        const on = lead === cluster.slug;

        return (
          /* `--mq-ink` is the field's colour off the map, set once for the whole
             slot: the column, the lit lip and the lit name all take it, so the
             lead is marked in the tube's *own* hue. Marking it in `--primary`
             instead — which is what the compass does with its type names, where
             there is only one colour in play — put a green ring and a green
             word on an amber tube, two hues insisting on the same thing. */
          <g key={cluster.slug} style={{ "--mq-ink": cluster.color } as React.CSSProperties}>
            {/* The far lip of the hole. Its near half is drawn after the tube,
                because that half of a hole is in front of what stands in it. */}
            <ellipse cx={cx} cy={BENCH_Y} rx={SOCKET_R} ry={SOCKET_R * TILT} className="mq-socket" />

            {/* The glass, before the liquid: the plate the column stands in. */}
            <path d={barrel(cx, R, RIM_Y, BENCH_Y)} className="mq-glass" />

            {!out && (
              <g clipPath={`url(#mq-bore-${i})`}>
                {/* One full-height column, pushed down by its own shortfall. The
                    idle rack is a CSS override on the same elements rather than
                    a branch here, so a tube that goes live keeps every other
                    property it had and only changes colour. */}
                <g
                  className="mq-pour"
                  style={{ transform: `translateY(${((1 - level) * TRAVEL).toFixed(2)}px)` }}
                >
                  <rect
                    x={cx - R_IN}
                    y={TOP_Y}
                    width={R_IN * 2}
                    height={TRAVEL}
                    className={cn("mq-liquid", !live && "mq-idle")}
                  />
                  {/* The surface. What makes it liquid in a cylinder rather
                      than a filled rectangle, and the only part of the column
                      whose travel the eye actually follows. */}
                  <ellipse
                    cx={cx}
                    cy={TOP_Y}
                    rx={R_IN}
                    ry={R_IN * TILT}
                    className={cn("mq-meniscus", !live && "mq-idle")}
                  />
                </g>
              </g>
            )}

            {/* Glass over the column, so the column reads as being inside it. */}
            <path
              d={barrel(cx, R, RIM_Y, BENCH_Y)}
              fill="url(#mq-glass-g)"
              className={cn("mq-wall", out && "mq-out")}
            />
            <ellipse
              cx={cx}
              cy={RIM_Y}
              rx={R}
              ry={R * TILT}
              className={cn("mq-rim", on && "mq-rim-on", out && "mq-out")}
            />

            {/* …and the near lip over the foot of it, which is what seats the
                tube in the rack rather than standing it in front of one. */}
            <path d={socketNear(cx)} className="mq-socket-near" />

            {/* Nothing in this field survived the reader's constraints. Struck
                rather than merely empty: an empty tube is a field they scored
                nothing on, which is a different and much milder statement.

                Short and faint, and both matter. Drawn corner to corner at the
                weight of the tube walls it crossed six slots of the rack in
                heavy diagonals, and a reader's eye went to what had been ruled
                *out* rather than to the four fields still standing — which is
                the opposite of what this screen is for. It has to be noticed,
                not announced. */}
            {out && (
              <line
                x1={cx - R * 0.8}
                y1={BENCH_Y - TUBE_H * 0.26}
                x2={cx + R * 0.8}
                y2={BENCH_Y - TUBE_H * 0.62}
                className="mq-struck"
              />
            )}

            <text
              x={cx}
              y={LABEL_Y}
              transform={`rotate(-90 ${cx} ${LABEL_Y})`}
              textAnchor="end"
              className={cn("mq-label", on && "mq-label-on", out && "mq-label-out")}
            >
              {say(cluster.short, lang)}
            </text>
          </g>
        );
      })}
    </svg>
  );
}

/**
 * Memoised on the ten levels, because the deck re-renders on every keystroke of
 * state around it. Cheap to draw, but each column carries a 700ms pour, and
 * re-mounting one mid-flight would make it jump instead of rise.
 */
export const Rack = memo(RackView, (a, b) => {
  return (
    a.lang === b.lang &&
    a.live === b.live &&
    a.lead === b.lead &&
    a.className === b.className &&
    a.levels.length === b.levels.length &&
    a.levels.every((v, i) => v === b.levels[i]) &&
    a.survivors.every((v, i) => v === b.survivors[i])
  );
});
