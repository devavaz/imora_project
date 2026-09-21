/**
 * Declarative plan/diagram spec → IELTS-style SVG.
 *
 * Written for the one thing our map_labeling and diagram_labeling drills were
 * missing: an actual picture. The official task description is explicit that
 * this type "assesses the ability to understand … a description of a place, and
 * to relate this to a visual representation … language expressing spatial
 * relationships and directions" (ielts.org, Listening test format). Without a
 * drawing there is nothing to relate the description *to*, and the task decays
 * into guesswork — which is exactly what our 35 map drills were doing.
 *
 * The house style is copied off the UCLES sample plan (Cambridge "Listening
 * Task Type 3" teacher's pack, the town-library plan): thin black rules, white
 * fill, one capital letter centred in each candidate room, a handful of
 * *given* landmarks for orientation, an entrance arrow, and a north point.
 *
 * A spec is deliberately small — coordinates in a 0..w / 0..h box — so one
 * drill's plan is ~15 lines of JSON that a human can eyeball and correct.
 *
 *   { w, h, title, compass, shell, paths, boxes, notes, shapes, links, callouts }
 *
 * boxes[] is the only load-bearing list:
 *   { letter: "A", x, y, w, h }        → a lettered candidate position
 *   { label: "Café", x, y, w, h }      → a landmark that is *given* on the plan
 *   shape: "rect" (default) | "circle" | "none"
 *
 * ── Legibility rules (added after auditing all 73 drawings) ──────────────
 *
 * The first cut drew everything in one ink: the sun's rays, the rising heat and
 * the numbered pointer that asks "what is this?" were all 1.4px black. On the
 * greenhouse drill three of six pointers landed *on* an arrow, so the candidate
 * was hunting for a dot on a black line in a thicket of black lines. That is
 * not a hard question, it is an unreadable one. Three rules follow:
 *
 * 1. A pointer is not part of the picture. Leader lines are grey, thinner than
 *    the artwork, and the number rides in a haloed badge so it can never be
 *    read as a label belonging to the drawing.
 * 2. A pointer that lands on a line ends in an open ring, not a filled dot —
 *    a black dot on a black line is invisible. Detected automatically.
 * 3. Arrows that mean something (light, heat, water, air, motion) carry a
 *    `role` and are coloured. Once the rays are amber the pointers stop
 *    competing with them, and the colour teaches the content for free.
 *
 * Two layout rules ride along: every drawing is auto-cropped to its own
 * content, because half the specs reserved a canvas twice the height they drew
 * into and rendered at half the size they could have; and all text carries a
 * halo, because numbers were landing on top of given labels.
 *
 * Fills are passed through untouched on purpose. An early pass clamped
 * near-white fills for contrast and wrecked the drawings that ramp greyscale
 * deliberately — a tree's growth rings alternate #fdfdfd/#f4f4f4/#ededed, and
 * flattening the light end inverted the ring order. Every shape already
 * carries a stroke, so a pale fill is a tint, not an invisible shape.
 *
 * Nothing here knows about drills; `render(spec)` returns an SVG string.
 */

const PAD = 10;
/** Breathing room between the artwork and the edge of the cropped canvas. */
const CROP_PAD = 14;

const esc = (s) =>
  String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

const round = (n) => Math.round(n * 10) / 10;

// ── ink ───────────────────────────────────────────────────────────────────
const INK = "#111";
/** Pointers sit back from the artwork so the two never read as one line. */
const LEAD = "#6b7683";
const HALO = "#ffffff";

/**
 * Arrows that carry meaning. Keyed off `link.role`; anything unrecognised (and
 * anything with no role) stays black, so every existing spec renders unchanged
 * except for the parts that opt in.
 */
const ROLE_INK = {
  light: "#b9770e",
  heat: "#b03a2e",
  water: "#1a6ea8",
  air: "#17806d",
  motion: "#6c3fa0",
  gas: "#7d6608",
};
const ROLE_LABEL = {
  light: "light",
  heat: "heat",
  water: "water",
  air: "air",
  motion: "movement",
  gas: "gas",
};
const roleInk = (r) => ROLE_INK[r] ?? INK;

