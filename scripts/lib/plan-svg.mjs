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
 *   { w, h, title, compass, shell, paths, boxes, notes }
 *
 * boxes[] is the only load-bearing list:
 *   { letter: "A", x, y, w, h }        → a lettered candidate position
 *   { label: "Café", x, y, w, h }      → a landmark that is *given* on the plan
 *   shape: "rect" (default) | "circle" | "none"
 *
 * Nothing here knows about drills; `render(spec)` returns an SVG string.
 */

const PAD = 10;

const esc = (s) =>
  String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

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

function textBlock(text, cx, cy, { size = 12, weight = 400, maxChars = 16, fill = "#111" } = {}) {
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

const round = (n) => Math.round(n * 10) / 10;

function renderBox(b) {
  const shape = b.shape ?? "rect";
  const cx = b.x + b.w / 2;
  const cy = b.y + b.h / 2;
  const parts = [];

  if (shape === "circle") {
    parts.push(
      `<ellipse cx="${round(cx)}" cy="${round(cy)}" rx="${round(b.w / 2)}" ry="${round(b.h / 2)}" ` +
        `fill="${b.fill ?? "#fff"}" stroke="#111" stroke-width="1.4"/>`,
    );
  } else if (shape !== "none") {
    parts.push(
      `<rect x="${round(b.x)}" y="${round(b.y)}" width="${round(b.w)}" height="${round(b.h)}" ` +
        `fill="${b.fill ?? "#fff"}" stroke="#111" stroke-width="1.4"${b.dashed ? ' stroke-dasharray="5 4"' : ""}/>`,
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
        fill: "#111",
      }),
    );
  }
  return parts.join("");
}

/** Straight or elbowed connector with an optional arrowhead — used by diagrams. */
function renderLink(l) {
  const pts = (l.points ?? []).map((p) => `${round(p[0])},${round(p[1])}`).join(" ");
  const marker = l.arrow === false ? "" : ` marker-end="url(#arrow)"`;
  return (
    `<polyline points="${pts}" fill="none" stroke="#111" stroke-width="1.4"` +
    `${l.dashed ? ' stroke-dasharray="5 4"' : ""}${marker}/>`
  );
}

function renderNote(n) {
  const anchor = n.anchor ?? "middle";
  const size = n.size ?? 12;
  const lines = wrapLines(n.text, n.maxChars ?? 24);
  const lh = size * 1.2;
  const body = lines
    .map(
      (l, i) =>
        `<text x="${round(n.x)}" y="${round(n.y + i * lh)}" text-anchor="${anchor}" ` +
        `dominant-baseline="central" font-size="${size}" font-weight="${n.bold ? 700 : 400}" ` +
        `font-style="${n.italic ? "italic" : "normal"}" fill="#111">${esc(l)}</text>`,
    )
    .join("");
  return body;
}

/** Grey strip: corridor, road, path, river. */
function renderPath(p) {
  const fill = p.kind === "water" ? "#dceaf2" : p.kind === "grass" ? "#e8f0e2" : "#ececec";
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
    `<line x1="${x}" y1="${y + 15}" x2="${x}" y2="${y - 13}" stroke="#111" stroke-width="1.4" marker-end="url(#arrow)"/>` +
    `<text x="${x}" y="${y + 26}" text-anchor="middle" font-size="11" font-weight="700" fill="#111">N</text>` +
    `</g>`
  );
}

/** Entrance / "you are here" marker: a short arrow plus a caption. */
function renderEntrance(e) {
  const dx = { up: [0, -18], down: [0, 18], left: [-18, 0], right: [18, 0] }[e.dir ?? "up"];
  const x2 = e.x + dx[0];
  const y2 = e.y + dx[1];
  const capY = e.dir === "down" ? e.y - 12 : e.dir === "up" ? e.y + 14 : e.y + 16;
  return (
    `<line x1="${round(e.x)}" y1="${round(e.y)}" x2="${round(x2)}" y2="${round(y2)}" ` +
    `stroke="#111" stroke-width="1.8" marker-end="url(#arrow)"/>` +
    renderNote({ text: e.text ?? "Entrance", x: e.x, y: capY, size: 11, bold: true, maxChars: 22 })
  );
}

/**
 * Free-form line-drawing primitives, for the cross-sections that diagram
 * labelling needs (an eye, a heart, a turbine) where rooms-and-corridors does
 * not apply. Deliberately thin: everything is stroked black on white, matching
 * the line-art style of the published sample tasks.
 */
function renderShape(s) {
  const stroke = s.stroke ?? "#111";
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
 * A numbered leader line — the whole grammar of diagram labelling. The number
 * sits clear of the drawing and a thin rule runs to the part it names, so the
 * candidate can see exactly which structure question 3 is asking about. Our
 * player puts the answer box beside the image rather than on it, so the number
 * on the drawing is what ties the two together.
 */
function renderCallout(c) {
  const [tx, ty] = c.to;
  const parts = [
    `<line x1="${round(c.x)}" y1="${round(c.y)}" x2="${round(tx)}" y2="${round(ty)}" stroke="#111" stroke-width="1"/>`,
    `<circle cx="${round(tx)}" cy="${round(ty)}" r="2.6" fill="#111"/>`,
  ];
  const dx = c.x <= tx ? -13 : 13;
  parts.push(
    `<text x="${round(c.x + dx)}" y="${round(c.y)}" text-anchor="middle" dominant-baseline="central" ` +
      `font-size="16" font-weight="700" fill="#111">${esc(c.n)}</text>`,
  );
  return parts.join("");
}

export function render(spec) {
  const w = spec.w ?? 620;
  const h = spec.h ?? 460;
  const titleH = spec.title ? 26 : 0;
  const total = h + titleH;

  const body = [];
  if (spec.title) {
    body.push(
      `<text x="${round(w / 2)}" y="16" text-anchor="middle" dominant-baseline="central" ` +
        `font-size="14" font-weight="700" fill="#111">${esc(spec.title)}</text>`,
    );
  }
  body.push(`<g transform="translate(0,${titleH})">`);

  for (const p of spec.paths ?? []) body.push(renderPath(p));
  if (spec.shell) {
    const s = spec.shell;
    body.push(
      `<rect x="${round(s.x)}" y="${round(s.y)}" width="${round(s.w)}" height="${round(s.h)}" ` +
        `fill="none" stroke="#111" stroke-width="${s.width ?? 2}"/>`,
    );
  }
  for (const sh of spec.shapes ?? []) body.push(renderShape(sh));
  for (const l of spec.links ?? []) body.push(renderLink(l));
  for (const b of spec.boxes ?? []) body.push(renderBox(b));
  for (const n of spec.notes ?? []) body.push(renderNote(n));
  for (const c of spec.callouts ?? []) body.push(renderCallout(c));
  if (spec.entrance) body.push(renderEntrance(spec.entrance));
  if (spec.compass) body.push(renderCompass(spec.compass === true ? {} : spec.compass, w));
  body.push(`</g>`);

  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${total}" width="${w}" height="${total}" ` +
    `font-family="Arial, Helvetica, sans-serif" role="img" aria-label="${esc(spec.title ?? "Plan")}">` +
    `<defs><marker id="arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">` +
    `<path d="M0,0 L10,5 L0,10 z" fill="#111"/></marker></defs>` +
    `<rect x="0" y="0" width="${w}" height="${total}" fill="#ffffff"/>` +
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
