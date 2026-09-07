/**
 * One-off: seed the owner's planner canvas with a demo scene.
 *
 * This is the board that shows up in marketing screenshots, so it is written to
 * look like a real student's 4-minute Task 2 plan — not a feature diagram.
 * Mirrors what PUT /api/planner/canvas stores (elements + viewBackgroundColor).
 *
 * Usage: node --env-file=.env.local scripts/archive/one-off/write-planner-canvas.mjs
 */
import { neon } from "@neondatabase/serverless";

const sql = neon(process.env.DATABASE_URL);
const EMAIL = "avazbeksj@gmail.com";

let seed = 1;
const nextSeed = () => (seed = (seed * 1103515245 + 12345) % 2147483647);

const INK = "#1e1e1e";
const MUTED = "#868e96";
const BODY = "#495057";

const base = (over) => ({
  angle: 0,
  strokeColor: INK,
  backgroundColor: "transparent",
  fillStyle: "solid",
  strokeWidth: 1,
  strokeStyle: "solid",
  roughness: 1,
  opacity: 100,
  groupIds: [],
  frameId: null,
  roundness: over.type === "rectangle" ? { type: 3 } : null,
  seed: nextSeed(),
  version: 1,
  versionNonce: nextSeed(),
  isDeleted: false,
  boundElements: null,
  updated: 1,
  link: null,
  locked: false,
  ...over,
});

// Excalidraw recomputes text metrics on load, so these dimensions are a hint.
const text = (id, x, y, str, size = 16, color = INK) =>
  base({
    id,
    type: "text",
    x,
    y,
    width: Math.max(...str.split("\n").map((l) => l.length)) * size * 0.55,
    height: str.split("\n").length * size * 1.25,
    strokeColor: color,
    text: str,
    originalText: str,
    fontSize: size,
    fontFamily: 1,
    textAlign: "left",
    verticalAlign: "top",
    containerId: null,
    lineHeight: 1.25,
    autoResize: true,
    baseline: size,
  });

const box = (id, x, y, width, height, backgroundColor, strokeColor = INK) =>
  base({ id, type: "rectangle", x, y, width, height, backgroundColor, strokeColor });

const arrow = (id, x, y, dx, dy) =>
  base({
    id,
    type: "arrow",
    x,
    y,
    width: Math.abs(dx),
    height: Math.abs(dy),
    points: [
      [0, 0],
      [dx, dy],
    ],
    lastCommittedPoint: null,
    startBinding: null,
    endBinding: null,
    startArrowhead: null,
    endArrowhead: "arrow",
    elbowed: false,
  });

const line = (id, x, y, points, strokeColor = INK, strokeWidth = 2) =>
  base({
    id,
    type: "line",
    x,
    y,
    width: Math.max(...points.map((p) => p[0])) - Math.min(...points.map((p) => p[0])),
    height: Math.max(...points.map((p) => p[1])) - Math.min(...points.map((p) => p[1])),
    strokeColor,
    strokeWidth,
    points,
    lastCommittedPoint: null,
    startBinding: null,
    endBinding: null,
    startArrowhead: null,
    endArrowhead: null,
  });

const elements = [
  // ── the prompt ────────────────────────────────────────────────────────────
  text("t-title", 80, 56, "Writing Task 2 — plan it before you write", 30),
  text("t-sub", 80, 102, "40 minutes · 250+ words · 4 of them spent here", 15, MUTED),

  box("q-box", 80, 146, 1000, 78, "#f8f9fa", "#adb5bd"),
  text(
    "q-text",
    104,
    166,
    '"Some people think university education should be free for everyone.\n Discuss both views and give your own opinion."',
    17,
    "#343a40",
  ),

  // ── both views + my view ──────────────────────────────────────────────────
  box("c1", 80, 268, 300, 216, "#e7f5ff"),
  text("c1-h", 102, 288, "VIEW 1 · free for all", 18),
  text(
    "c1-b",
    102,
    324,
    "• widens access — poor ≠ shut out\n• more grads → stronger economy\n• Germany, Norway already do it\n   → enrolment up ~22%",
    14,
    BODY,
  ),

  box("c2", 430, 268, 300, 216, "#fff4e6"),
  text("c2-h", 452, 288, "VIEW 2 · students pay", 18),
  text(
    "c2-b",
    452,
    324,
    "• the public purse isn't infinite\n• a degree = private gain\n• fees fund quality + choice\n• loans repay only after £27k",
    14,
    BODY,
  ),

  box("c3", 780, 268, 300, 216, "#ebfbee"),
  text("c3-h", 802, 288, "MY VIEW", 18),
  text(
    "c3-b",
    802,
    324,
    "• free for STEM + teaching\n• income-linked fees for the rest\n• answer both sides, then\n   commit to a condition",
    14,
    BODY,
  ),

  text("t-note", 80, 508, "planned in 4 min ✎", 13, MUTED),

  arrow("a1", 230, 490, 190, 72),
  arrow("a2", 580, 490, 0, 72),
  arrow("a3", 930, 490, -190, 72),

  box("k-box", 330, 568, 500, 92, "#fff3bf"),
  text("k-h", 352, 586, "CONCLUSION", 16),
  text(
    "k-t",
    352,
    614,
    "Fund the degrees the country is short of; charge the rest\nby income — access without handing the bill to everyone.",
    14,
    BODY,
  ),

  // ── how the 40 minutes get spent ──────────────────────────────────────────
  text("tb-h", 80, 700, "the 40 minutes", 14, MUTED),
  box("tb1", 80, 726, 80, 34, "#d0ebff"),
  text("tb1-t", 98, 735, "5 plan", 13, BODY),
  box("tb2", 166, 726, 300, 34, "#b2f2bb"),
  text("tb2-t", 258, 735, "30 write", 13, BODY),
  box("tb3", 472, 726, 80, 34, "#ffd8a8"),
  text("tb3-t", 488, 735, "5 check", 13, BODY),

  // ── side notes ────────────────────────────────────────────────────────────
  box("n1", 1140, 146, 340, 196, "#f3f0ff"),
  text("n1-h", 1162, 166, "linkers that score", 18),
  text(
    "n1-b",
    1162,
    200,
    "Admittedly, …\nA more decisive factor is …\nThis is not to say that …\nOn balance, …",
    14,
    BODY,
  ),

  box("n2", 1140, 372, 340, 168, "#fff0f6"),
  text("n2-h", 1162, 392, "words I keep losing", 18),
  text(
    "n2-b",
    1162,
    426,
    "subsidise · means-tested\ntuition fees · public purse\nsocial mobility · levy",
    14,
    BODY,
  ),

  box("n3", 1140, 570, 340, 190, "#e6fcf5"),
  text("n3-h", 1162, 590, "where I am", 18),
];