/** Wrap on explicit \n first, then greedily on width. */
function wrapLines(text, maxChars) {
  const out = [];
  for (const hard of String(text).split("\n")) {
    let line = "";
    for (const word of hard.split(/\s+/).filter(Boolean)) {
      if (!line) line = word;
      else if ((line + " " + word).length <= maxChars) line += " " + word;
      else {
        out.push(line);
        line = word;
      }
    }
    out.push(line);
  }
  return out.filter((l) => l !== "");
}

/** Arial-ish advance width; used for both layout and the crop box. */
const textWidth = (s, size) => String(s).length * size * 0.55;

function textBlock(text, cx, cy, { size = 12, weight = 400, maxChars = 16, fill = INK } = {}) {
  const lines = wrapLines(text, maxChars);
  const lh = size * 1.18;
  const top = cy - ((lines.length - 1) * lh) / 2;
  return lines
    .map(
      (l, i) =>
        `<text x="${round(cx)}" y="${round(top + i * lh)}" text-anchor="middle" ` +
        `dominant-baseline="central" font-size="${size}" font-weight="${weight}" fill="${fill}">${esc(l)}</text>`,
    )
    .join("");
}

function renderBox(b) {
  const shape = b.shape ?? "rect";
  const cx = b.x + b.w / 2;
  const cy = b.y + b.h / 2;
  const parts = [];

  if (shape === "circle") {
    parts.push(
      `<ellipse cx="${round(cx)}" cy="${round(cy)}" rx="${round(b.w / 2)}" ry="${round(b.h / 2)}" ` +
        `fill="${b.fill ?? "#fff"}" stroke="${INK}" stroke-width="1.4"/>`,
    );
  } else if (shape !== "none") {
    parts.push(
      `<rect x="${round(b.x)}" y="${round(b.y)}" width="${round(b.w)}" height="${round(b.h)}" ` +
        `fill="${b.fill ?? "#fff"}" stroke="${INK}" stroke-width="1.4"${b.dashed ? ' stroke-dasharray="5 4"' : ""}/>`,
    );
  }

  if (b.letter) {
    // The letter is the answer token — big, bold, unmistakable, exactly as on
    // the UCLES plan where rooms carry nothing but A–I.
    parts.push(textBlock(b.letter, cx, cy, { size: b.letterSize ?? 26, weight: 700, maxChars: 2 }));
  }
  if (b.label) {
    const cy2 = b.letter ? cy + (b.letterSize ?? 26) * 0.85 : cy;
    parts.push(
      textBlock(b.label, cx, cy2, {
        size: b.labelSize ?? 12,
        maxChars: b.labelChars ?? Math.max(8, Math.floor(b.w / 6.6)),
        fill: INK,
      }),
    );
  }
  return parts.join("");
}

/** Straight or elbowed connector with an optional arrowhead — used by diagrams. */
function renderLink(l) {
  const pts = (l.points ?? []).map((p) => `${round(p[0])},${round(p[1])}`).join(" ");
  const ink = roleInk(l.role);
  const marker = l.arrow === false ? "" : ` marker-end="url(#arrow-${l.role && ROLE_INK[l.role] ? l.role : "ink"})"`;
  return (
    `<polyline points="${pts}" fill="none" stroke="${ink}" stroke-width="${l.width ?? 1.8}" ` +
    `stroke-linecap="round" stroke-linejoin="round"` +
    `${l.dashed ? ' stroke-dasharray="5 4"' : ""}${marker}/>`
  );
}

function renderNote(n) {
  const anchor = n.anchor ?? "middle";
  const size = n.size ?? 12;
  const lines = wrapLines(n.text, n.maxChars ?? 24);
  const lh = size * 1.2;
  return lines
    .map(
      (l, i) =>
        `<text x="${round(n.x)}" y="${round(n.y + i * lh)}" text-anchor="${anchor}" ` +
        `dominant-baseline="central" font-size="${size}" font-weight="${n.bold ? 700 : 400}" ` +
        `font-style="${n.italic ? "italic" : "normal"}" fill="${n.fill ?? INK}">${esc(l)}</text>`,
    )
    .join("");
}

