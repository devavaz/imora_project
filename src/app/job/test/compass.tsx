"use client";

import { memo } from "react";

import { TYPE_SHORT, type RiasecType } from "@/data/kasb/quiz";
import { say, type Lang } from "@/data/kasb/layout";
import { TYPE_POINTS } from "@/lib/kasb/quiz-core";
import { cn } from "@/lib/utils";

/**
 * The dial the reader watches move while they answer.
 *
 * This is the whole reason the quiz is a deck and not a form. Two dozen
 * questions with a progress bar is an exam; two dozen questions that visibly
 * *build something* is a machine the reader is operating, and the difference
 * shows up as the completion rate.
 *
 * **It is drawn as a real compass, and the needle is why.** A dot sliding
 * around a disc is a scatter plot with one point — the reader has to be told
 * what it means. A needle swinging to a bearing is an instrument everybody has
 * already used, and it carries both halves of the reading without a legend:
 * *which way* in its heading, *how strongly* in its length. An undifferentiated
 * profile leaves it a stub near the pivot, which is the honest picture of
 * having said nothing in particular.
 *
 * The face is Holland's hexagon. The six markers are the RIASEC types at their
 * real positions — 60° apart, R opposite S — read straight from `TYPE_POINTS`,
 * and the long ticks on the bezel sit under them, so the rose *is* the model.
 * The two axes it implies are Prediger's People–Things and Data–Ideas.
 *
 * ## Why it is drawn tilted, and why in SVG
 *
 * It is an object on a desk, seen from a chair — the case has a side wall, the
 * needle floats above the face and drops a shadow on it, the glass carries a
 * sheen. That reads as an instrument rather than a diagram of one, and an
 * instrument is what makes the reader want to move it.
 *
 * **The depth is in the geometry, not in a renderer.** Every point is projected
 * here — `flat()` for something lying on the dial, `lift()` for something above
 * it — so this stays one inert SVG: server-rendered, themed by the same tokens
 * as the rest of the app, no WebGL context, no `requestAnimationFrame`, and no
 * bytes added to a screen the reader keeps on-screen through all two dozen
 * cards. A three.js version was considered and is the wrong trade *here*: the
 * dial shares its pane with the question and shrinks with the viewport (see
 * `.kq-dial`), so a canvas holding a render loop next to a form is a cost paid
 * on every phone for a picture the size of a stamp.
 *
 * The one thing that is not projected by hand is the swing. The needle group
 * carries `translate → scaleY → rotate`, so the rotation happens in the dial's
 * own plane and the foreshortening is applied to the result — which is what an
 * orthographic view of a turning needle is, and it leaves the 700ms CSS
 * transition free to animate the bearing exactly as it did when the dial was
 * flat. The shadow is the *same shape* under the same rotation with the lift
 * taken off, so the two can never drift apart.
 */

/* ── The instrument, in viewBox units ─────────────────────────────────── */

/** Centre of the dial plane. The case hangs below it, so this is not `VB_H/2`. */
const C = 100;
const CY = 72;
/** Cosine of the viewing tilt: how flat the dial plane reads. */
const TILT = 0.56;
/** Outer edge of the case. */
const CASE_R = 86;
/** The face the needle sweeps, inside the graduated ring. */
const FACE_R = 72;
/** The case's side wall — the only part of it a tilted view shows. */
const DEPTH = 14;
/** How far the needle floats above the face. */
const LIFT = 5.5;
/** Needle length at full deflection, in dial units. */
const NEEDLE = 58;
/** …and the shortest it is ever drawn, so a quiet profile still reads. */
const MIN_SWING = 0.34;
/** Clearance from the case to the type names, across and up. */
const LABEL_X = 8;
const LABEL_Y = 11;
/**
 * The gutter the flank names stand in, and the reason the viewBox starts at a
 * negative x: "Practical" and "Helping" hang off the sides of the case, and a
 * drawing that leaves them outside its own box is one whose edges get clipped
 * by the first narrow screen it meets. Inside the box they scale with it.
 */
const GUTTER = 44;
/** The case's share of that box — what the strip's gauge is measured against. */
const VIEW_BOX = `${-GUTTER} 0 ${200 + GUTTER * 2} 150`;

/** Sixty ticks, long ones under each of the six type markers. */
const TICKS = Array.from({ length: 60 }, (_, i) => (i * Math.PI) / 30);

export type CompassProps = {
  point: { x: number; y: number };
  lang: Lang;
  /** Grey and stubbed until the reader has answered enough to mean anything. */
  live?: boolean;
  /** The reader's strongest type so far, lit on the rose. */
  lead?: RiasecType | null;
  className?: string;
};

/**
 * A point lying *on* the dial plane. SVG y grows downward; the model does not,
 * and the plane is foreshortened by the tilt.
 */
function flat(x: number, y: number, rx: number, ry = rx * TILT) {
  return { cx: C + x * rx, cy: CY - y * ry };
}

