/**
 * The Task 1 process diagram, in the seven shapes the real paper draws it in.
 *
 * **Why this is not one renderer with one shape.** Every process drill used to
 * come out as the same four-column snake of rounded boxes, whatever it
 * described. That is wrong twice over. It is wrong about the exam — a search
 * through published Task 1 process questions returns rings (the frog and
 * silkworm life cycles, aluminium recycling, the eight stages of publishing a
 * book), single left-to-right pipelines (fish pie, milk), verticals, branches
 * (milk splitting into bottled milk and cheese), merges (limestone, clay,
 * gypsum and water converging on a concrete mixer) and two-panel questions
 * (cement production beside concrete production, the silkworm's life cycle
 * beside the production of silk cloth). And it is wrong about the *language*,
 * which is what the drill is actually for: a ring needs "at which point the
 * cycle begins again", a branch needs "part of the mixture is diverted while
 * the remainder …", a merge needs "X, Y and Z are combined", and a candidate
 * who has only ever met a straight chain writes the wrong final sentence.
 *
 * So `layout` is a pedagogical field, not a decorative one, and
 * `process-layouts.test.ts` caps how much of the corpus any one of them may
 * take. `npm run writing:layouts` prints the current inventory.
 *
 * Everything is black-on-white Arial, like the rest of the visuals, because
 * that is what the paper looks like.
 */

import { processLayout } from "./process-rules";
import type { ProcessSpec } from "./visuals";

const ARIAL = { fontFamily: "Arial, Helvetica, sans-serif" } as const;

/** Arial at 11px runs about 6.1px a character, so ~17 fit across a 120px box. */
const STEP_CHARS = 17;
/** A vertical box is wider, so its labels wrap far later. */
const WIDE_CHARS = 30;

const BW = 120;
const WIDE_BW = 210;
const GX = 40;
const GY = 44;
const STROKE = "#333";

/**
 * Break a stage label onto as many lines as it needs.
 *
 * SVG does not wrap text, so an unwrapped label runs straight out of its box
 * and through the arrow beside it. Wrapping here rather than shortening the
 * labels is what stops the next author hitting the same wall: a diagram whose
 * captions must be under three words is not one you can describe a process
 * with.
 */
export function wrapStep(label: string, chars = STEP_CHARS): string[] {
  const lines: string[] = [];
  let line = "";
  for (const word of label.split(" ")) {
    const next = line ? `${line} ${word}` : word;
    if (next.length > chars && line) {
      lines.push(line);
      line = word;
    } else {
      line = next;
    }
  }
  if (line) lines.push(line);
  return lines;
}

/** A placed box: where it sits, what it says, and the number printed on it. */
interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
  lines: string[];
  /** 1-based stage number, or null for an input/ingredient that is not a stage. */
  n: number | null;
}

function Arrow() {
  return (
    <marker id="arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
      <path d="M0,0 L10,5 L0,10 z" fill={STROKE} />
    </marker>
  );
}

function StepBox({ box }: { box: Box }) {
  // Centre the block of lines under the stage number, whatever its height.
  const top = box.y + (box.n === null ? 0 : 20) + (box.h - (box.n === null ? 0 : 20) - box.lines.length * 13) / 2 + 10;
  return (
    <g>
      <rect x={box.x} y={box.y} width={box.w} height={box.h} rx={8} fill="#fff" stroke={STROKE} strokeWidth={1.5} />
      {box.n !== null && (
        <text x={box.x + box.w / 2} y={box.y + 14} textAnchor="middle" fontSize={10} fill="#777">
          {box.n}
        </text>
      )}
      {box.lines.map((line, li) => (
        <text key={li} x={box.x + box.w / 2} y={top + li * 13} textAnchor="middle" fontSize={11} fill="#111" fontWeight={600}>
          {line}
        </text>
      ))}
    </g>
  );
}