/** Grey strip: corridor, road, path, river. */
function renderPath(p) {
  const fill = p.kind === "water" ? "#cfe2ee" : p.kind === "grass" ? "#dfebd6" : "#e6e6e6";
  if (p.points) {
    return (
      `<polyline points="${p.points.map((q) => `${round(q[0])},${round(q[1])}`).join(" ")}" ` +
      `fill="none" stroke="${fill}" stroke-width="${p.width ?? 22}" stroke-linejoin="round" stroke-linecap="round"/>`
    );
  }
  return (
    `<rect x="${round(p.x)}" y="${round(p.y)}" width="${round(p.w)}" height="${round(p.h)}" ` +
    `fill="${fill}" stroke="none"/>`
  );
}

/** North point, drawn top-right unless placed. */
function renderCompass(c, w) {
  const x = c.x ?? w - 34;
  const y = c.y ?? 34;
  return (
    `<g>` +
    `<line x1="${x}" y1="${y + 15}" x2="${x}" y2="${y - 13}" stroke="${INK}" stroke-width="1.4" marker-end="url(#arrow-ink)"/>` +
    `<text x="${x}" y="${y + 26}" text-anchor="middle" font-size="11" font-weight="700" fill="${INK}">N</text>` +
    `</g>`
  );
}

/**
 * Where the entrance caption sits, so the crop box and the drawing agree.
 *
 * The caption has to grow *away* from the arrow. It did not, and the text halo
 * turned that into a missing arrow: with `dir: "down"` the shaft runs e.y →
 * e.y+18 while the caption anchored at e.y-12, so a two-line caption dropped
 * its second line onto e.y+1.2 — straight down the shaft — and the halo behind
 * that line rubbed the shaft out. All three maps that point down were left with
 * a bare arrowhead floating under the text. Centring a horizontal caption on
 * e.x had the same effect on the wall the arrow pierces.
 */
function entranceCaption(e) {
  const dir = e.dir ?? "up";
  const lines = wrapLines(e.text ?? "Entrance", 22);
  const lh = 11 * 1.2;
  if (dir === "down") return { lines, x: e.x, y: e.y - 12 - lh * (lines.length - 1), anchor: "middle" };
  if (dir === "up") return { lines, x: e.x, y: e.y + 14, anchor: "middle" };
  // Horizontal: hang the text off the outside of the arrow, clear of the wall.
  return { lines, x: e.x, y: e.y + 16, anchor: dir === "right" ? "end" : "start" };
}

/** Entrance / "you are here" marker: a short arrow plus a caption. */
function renderEntrance(e) {
  const dx = { up: [0, -18], down: [0, 18], left: [-18, 0], right: [18, 0] }[e.dir ?? "up"];
  const cap = entranceCaption(e);
  return (
    `<line x1="${round(e.x)}" y1="${round(e.y)}" x2="${round(e.x + dx[0])}" y2="${round(e.y + dx[1])}" ` +
    `stroke="${INK}" stroke-width="1.8" marker-end="url(#arrow-ink)"/>` +
    renderNote({ text: e.text ?? "Entrance", x: cap.x, y: cap.y, size: 11, bold: true, maxChars: 22, anchor: cap.anchor })
  );
}

/**
 * Free-form line-drawing primitives, for the cross-sections that diagram
 * labelling needs (an eye, a heart, a turbine) where rooms-and-corridors does
 * not apply.
 */