/** The near half of an ellipse — the front edge of a disc seen from above. */
function frontArc(r: number, y: number) {
  const ry = r * TILT;
  return `M ${C - r},${y} A ${r},${ry} 0 0 0 ${C + r},${y}`;
}

/** The case's visible side wall: front edge of the top disc, dropped by DEPTH. */
const BARREL =
  `${frontArc(CASE_R, CY)} L ${C + CASE_R},${CY + DEPTH}` +
  ` A ${CASE_R},${CASE_R * TILT} 0 0 1 ${C - CASE_R},${CY + DEPTH} Z`;

/** The post the needle turns on, standing LIFT proud of the face. */
const POST =
  `M ${C - 5},${CY - LIFT} L ${C - 5},${CY}` +
  ` A 5,${5 * TILT} 0 0 0 ${C + 5},${CY} L ${C + 5},${CY - LIFT} Z`;

/**
 * The needle, in dial space, pivot at the origin, pointing north. Split down
 * its spine so the two halves can take different light — a flat silhouette
 * reads as a cursor, a bevelled one as a machined blade.
 */
const HEAD_L = `0,${-NEEDLE} -7,4 0,10`;
const HEAD_R = `0,${-NEEDLE} 7,4 0,10`;
const TAIL_L = `0,${NEEDLE * 0.52} -5.5,-2 0,-8`;
const TAIL_R = `0,${NEEDLE * 0.52} 5.5,-2 0,-8`;