function Line({ x1, y1, x2, y2, dashed }: { x1: number; y1: number; x2: number; y2: number; dashed?: boolean }) {
  return (
    <line
      x1={x1}
      y1={y1}
      x2={x2}
      y2={y2}
      stroke={STROKE}
      strokeWidth={1.5}
      strokeDasharray={dashed ? "5 4" : undefined}
      markerEnd="url(#arrow)"
    />
  );
}

/** The height every box in a diagram takes, so the grid stays regular. */
function boxHeight(all: string[][]): number {
  return 30 + Math.max(...all.map((w) => w.length)) * 13;
}

interface Drawing {
  w: number;
  h: number;
  /** Extra room outside the box grid — a cycle's return arrow lives there. */
  pad?: { left?: number; bottom?: number };
  boxes: Box[];
  edges: { x1: number; y1: number; x2: number; y2: number; dashed?: boolean }[];
  paths?: { d: string; dashed?: boolean; /** Draw the arrowhead. Off for a line that feeds a junction rather than a box. */ head?: boolean }[];
  labels?: { x: number; y: number; text: string; anchor?: "start" | "middle" | "end"; italic?: boolean; bold?: boolean }[];
}

// ── The seven layouts ──────────────────────────────────────────────────────

/** Left to right in one row. Short processes, the commonest shape on the paper. */
function linear(steps: string[], from = 1): Drawing {
  const lines = steps.map((s) => wrapStep(s));
  const bh = boxHeight(lines);
  const boxes = steps.map((_, i) => ({ x: 10 + i * (BW + GX), y: 10, w: BW, h: bh, lines: lines[i]!, n: from + i }));
  const edges = boxes.slice(0, -1).map((b, i) => ({ x1: b.x + BW, y1: 10 + bh / 2, x2: boxes[i + 1]!.x, y2: 10 + bh / 2 }));
  return { w: steps.length * BW + (steps.length - 1) * GX + 20, h: bh + 20, boxes, edges };
}

/** Four across, then back the other way. The default for a long process. */
function snake(steps: string[], cycle: boolean, from = 1): Drawing {
  const cols = Math.min(4, steps.length);
  const rows = Math.ceil(steps.length / cols);
  const lines = steps.map((s) => wrapStep(s));
  const bh = boxHeight(lines);
  const w = cols * BW + (cols - 1) * GX + 20;
  const h = rows * bh + (rows - 1) * GY + 20;
  // Even rows run left to right, odd rows right to left, so arrows stay short.
  const at = (i: number) => {
    const r = Math.floor(i / cols);
    const c = r % 2 === 0 ? i % cols : cols - 1 - (i % cols);
    return { x: 10 + c * (BW + GX), y: 10 + r * (bh + GY), r };
  };
  const boxes = steps.map((_, i) => ({ ...at(i), w: BW, h: bh, lines: lines[i]!, n: from + i }));
  const edges = [];
  for (let i = 0; i + 1 < steps.length; i++) {
    const a = at(i);
    const b = at(i + 1);
    if (a.r === b.r) {
      edges.push({ x1: b.x > a.x ? a.x + BW : a.x, y1: a.y + bh / 2, x2: b.x > a.x ? b.x : b.x + BW, y2: a.y + bh / 2 });
    } else {
      edges.push({ x1: a.x + BW / 2, y1: a.y + bh, x2: b.x + BW / 2, y2: b.y });
    }
  }
  if (!cycle) return { w, h, boxes, edges };
  // A return arrow around the outside: a diagonal from the last stage back to
  // the first would cross whatever is in its way, and on a snake that is every
  // other stage.
  const last = at(steps.length - 1);
  return {
    w,
    h: h + 34,
    pad: { left: 22 },
    boxes,
    edges,
    paths: [{ d: `M${last.x + BW / 2},${last.y + bh} V${h + 12} H${-10} V${10 + bh / 2} H${8}`, dashed: true }],
    labels: [{ x: w / 2, y: h + 26, text: "the cycle repeats", anchor: "middle", italic: true }],
  };
}