function renderShape(s) {
  const stroke = s.stroke ?? INK;
  const fill = s.fill ?? "none";
  const sw = s.width ?? 1.4;
  const dash = s.dashed ? ' stroke-dasharray="5 4"' : "";
  const common = `fill="${fill}" stroke="${stroke}" stroke-width="${sw}"${dash}`;
  switch (s.kind) {
    case "ellipse":
      return `<ellipse cx="${round(s.cx)}" cy="${round(s.cy)}" rx="${round(s.rx)}" ry="${round(s.ry ?? s.rx)}" ${common}/>`;
    case "rect":
      return `<rect x="${round(s.x)}" y="${round(s.y)}" width="${round(s.w)}" height="${round(s.h)}" rx="${s.r ?? 0}" ${common}/>`;
    case "line":
      return `<line x1="${round(s.x1)}" y1="${round(s.y1)}" x2="${round(s.x2)}" y2="${round(s.y2)}" ${common}/>`;
    case "polygon":
      return `<polygon points="${s.points.map((p) => `${round(p[0])},${round(p[1])}`).join(" ")}" ${common}/>`;
    case "polyline":
      return `<polyline points="${s.points.map((p) => `${round(p[0])},${round(p[1])}`).join(" ")}" ${common}/>`;
    case "path":
      return `<path d="${s.d}" ${common}/>`;
    default:
      return "";
  }
}

/**
 * Flatten a path's `d` into a polyline: M L H V C Q A Z, absolute and relative.
 *
 * Worth the 60 lines. The first cut just scraped every number out of `d` and
 * treated the pairs as points, which is only correct for absolute commands —
 * "M 150,262 q 6,44 4,74" became the points (150,262) (6,44) (4,74), dragging
 * the crop box to the top-left corner of the canvas and putting the bee's leg
 * nowhere near where it is drawn.
 */