// Mini band tracker inside the "where I am" note.
const bands = [
  ["L", 7.5, "#74c0fc"],
  ["R", 8.0, "#63e6be"],
  ["W", 6.5, "#ffa8a8"],
  ["S", 7.0, "#ffd43b"],
];
bands.forEach(([label, band, color], i) => {
  const y = 630 + i * 32;
  elements.push(text(`bd-l-${label}`, 1162, y - 2, label, 13, BODY));
  elements.push(box(`bd-b-${label}`, 1188, y, Math.round((band / 9) * 230), 16, color));
  elements.push(text(`bd-v-${label}`, 1188 + Math.round((band / 9) * 230) + 8, y - 2, band.toFixed(1), 13, BODY));
});

// ── the daily half of the canvas: a checklist and a journal ────────────────
elements.push(
  text("d-label", 80, 812, "the daily bit — same canvas, no second app", 14, MUTED),
  box("todo-card", 80, 842, 460, 296, "#ffffff", "#adb5bd"),
  text("todo-h", 104, 862, "today", 18),
  text("todo-count", 448, 866, "2 / 6", 14, MUTED),
);

const todos = [
  ["Listening C19 T2 §3–4 — 8/10", true],
  ["Vocab deck: 20 cards", true],
  ["Reading — T/F/NG drill ×2", false],
  ["Task 2 essay → send to grader", false],
  ['Speaking P2: "a skill you learned"', false],
  ["15 min shadowing (BBC 6-minute)", false],
];
todos.forEach(([label, done], i) => {
  const y = 900 + i * 38;
  elements.push(box(`todo-cb-${i}`, 104, y, 18, 18, done ? "#d3f9d8" : "transparent"));
  if (done) {
    elements.push(
      line(`todo-tick-${i}`, 107, y + 9, [
        [0, 0],
        [5, 6],
        [13, -7],
      ], "#2f9e44"),
    );
  }
  elements.push(text(`todo-t-${i}`, 134, y, label, 14, done ? MUTED : BODY));
});

elements.push(
  box("jr-card", 580, 842, 500, 296, "#fff9db"),
  text("jr-h", 604, 862, "journal · 20 Aug", 18),
  text(
    "jr-b",
    604,
    900,
    "§4 map labelling killed me again. I hear the turn,\nI lose the compass words. → 10 min map drills\nbefore Thursday.\n\nTask 2: ran out of road at 34 min. Plan was fine,\nthe intro was too fancy. Two sentences next time.\n\nWin: no fillers in Part 2. First time ever.",
    14,
    BODY,
  ),
  text("jr-energy", 604, 1094, "energy", 13, MUTED),
);
for (let i = 0; i < 5; i += 1) {
  elements.push(box(`jr-e-${i}`, 668 + i * 26, 1092, 18, 18, i < 3 ? "#ffd43b" : "transparent"));
}

const [profile] = await sql`
  SELECT id FROM documents
  WHERE collection = 'profiles' AND lower(data->>'email') = ${EMAIL}`;
if (!profile) throw new Error(`no profile for ${EMAIL}`);

const scene = { elements, appState: { viewBackgroundColor: "#ffffff" } };
const bytes = JSON.stringify(scene).length;
if (elements.length > 5000 || bytes > 1_000_000) throw new Error("over the API's size ceiling");

const data = { scene, updated_at: new Date().toISOString() };
await sql`
  INSERT INTO documents (collection, id, data, updated_at)
  VALUES ('planner_canvas', ${profile.id}, ${JSON.stringify(data)}::jsonb, now())
  ON CONFLICT (collection, id) DO UPDATE SET data = EXCLUDED.data, updated_at = now()`;

const [row] = await sql`
  SELECT jsonb_array_length(data->'scene'->'elements') AS elements,
         length(data::text) AS bytes,
         data->>'updated_at' AS updated_at
  FROM documents WHERE collection = 'planner_canvas' AND id = ${profile.id}`;
console.log(`wrote canvas for ${profile.id}:`, row);