/** One column, top to bottom. Wide boxes, so a stage may be a whole clause. */
function vertical(steps: string[], from = 1): Drawing {
  const lines = steps.map((s) => wrapStep(s, WIDE_CHARS));
  const bh = boxHeight(lines);
  const gap = 30;
  const boxes = steps.map((_, i) => ({ x: 10, y: 10 + i * (bh + gap), w: WIDE_BW, h: bh, lines: lines[i]!, n: from + i }));
  const edges = boxes.slice(0, -1).map((b) => ({ x1: 10 + WIDE_BW / 2, y1: b.y + bh, x2: 10 + WIDE_BW / 2, y2: b.y + bh + gap }));
  return { w: WIDE_BW + 20, h: steps.length * bh + (steps.length - 1) * gap + 20, boxes, edges };
}

/**
 * A ring: stages round a circle, the last feeding the first.
 *
 * This is the shape a life cycle is actually printed in — the frog, the
 * silkworm, aluminium recycling — and drawing one as a straight chain teaches
 * a candidate to end the report with "finally" when the diagram's whole point
 * is that there is no finally.
 */
function ring(steps: string[], centre?: string, from = 1): Drawing {
  const n = steps.length;
  const lines = steps.map((s) => wrapStep(s));
  const bh = boxHeight(lines);
  // Radius from the circumference each box needs, floored so three stages do
  // not collapse into one another.
  const r = Math.max(120, (n * (BW + 26)) / (2 * Math.PI));
  const cx = r + BW / 2 + 10;
  const cy = r + bh / 2 + 10;
  const pos = steps.map((_, i) => {
    const a = -Math.PI / 2 + (i * 2 * Math.PI) / n;
    return { cx: cx + r * Math.cos(a), cy: cy + r * Math.sin(a), a };
  });
  const boxes = steps.map((_, i) => ({
    x: pos[i]!.cx - BW / 2,
    y: pos[i]!.cy - bh / 2,
    w: BW,
    h: bh,
    lines: lines[i]!,
    n: from + i,
  }));
  // Arcs run box-edge to box-edge along the circle, so no arrow crosses a box.
  const inset = Math.min(0.5, Math.PI / n / 1.6);
  const paths = steps.map((_, i) => {
    const a1 = -Math.PI / 2 + (i * 2 * Math.PI) / n + inset;
    const a2 = -Math.PI / 2 + ((i + 1) * 2 * Math.PI) / n - inset;
    const p1 = [cx + r * Math.cos(a1), cy + r * Math.sin(a1)];
    const p2 = [cx + r * Math.cos(a2), cy + r * Math.sin(a2)];
    return { d: `M${p1[0]!.toFixed(1)},${p1[1]!.toFixed(1)} A${r},${r} 0 0 1 ${p2[0]!.toFixed(1)},${p2[1]!.toFixed(1)}` };
  });
  const labels = centre
    ? wrapStep(centre, 22).map((text, li, arr) => ({
        x: cx,
        y: cy + (li - (arr.length - 1) / 2) * 15,
        text,
        anchor: "middle" as const,
        bold: true,
      }))
    : [];
  return { w: cx + r + BW / 2 + 10, h: cy + r + bh / 2 + 10, boxes, edges: [], paths, labels };
}

/**
 * A stem that splits: one chain that becomes two named ones.
 *
 * The arms sit *after* the split, one above the stem line and one below, and
 * are reached by elbows rather than diagonals — which is both what the paper
 * draws (a fractionating column sends light fractions up and heavy fractions
 * down) and the only arrangement in which the second arm's arrow does not run
 * straight through the first arm's boxes.
 */