function flattenPath(d, steps = 16) {
  const toks = String(d).match(/[A-Za-z]|-?\d*\.?\d+(?:e[-+]?\d+)?/gi) ?? [];
  const pts = [];
  let i = 0, cx = 0, cy = 0, sx = 0, sy = 0, cmd = "";
  const num = () => parseFloat(toks[i++]);
  const push = (x, y) => pts.push([x, y]);
  const bez = (p0, p1, p2, p3) => {
    for (let t = 1; t <= steps; t++) {
      const u = t / steps, m = 1 - u;
      push(
        m*m*m*p0[0] + 3*m*m*u*p1[0] + 3*m*u*u*p2[0] + u*u*u*p3[0],
        m*m*m*p0[1] + 3*m*m*u*p1[1] + 3*m*u*u*p2[1] + u*u*u*p3[1],
      );
    }
  };
  const quad = (p0, p1, p2) => {
    for (let t = 1; t <= steps; t++) {
      const u = t / steps, m = 1 - u;
      push(m*m*p0[0] + 2*m*u*p1[0] + u*u*p2[0], m*m*p0[1] + 2*m*u*p1[1] + u*u*p2[1]);
    }
  };
  const arc = (x1, y1, rx, ry, rot, laf, sf, x2, y2) => {
    // Endpoint → centre parameterisation (SVG implementation notes F.6.5).
    if (!rx || !ry) { push(x2, y2); return; }
    const f = (rot * Math.PI) / 180, cs = Math.cos(f), sn = Math.sin(f);
    const dx = (x1 - x2) / 2, dy = (y1 - y2) / 2;
    const x1p = cs * dx + sn * dy, y1p = -sn * dx + cs * dy;
    rx = Math.abs(rx); ry = Math.abs(ry);
    const lam = (x1p*x1p)/(rx*rx) + (y1p*y1p)/(ry*ry);
    if (lam > 1) { const s = Math.sqrt(lam); rx *= s; ry *= s; }
    let num = rx*rx*ry*ry - rx*rx*y1p*y1p - ry*ry*x1p*x1p;
    const den = rx*rx*y1p*y1p + ry*ry*x1p*x1p;
    num = Math.max(0, num);
    let co = Math.sqrt(num / den) * (laf === sf ? -1 : 1);
    if (!Number.isFinite(co)) co = 0;
    const cxp = (co * rx * y1p) / ry, cyp = (-co * ry * x1p) / rx;
    const ccx = cs * cxp - sn * cyp + (x1 + x2) / 2;
    const ccy = sn * cxp + cs * cyp + (y1 + y2) / 2;
    const ang = (ux, uy, vx, vy) => {
      const dot = ux*vx + uy*vy, len = Math.hypot(ux, uy) * Math.hypot(vx, vy);
      let a = Math.acos(Math.max(-1, Math.min(1, dot / len)));
      if (ux*vy - uy*vx < 0) a = -a;
      return a;
    };
    const t1 = ang(1, 0, (x1p - cxp) / rx, (y1p - cyp) / ry);
    let dt = ang((x1p - cxp) / rx, (y1p - cyp) / ry, (-x1p - cxp) / rx, (-y1p - cyp) / ry);
    if (!sf && dt > 0) dt -= 2 * Math.PI;
    if (sf && dt < 0) dt += 2 * Math.PI;
    for (let k = 1; k <= steps; k++) {
      const th = t1 + (dt * k) / steps;
      push(ccx + rx * Math.cos(th) * cs - ry * Math.sin(th) * sn,
           ccy + rx * Math.cos(th) * sn + ry * Math.sin(th) * cs);
    }
  };

  while (i < toks.length) {
    if (/[A-Za-z]/.test(toks[i])) cmd = toks[i++];
    const rel = cmd === cmd.toLowerCase();
    const C = cmd.toUpperCase();
    const ox = rel ? cx : 0, oy = rel ? cy : 0;
    if (C === "M") {
      cx = num() + ox; cy = num() + oy; sx = cx; sy = cy; push(cx, cy);
      cmd = rel ? "l" : "L";
    } else if (C === "L") { cx = num() + ox; cy = num() + oy; push(cx, cy); }
    else if (C === "H") { cx = num() + ox; push(cx, cy); }
    else if (C === "V") { cy = num() + oy; push(cx, cy); }
    else if (C === "C") {
      const p1 = [num() + ox, num() + oy], p2 = [num() + ox, num() + oy], p3 = [num() + ox, num() + oy];
      bez([cx, cy], p1, p2, p3); cx = p3[0]; cy = p3[1];
    } else if (C === "Q") {
      const p1 = [num() + ox, num() + oy], p2 = [num() + ox, num() + oy];
      quad([cx, cy], p1, p2); cx = p2[0]; cy = p2[1];
    } else if (C === "A") {
      const rx = num(), ry = num(), rot = num(), laf = num(), sf = num();
      const x2 = num() + ox, y2 = num() + oy;
      arc(cx, cy, rx, ry, rot, laf, sf, x2, y2); cx = x2; cy = y2;
    } else if (C === "Z") { push(sx, sy); cx = sx; cy = sy; }
    else { i++; }
  }
  return pts;
}


// ── geometry helpers, shared by the crop box and the ring-terminator test ──
const d2 = (a, b) => (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2;
function segDist(p, a, b) {
  const l2 = d2(a, b);
  if (l2 === 0) return Math.sqrt(d2(p, a));
  let t = ((p[0] - a[0]) * (b[0] - a[0]) + (p[1] - a[1]) * (b[1] - a[1])) / l2;
  t = Math.max(0, Math.min(1, t));
  return Math.sqrt(d2(p, [a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1])]));
}
/** Is this pointer landing on a line rather than on a solid? */
function targetOnLine(to, spec) {
  const near = (pts, closed, tol) => {
    for (let i = 0; i < pts.length - 1; i++) if (segDist(to, pts[i], pts[i + 1]) <= tol) return true;
    return closed && pts.length > 2 && segDist(to, pts[pts.length - 1], pts[0]) <= tol;
  };
  for (const l of spec.links ?? []) if (near(l.points ?? [], false, 7)) return true;
  // Every outline, filled or not: a fill changes what is *inside* a shape, not
  // whether its stroke is there. The first cut tested only lines, polylines and
  // unfilled polygons/paths, so a pointer landing on the rim of an ellipse or
  // rect — the tree's growth rings, the eyeball's coats, the skull, the
  // penguin's body — still got the filled dot that is invisible on black ink.
  for (const s of spec.shapes ?? []) {
    switch (s.kind) {
      case "line": if (segDist(to, [s.x1, s.y1], [s.x2, s.y2]) <= 5) return true; break;
      case "polyline": if (near(s.points ?? [], false, 5)) return true; break;
      case "polygon": if (near(s.points ?? [], true, 5)) return true; break;
      case "rect": {
        const r = [[s.x, s.y], [s.x + s.w, s.y], [s.x + s.w, s.y + s.h], [s.x, s.y + s.h]];
        if (near(r, true, 5)) return true;
        break;
      }
      case "ellipse": {
        const rx = s.rx, ry = s.ry ?? s.rx, pts = [];
        for (let i = 0; i < 48; i++) pts.push([s.cx + rx * Math.cos((i / 48) * 2 * Math.PI), s.cy + ry * Math.sin((i / 48) * 2 * Math.PI)]);
        if (near(pts, true, 5)) return true;
        break;
      }
      case "path": if (near(flattenPath(s.d), false, 5)) return true; break;
    }
  }
  return false;
}