function CompassView({ point, lang, live = true, lead, className }: CompassProps) {
  // Bearing measured from north, clockwise — which is what `rotate()` does, so
  // the needle can be drawn once pointing up and simply turned.
  const bearing = (Math.atan2(point.x, point.y) * 180) / Math.PI;
  const swing = Math.min(1, Math.hypot(point.x, point.y) / 0.92);
  const scale = MIN_SWING + (1 - MIN_SWING) * swing;
  // The turn happens in the dial's plane; the tilt is applied to the result.
  // Both copies share it, so the shadow tracks the needle for free.
  const turn = `scaleY(${TILT}) rotate(${bearing.toFixed(2)}deg) scale(${scale.toFixed(3)})`;

  return (
    <svg
      viewBox={VIEW_BOX}
      className={cn("kq-compass", className)}
      role="img"
      aria-label={lang === "en" ? "Your interest profile" : "Sening qiziqish profiling"}
    >
      <defs>
        <radialGradient id="kq-face" cx="0.36" cy="0.26" r="0.86">
          <stop offset="0%" stopColor="var(--color-primary)" stopOpacity="0.15" />
          <stop offset="70%" stopColor="var(--color-primary)" stopOpacity="0.05" />
          <stop offset="100%" stopColor="var(--color-primary)" stopOpacity="0.02" />
        </radialGradient>
        {/* Light and shade are painted in black and white over an opaque metal,
            never as `--color-foreground` at an opacity. Foreground inverts with
            the theme, so an alpha that lightens the case in the light theme
            darkens it in the dark one — which is how the case top first shipped
            *duller than the wall beneath it* under `.dark`. White lightens and
            black darkens in both, so the lighting survives the swap. */}
        <linearGradient id="kq-bezel-g" x1="0.1" y1="0" x2="0.75" y2="1">
          <stop offset="0%" stopColor="#ffffff" stopOpacity="0.24" />
          <stop offset="46%" stopColor="#ffffff" stopOpacity="0.03" />
          <stop offset="100%" stopColor="#000000" stopOpacity="0.12" />
        </linearGradient>
        <linearGradient id="kq-barrel-g" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#000000" stopOpacity="0.10" />
          <stop offset="100%" stopColor="#000000" stopOpacity="0.32" />
        </linearGradient>
        {/* The sheen. Reads as glass over the dial, which is the cue that puts
            the needle *inside* the case rather than drawn on its lid. */}
        <linearGradient id="kq-glass-g" x1="0" y1="0" x2="0.6" y2="1">
          <stop offset="0%" stopColor="#ffffff" stopOpacity="0.16" />
          <stop offset="100%" stopColor="#ffffff" stopOpacity="0" />
        </linearGradient>
        <radialGradient id="kq-ground-g">
          <stop offset="0%" stopColor="#000000" stopOpacity="0.18" />
          <stop offset="100%" stopColor="#000000" stopOpacity="0" />
        </radialGradient>
        <clipPath id="kq-face-clip">
          <ellipse cx={C} cy={CY} rx={FACE_R} ry={FACE_R * TILT} />
        </clipPath>
      </defs>

      {/* It sits on something. Drawn first and kept faint — the shadow's job is
          to stop the case floating, not to be looked at. */}
      <ellipse cx={C} cy={CY + CASE_R * TILT + DEPTH - 1} rx={CASE_R * 1.04} ry={8} fill="url(#kq-ground-g)" />

      {/* Case and ring are the same metal, painted flat and then lit — which is
          why each is drawn twice: the shade has to be a black or white glaze
          over an opaque base, not a tint of the text colour. */}
      <path d={BARREL} className="kq-metal" />
      <path d={BARREL} fill="url(#kq-barrel-g)" className="kq-case" />

      {/* The graduated ring, and the face laid on it as a solid plate. */}
      <ellipse cx={C} cy={CY} rx={CASE_R} ry={CASE_R * TILT} className="kq-metal" />
      <ellipse cx={C} cy={CY} rx={CASE_R} ry={CASE_R * TILT} fill="url(#kq-bezel-g)" className="kq-bezel" />
      {TICKS.map((a, i) => {
        // Long under the six types, medium every fifth, hairline otherwise.
        const onType = i % 10 === 0;
        const medium = i % 5 === 0;
        const r0 = CASE_R - (onType ? 12 : medium ? 9.5 : 7.5);
        const r1 = CASE_R - 3;
        const from = flat(Math.cos(a), Math.sin(a), r0);
        const to = flat(Math.cos(a), Math.sin(a), r1);
        return (
          <line
            key={a}
            x1={from.cx}
            y1={from.cy}
            x2={to.cx}
            y2={to.cy}
            className={onType ? "kq-tick kq-tick-major" : "kq-tick"}
          />
        );
      })}

      <ellipse cx={C} cy={CY} rx={FACE_R} ry={FACE_R * TILT} className="kq-face-plate" />
      <ellipse cx={C} cy={CY} rx={FACE_R} ry={FACE_R * TILT} fill="url(#kq-face)" className="kq-face" />
      <ellipse cx={C} cy={CY} rx={FACE_R * 0.62} ry={FACE_R * 0.62 * TILT} className="kq-ring" />
      <ellipse cx={C} cy={CY} rx={FACE_R * 0.31} ry={FACE_R * 0.31 * TILT} className="kq-ring" />
      {/* The bezel casts onto the face it stands over. */}
      <ellipse cx={C} cy={CY} rx={FACE_R - 1.5} ry={(FACE_R - 1.5) * TILT} className="kq-face-shade" />

      {/* The needle's shadow: the same blade, on the plane, nudged the way the
          light falls. Under the glass sheen, so the sheen lies over both. */}
      <g
        className="kq-swing kq-shadow"
        style={{ transform: `translate(${C + 3}px, ${CY + 3}px) ${turn}` }}
      >
        <polygon points={HEAD_L} />
        <polygon points={HEAD_R} />
        <polygon points={TAIL_L} />
        <polygon points={TAIL_R} />
      </g>

      <path d={POST} className="kq-post" />

      <g
        className={cn("kq-swing kq-needle", !live && "kq-needle-idle")}
        style={{ transform: `translate(${C}px, ${CY - LIFT}px) ${turn}` }}
      >
        <polygon points={HEAD_L} className="kq-needle-head" />
        <polygon points={HEAD_R} className="kq-needle-head kq-lit" />
        <polygon points={TAIL_L} className="kq-needle-tail" />
        <polygon points={TAIL_R} className="kq-needle-tail kq-lit" />
      </g>

      {/* Cap last, so the needle turns under it. */}
      <ellipse cx={C} cy={CY - LIFT} rx={5.5} ry={5.5 * TILT + 1.4} className="kq-pivot" />
      <ellipse cx={C} cy={CY - LIFT} rx={1.9} ry={1.9 * TILT + 0.5} className="kq-pivot-dot" />

      <g clipPath="url(#kq-face-clip)">
        <ellipse
          cx={C - 24}
          cy={CY - 14}
          rx={FACE_R * 0.92}
          ry={FACE_R * 0.44}
          fill="url(#kq-glass-g)"
          transform={`rotate(-16 ${C - 24} ${CY - 14})`}
        />
      </g>

      {/* The rose: Holland's six where the model puts them — and drawn upright,
          on their own, un-tilted layer. Skewing the names into the dial's plane
          would cost the rose the one thing it is there for. The near pair clears
          the case front, which the far pair has no reason to. */}
      {TYPE_POINTS.map(({ type, x, y }) => {
        const label = flat(x, y, CASE_R + LABEL_X, CASE_R * TILT + LABEL_Y);
        const near = y < 0 ? -y * DEPTH : 0;
        const on = lead === type;
        return (
          <text
            key={type}
            x={label.cx}
            y={label.cy + near + 3}
            textAnchor={x > 0.3 ? "start" : x < -0.3 ? "end" : "middle"}
            className={cn("kq-type-label", on && "kq-type-on")}
          >
            {say(TYPE_SHORT[type], lang)}
          </text>
        );
      })}
    </svg>
  );
}

/**
 * Memoised on the bearing, because the deck re-renders on every keystroke of
 * state around it. Cheap here, but the needle carries a 700ms swing —
 * re-mounting it mid-flight would make it jump instead of turn.
 */
export const Compass = memo(CompassView, (a, b) => {
  return (
    a.point.x === b.point.x &&
    a.point.y === b.point.y &&
    a.lang === b.lang &&
    a.live === b.live &&
    a.lead === b.lead &&
    a.className === b.className
  );
});