function branch(steps: string[], arms: { label: string; steps: string[] }[]): Drawing {
  const all = [...steps, ...arms.flatMap((a) => a.steps)].map((s) => wrapStep(s));
  const bh = boxHeight(all);
  const rowGap = 40;
  const row = (i: number) => 10 + i * (bh + rowGap);
  // Arm 0 above, the stem in the middle, the rest below. With one arm the stem
  // still sits in the middle row so the elbow has somewhere to go.
  const stemRow = 1;
  const armX = 10 + steps.length * (BW + GX);
  const boxes: Box[] = steps.map((s, i) => ({ x: 10 + i * (BW + GX), y: row(stemRow), w: BW, h: bh, lines: wrapStep(s), n: i + 1 }));
  const edges = boxes.slice(0, -1).map((b, i) => ({ x1: b.x + BW, y1: b.y + bh / 2, x2: boxes[i + 1]!.x, y2: b.y + bh / 2 }));
  const paths: NonNullable<Drawing["paths"]> = [];
  const labels: NonNullable<Drawing["labels"]> = [];
  const split = boxes[boxes.length - 1]!;
  // The elbow turns halfway across the gap, so both arms share one stub out of
  // the split box instead of each drawing its own overlapping one.
  const turn = armX - GX / 2;
  let n = steps.length;
  let widest = armX;
  arms.forEach((arm, ai) => {
    const y = row(ai === 0 ? 0 : stemRow + ai);
    arm.steps.forEach((label, i) => {
      boxes.push({ x: armX + i * (BW + GX), y, w: BW, h: bh, lines: wrapStep(label), n: ++n });
      if (i > 0) {
        edges.push({ x1: armX + (i - 1) * (BW + GX) + BW, y1: y + bh / 2, x2: armX + i * (BW + GX), y2: y + bh / 2 });
      }
    });
    paths.push({ d: `M${split.x + BW},${split.y + bh / 2} H${turn} V${y + bh / 2} H${armX}` });
    // The label names the arm, so it sits on the arm's own run — outside the
    // elbow, clear of the box it points at.
    labels.push({ x: turn - 4, y: y + bh / 2 - 7, text: arm.label, anchor: "end", italic: true });
    widest = Math.max(widest, armX + arm.steps.length * BW + (arm.steps.length - 1) * GX + 10);
  });
  // One row per arm plus the stem's own. Counting a row the drawing never
  // fills leaves a band of white below it that reads as a missing stage.
  const rows = Math.max(arms.length + 1, 2);
  return { w: Math.max(widest, 10 + steps.length * BW + (steps.length - 1) * GX + 10), h: rows * bh + (rows - 1) * rowGap + 20, boxes, edges, paths, labels };
}

/**
 * Several inputs converging on one chain — the concrete mixer, the furnace
 * charged with sand, soda ash and limestone.
 */
function merge(inputs: string[], steps: string[]): Drawing {
  const lines = [...inputs, ...steps].map((s) => wrapStep(s));
  const bh = boxHeight(lines);
  const gap = 18;
  const colH = inputs.length * bh + (inputs.length - 1) * gap;
  const chainY = 10 + colH / 2 - bh / 2;
  const boxes: Box[] = inputs.map((s, i) => ({ x: 10, y: 10 + i * (bh + gap), w: BW, h: bh, lines: wrapStep(s), n: null }));
  steps.forEach((s, i) => {
    boxes.push({ x: 10 + (i + 1) * (BW + GX), y: chainY, w: BW, h: bh, lines: wrapStep(s), n: i + 1 });
  });
  // The inputs meet on a short vertical bus and one arrow goes on from there.
  // Three arrowheads landing on the same point overlap into a black blot, and
  // the picture the paper draws is a manifold, not three separate deliveries.
  const bus = 10 + BW + GX / 2;
  const mid = chainY + bh / 2;
  const paths = inputs.map((_, i) => {
    const y = 10 + i * (bh + gap) + bh / 2;
    return { d: `M${10 + BW},${y} H${bus} V${mid}`, head: false };
  });
  const edges = [{ x1: bus, y1: mid, x2: 10 + BW + GX, y2: mid }];
  for (let i = 0; i + 1 < steps.length; i++) {
    edges.push({ x1: 10 + (i + 1) * (BW + GX) + BW, y1: chainY + bh / 2, x2: 10 + (i + 2) * (BW + GX), y2: chainY + bh / 2 });
  }
  return {
    w: (steps.length + 1) * (BW + GX) + 10,
    h: Math.max(colH, bh) + 24,
    boxes,
    edges,
    paths,
    labels: [{ x: 10 + BW / 2, y: Math.max(colH, bh) + 20, text: "inputs", anchor: "middle", italic: true }],
  };
}