/**
 * A numbered leader line — the whole grammar of diagram labelling. The number
 * sits clear of the drawing and a thin rule runs to the part it names, so the
 * candidate can see exactly which structure question 3 is asking about. Our
 * player puts the answer box beside the image rather than on it, so the number
 * on the drawing is what ties the two together.
 *
 * Drawn deliberately *unlike* the artwork: grey, thinner, and ending in a badge
 * rather than bare digits. When the target sits on a line the terminator is an
 * open ring — a filled black dot on a black line cannot be seen at all.
 */
function renderCallout(c, spec) {
  const [tx, ty] = c.to;
  const onLine = targetOnLine(c.to, spec);
  const parts = [
    `<line x1="${round(c.x)}" y1="${round(c.y)}" x2="${round(tx)}" y2="${round(ty)}" ` +
      `stroke="${HALO}" stroke-width="3.4" stroke-linecap="round" opacity="0.85"/>`,
    `<line x1="${round(c.x)}" y1="${round(c.y)}" x2="${round(tx)}" y2="${round(ty)}" ` +
      `stroke="${LEAD}" stroke-width="1" stroke-linecap="round"/>`,
  ];
  if (onLine) {
    parts.push(
      `<circle cx="${round(tx)}" cy="${round(ty)}" r="4.4" fill="none" stroke="${HALO}" stroke-width="3.2"/>`,
      `<circle cx="${round(tx)}" cy="${round(ty)}" r="4.4" fill="none" stroke="${LEAD}" stroke-width="1.6"/>`,
    );
  } else {
    parts.push(
      `<circle cx="${round(tx)}" cy="${round(ty)}" r="3" fill="${LEAD}" stroke="${HALO}" stroke-width="1.6"/>`,
    );
  }
  const dx = c.x <= tx ? -14 : 14;
  const bx = c.x + dx;
  parts.push(
    `<circle cx="${round(bx)}" cy="${round(c.y)}" r="10.5" fill="${HALO}" stroke="${LEAD}" stroke-width="1.2"/>`,
    `<text x="${round(bx)}" y="${round(c.y)}" text-anchor="middle" dominant-baseline="central" ` +
      `font-size="14" font-weight="700" fill="${INK}">${esc(c.n)}</text>`,
  );
  return parts.join("");
}

/** A key for the coloured arrows, drawn only when a spec actually uses roles. */
function renderLegend(roles, x, y) {
  let cx = x;
  const out = [];
  for (const r of roles) {
    out.push(
      `<line x1="${round(cx)}" y1="${round(y)}" x2="${round(cx + 22)}" y2="${round(y)}" ` +
        `stroke="${roleInk(r)}" stroke-width="1.8" stroke-linecap="round" marker-end="url(#arrow-${r})"/>`,
      `<text x="${round(cx + 27)}" y="${round(y)}" dominant-baseline="central" font-size="10.5" ` +
        `fill="${INK}">${esc(ROLE_LABEL[r] ?? r)}</text>`,
    );
    cx += 27 + textWidth(ROLE_LABEL[r] ?? r, 10.5) + 20;
  }
  return { svg: out.join(""), width: cx - x };
}

/**
 * The box the drawing actually occupies. Half the specs declared a canvas far
 * taller than they drew into, so the player scaled a half-empty image down to
 * fit and the artwork arrived small. Cropping to the content costs nothing and
 * is the single biggest legibility win available.
 */
function contentBox(spec) {
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  const put = (x, y) => {
    if (!Number.isFinite(x) || !Number.isFinite(y)) return;
    if (x < minX) minX = x;
    if (y < minY) minY = y;
    if (x > maxX) maxX = x;
    if (y > maxY) maxY = y;
  };
  const putRect = (x, y, w, h) => { put(x, y); put(x + w, y + h); };

  for (const p of spec.paths ?? []) {
    if (p.points) { const hw = (p.width ?? 22) / 2; for (const q of p.points) { put(q[0] - hw, q[1] - hw); put(q[0] + hw, q[1] + hw); } }
    else putRect(p.x, p.y, p.w, p.h);
  }
  if (spec.shell) putRect(spec.shell.x, spec.shell.y, spec.shell.w, spec.shell.h);

  for (const s of spec.shapes ?? []) {
    switch (s.kind) {
      case "ellipse": putRect(s.cx - s.rx, s.cy - (s.ry ?? s.rx), 2 * s.rx, 2 * (s.ry ?? s.rx)); break;
      case "rect": putRect(s.x, s.y, s.w, s.h); break;
      case "line": put(s.x1, s.y1); put(s.x2, s.y2); break;
      case "polygon": case "polyline": for (const p of s.points ?? []) put(p[0], p[1]); break;
      case "path": for (const p of flattenPath(s.d)) put(p[0], p[1]); break;
    }
  }
  for (const l of spec.links ?? []) for (const p of l.points ?? []) put(p[0], p[1]);
  for (const b of spec.boxes ?? []) {
    putRect(b.x, b.y, b.w, b.h);
    if (b.letter) { const s = b.letterSize ?? 26; put(b.x + b.w / 2 - s, b.y + b.h / 2 - s * 0.7); put(b.x + b.w / 2 + s, b.y + b.h / 2 + s * 0.7); }
  }
  for (const n of spec.notes ?? []) {
    const size = n.size ?? 12;
    const lines = wrapLines(n.text, n.maxChars ?? 24);
    const w = Math.max(...lines.map((l) => textWidth(l, size)));
    const anchor = n.anchor ?? "middle";
    const x0 = anchor === "start" ? n.x : anchor === "end" ? n.x - w : n.x - w / 2;
    putRect(x0, n.y - size, w, size * 1.2 * lines.length + size * 0.6);
  }
  for (const c of spec.callouts ?? []) {
    put(c.to[0], c.to[1]);
    const dx = c.x <= c.to[0] ? -14 : 14;
    putRect(c.x + dx - 11, c.y - 11, 22, 22);
  }
  if (spec.entrance) {
    // Measure the caption rather than reserving a fixed box: "Main entrance
    // gates (south)" wraps to two lines and the second fell outside the crop.
    const e = spec.entrance;
    const cap = entranceCaption(e);
    const tw = Math.max(...cap.lines.map((l) => textWidth(l, 11)));
    const x0 = cap.anchor === "start" ? cap.x : cap.anchor === "end" ? cap.x - tw : cap.x - tw / 2;
    put(e.x - 20, e.y - 20);
    put(e.x + 20, e.y + 20);
    putRect(x0, cap.y - 8, tw, 11 * 1.2 * cap.lines.length + 4);
  }
  if (spec.compass) {
    const c = spec.compass === true ? {} : spec.compass;
    const x = c.x ?? (spec.w ?? 620) - 34, y = c.y ?? 34;
    putRect(x - 14, y - 16, 28, 48);
  }
  if (!Number.isFinite(minX)) return { minX: 0, minY: 0, maxX: spec.w ?? 620, maxY: spec.h ?? 460 };
  return { minX, minY, maxX, maxY };
}