// ── The component ──────────────────────────────────────────────────────────

function draw(spec: ProcessSpec, steps: string[], layout: string, from: number): Drawing {
  switch (layout) {
    case "linear":
      return linear(steps, from);
    case "vertical":
      return vertical(steps, from);
    case "cycle":
      return ring(steps, spec.centre, from);
    case "branch":
      return branch(steps, spec.arms ?? []);
    case "merge":
      return merge(spec.inputs ?? [], steps);
    default:
      return snake(steps, false, from);
  }
}

/** One diagram — or one panel of a two-panel question. */
function Panel({ spec, steps, layout, label, from = 1 }: { spec: ProcessSpec; steps: string[]; layout: string; label?: string; from?: number }) {
  const d = draw(spec, steps, layout, from);
  const padL = d.pad?.left ?? 0;
  // Never scale *up*. An SVG has no intrinsic size, so `w-full` alone will
  // happily stretch a tall, narrow drawing — a vertical chain is ~230 units
  // across — to a 820px frame and render its 11px labels at 40px. Capping at
  // the natural width makes a narrow diagram a narrow column centred on the
  // page, which is how the paper prints one, and leaves `w-full` doing its
  // real job of shrinking on a phone.
  const style = { ...ARIAL, maxWidth: d.w + padL };
  return (
    <div className="w-full">
      {label && <p className="mb-1 text-center text-xs font-semibold text-black">{label}</p>}
      <svg
        viewBox={`${-padL} 0 ${d.w + padL} ${d.h}`}
        role="img"
        aria-label={label ? `${label}: ${spec.title}` : spec.title}
        className="mx-auto h-auto drill-visual w-full"
        style={style}
      >
        <defs>
          <Arrow />
        </defs>
        {d.paths?.map((p, i) => (
          <path key={`p${i}`} d={p.d} fill="none" stroke={STROKE} strokeWidth={1.5} strokeDasharray={p.dashed ? "5 4" : undefined} markerEnd={p.head === false ? undefined : "url(#arrow)"} />
        ))}
        {d.edges.map((e, i) => (
          <Line key={`e${i}`} {...e} />
        ))}
        {d.boxes.map((b, i) => (
          <StepBox key={`b${i}`} box={b} />
        ))}
        {d.labels?.map((l, i) => (
          <text
            key={`l${i}`}
            x={l.x}
            y={l.y}
            textAnchor={l.anchor ?? "start"}
            fontSize={l.bold ? 12 : 10}
            fill={l.bold ? "#111" : "#555"}
            fontStyle={l.italic ? "italic" : undefined}
            fontWeight={l.bold ? 700 : undefined}
          >
            {l.text}
          </text>
        ))}
      </svg>
    </div>
  );
}

export function ProcessSvg({ spec }: { spec: ProcessSpec }) {
  const layout = processLayout(spec);
  if (layout === "panels") {
    // Two related processes on one page — cement production beside concrete
    // production, the silkworm's life cycle beside the making of silk cloth.
    // The candidate's first sentence has to cover both, which is the only
    // thing this shape is teaching.
    const [a, b] = spec.panelLabels ?? ["Stage one", "Stage two"];
    return (
      <div className="grid gap-4 sm:grid-cols-2">
        <Panel spec={spec} steps={spec.steps} layout={spec.panelLayouts?.[0] ?? "vertical"} label={a} />
        {/* The right panel keeps counting where the left one stopped: a two-panel
            question is still one numbered process, and an exercise that says
            "stage six" must be able to point at a box that says 6. */}
        <Panel spec={spec} steps={spec.second ?? []} layout={spec.panelLayouts?.[1] ?? "vertical"} label={b} from={spec.steps.length + 1} />
      </div>
    );
  }
  return <Panel spec={spec} steps={spec.steps} layout={layout} />;
}