export function render(spec) {
  const declaredW = spec.w ?? 620;

  const box = contentBox(spec);
  const x0 = box.minX - CROP_PAD;
  const y0 = box.minY - CROP_PAD;
  const cw = Math.max(40, box.maxX - box.minX + CROP_PAD * 2);
  const ch = Math.max(40, box.maxY - box.minY + CROP_PAD * 2);

  const roles = [...new Set((spec.links ?? []).map((l) => l.role).filter((r) => r && ROLE_INK[r]))];
  const titleH = spec.title ? 30 : 0;
  const legend = roles.length ? renderLegend(roles, 0, 0) : null;
  const legendH = legend ? 24 : 0;
  const width = Math.max(cw, legend ? legend.width + CROP_PAD * 2 : 0, spec.title ? textWidth(spec.title, 14) + 24 : 0);
  const total = titleH + ch + legendH;

  const body = [];
  if (spec.title) {
    body.push(
      `<text x="${round(width / 2)}" y="17" text-anchor="middle" dominant-baseline="central" ` +
        `font-size="14" font-weight="700" fill="${INK}">${esc(spec.title)}</text>`,
    );
  }
  // Centre the artwork when the title or legend is the wider element.
  body.push(`<g transform="translate(${round((width - cw) / 2 - x0)},${round(titleH - y0)})">`);

  for (const p of spec.paths ?? []) body.push(renderPath(p));
  if (spec.shell) {
    const s = spec.shell;
    body.push(
      `<rect x="${round(s.x)}" y="${round(s.y)}" width="${round(s.w)}" height="${round(s.h)}" ` +
        `fill="none" stroke="${INK}" stroke-width="${s.width ?? 2}"/>`,
    );
  }
  for (const sh of spec.shapes ?? []) body.push(renderShape(sh));
  for (const l of spec.links ?? []) body.push(renderLink(l));
  for (const b of spec.boxes ?? []) body.push(renderBox(b));
  for (const n of spec.notes ?? []) body.push(renderNote(n));
  for (const c of spec.callouts ?? []) body.push(renderCallout(c, spec));
  if (spec.entrance) body.push(renderEntrance(spec.entrance));
  if (spec.compass) body.push(renderCompass(spec.compass === true ? {} : spec.compass, declaredW));
  body.push(`</g>`);

  if (legend) {
    const lx = (width - legend.width) / 2;
    body.push(`<g transform="translate(${round(lx)},${round(titleH + ch + 11)})">${legend.svg}</g>`);
  }

  const markers = ["ink", ...roles]
    .map(
      (r) =>
        `<marker id="arrow-${r}" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">` +
        `<path d="M0,0 L10,5 L0,10 z" fill="${r === "ink" ? INK : roleInk(r)}"/></marker>`,
    )
    .join("");

  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${round(width)} ${round(total)}" ` +
    `width="${round(width)}" height="${round(total)}" ` +
    `font-family="Arial, Helvetica, sans-serif" role="img" aria-label="${esc(spec.title ?? "Plan")}">` +
    `<style>text{paint-order:stroke;stroke:${HALO};stroke-width:2.4;stroke-linejoin:round}</style>` +
    `<defs>${markers}</defs>` +
    `<rect x="0" y="0" width="${round(width)}" height="${round(total)}" fill="#ffffff"/>` +
    body.join("") +
    `</svg>`
  );
}

/**
 * Letters actually drawn, in alphabetical order — the option pool.
 * Plans letter a *room* (`boxes[].letter`); cross-section diagrams letter a
 * *point* on the drawing via a leader line (`callouts[].n`). Both are options.
 */
export function lettersOf(spec) {
  const fromBoxes = (spec.boxes ?? []).map((b) => b.letter).filter(Boolean);
  const fromCallouts = (spec.callouts ?? [])
    .map((c) => String(c.n))
    .filter((n) => /^[A-J]$/.test(n));
  return [...new Set([...fromBoxes, ...fromCallouts])].sort();
}

export { PAD };
