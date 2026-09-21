/**
 * Geometry checks for plan/diagram specs — the ones a JSON schema cannot make.
 *
 * A spec can be perfectly well-formed and still unanswerable. Auditing all 73
 * drawings turned up 23 pointers that were wrong in ways only arithmetic can
 * see: a number pointing at a *sunlight arrow* instead of the leaf it crosses,
 * a number pointing into empty canvas 40px from anything drawn, two numbers
 * 9px apart so no candidate can tell which structure is which, and badges
 * stacked on top of each other or on a given label so both became unreadable.
 * Every one of those was fixed by hand; these rules are the guard that stops
 * them coming back, because the next spec is written by the same process that
 * produced the first twenty-three.
 *
 * The rules deliberately mirror how `plan-svg.mjs` actually draws:
 *  - A link WITH a `role` is coloured and gets an open-ring terminator, so a
 *    pointer landing on it still reads as distinct — only *uncoloured* links
 *    are a collision.
 *  - "Drawn" means shapes, boxes and links, and a point inside a filled closed
 *    shape is on the artwork (distance 0), not orphaned above it.
 *  - Badge geometry and note text metrics are copied from the renderer, so the
 *    check and the picture cannot disagree.
 *
 * Exported for `scripts/drills/validate-specs.mjs` and anything else that wants
 * to judge a spec before it is committed.
 */

/** Flatten an SVG path `d` into a polyline. Handles M L H V C Q A Z, absolute and relative. */
export function flattenPath(d, steps = 16) {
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

/** Thresholds, in spec units (= px at 1×). Each is the smallest gap that still reads. */
export const LIMITS = {
  onArrow: 6,    // a dot this close to a black arrow cannot be told from it
  orphan: 14,    // further than this from any ink and the pointer names nothing
  crowd: 22,     // two targets closer than this are one blob at print size
  leader: 5,     // a target on someone else's leader line reads as their target
  badgeR: 10.5,  // renderCallout's badge circle
  badgeGap: 3,   // whitespace two badges need between their rims
  labelGap: 4,   // badge rim → label text; bare tangency already reads as overlap
  backdropArea: 0.25, // a closed shape bigger than this share of the canvas is scenery
  minLeader: 24, // shorter and the badge circle covers the target it points at
  leaderLabel: 3, // a leader passing this close to a given label strikes through it
};

const d2 = (a, b) => (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2;

/** Distance from point `p` to segment `a`–`b`. */
function segDist(p, a, b) {
  const l2 = d2(a, b);
  if (l2 === 0) return Math.sqrt(d2(p, a));
  let t = ((p[0] - a[0]) * (b[0] - a[0]) + (p[1] - a[1]) * (b[1] - a[1])) / l2;
  t = Math.max(0, Math.min(1, t));
  return Math.sqrt(d2(p, [a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1])]));
}

/** Distance from `p` to a polyline, optionally closing the last→first edge. */
function polyDist(p, pts, closed) {
  let best = Infinity;
  for (let i = 0; i < pts.length - 1; i++) best = Math.min(best, segDist(p, pts[i], pts[i + 1]));
  if (closed && pts.length > 2) best = Math.min(best, segDist(p, pts.at(-1), pts[0]));
  return best;
}

/** Even-odd ray cast: is `p` inside the polygon? */
function inPoly(p, pts) {
  let hit = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const [xi, yi] = pts[i], [xj, yj] = pts[j];
    if (yi > p[1] !== yj > p[1] && p[0] < ((xj - xi) * (p[1] - yi)) / (yj - yi) + xi) hit = !hit;
  }
  return hit;
}

const rectPts = (x, y, w, h) => [[x, y], [x + w, y], [x + w, y + h], [x, y + h]];

/**
 * boxes[] + shapes[] as one list of outlines.
 *
 * `region` marks an outline whose *interior* is part of the drawing, so a
 * pointer inside it is on the artwork rather than orphaned above it. Two things
 * earn it: a fill, or a primitive that encloses an area by construction (rect,
 * ellipse, polygon, a drawn box). A `path` never does — we only assume paths
 * are closed to measure distance, and treating the bay of an open curve as
 * solid would excuse a pointer sitting in real empty canvas. The vacuum flask
 * is the case that matters: its chambers are unfilled rects and "the contents"
 * is a legitimate thing to point at, 68px from the nearest stroke.
 *
 * A region big enough to be scenery does NOT earn it. The sky band on
 * `soil-carbon` and the seawater on `hydrothermal-vent` span most of the
 * canvas, and crediting them made the orphan rule blind on exactly the two
 * diagrams whose arrows most needed watching: a pointer abandoned in open sky
 * still counted as "on the artwork". Backdrops are what `notes[]` labels are
 * for, so anything over BACKDROP_AREA of the canvas is scenery to point *past*,
 * not at.
 */
function outlines(spec) {
  const canvas = (spec.w ?? 620) * (spec.h ?? 460);
  /** shoelace area, for telling a labelled part from the backdrop behind it */
  const area = (pts) => {
    let a = 0;
    for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
      a += (pts[j][0] + pts[i][0]) * (pts[j][1] - pts[i][1]);
    }
    return Math.abs(a / 2);
  };
  const scenery = (pts) => area(pts) > canvas * LIMITS.backdropArea;
  const out = [];
  for (const b of spec.boxes ?? []) {
    out.push({ pts: rectPts(b.x, b.y, b.w, b.h), closed: true, region: (b.shape ?? "rect") !== "none" && !scenery(rectPts(b.x, b.y, b.w, b.h)) });
  }
  for (const s of spec.shapes ?? []) {
    const filled = !!s.fill && s.fill !== "none";
    switch (s.kind) {
      case "line":
        out.push({ pts: [[s.x1, s.y1], [s.x2, s.y2]], closed: false, region: false });
        break;
      case "polygon":
        out.push({ pts: s.points, closed: true, region: !scenery(s.points) });
        break;
      case "polyline":
        out.push({ pts: s.points, closed: false, region: false });
        break;
      case "rect":
        out.push({ pts: rectPts(s.x, s.y, s.w, s.h), closed: true, region: !scenery(rectPts(s.x, s.y, s.w, s.h)) });
        break;
      case "ellipse": {
        const rx = s.rx, ry = s.ry ?? s.rx, pts = [];
        for (let i = 0; i < 32; i++) {
          pts.push([s.cx + rx * Math.cos((i / 32) * 2 * Math.PI), s.cy + ry * Math.sin((i / 32) * 2 * Math.PI)]);
        }
        out.push({ pts, closed: true, region: !scenery(pts) });
        break;
      }
      case "path": {
        const pts = flattenPath(s.d);
        if (pts.length > 1) out.push({ pts, closed: true, region: filled && !scenery(pts) });
        break;
      }
    }
  }
  return out;
}

/** Wrap exactly as plan-svg.mjs does: explicit \n first, then greedily on width. */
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

/** Arial-ish advance width — the same constant the renderer lays text out with. */
const textWidth = (s, size) => String(s).length * size * 0.55;

/** The axis-aligned box a note's text actually occupies. */
function noteBox(n) {
  const size = n.size ?? 12;
  const lines = wrapLines(n.text, n.maxChars ?? 24);
  if (!lines.length) return null; // a blank note draws nothing to collide with
  const w = Math.max(...lines.map((l) => textWidth(l, size)));
  const h = size * 1.2 * lines.length;
  const anchor = n.anchor ?? "middle";
  const x0 = anchor === "start" ? n.x : anchor === "end" ? n.x - w : n.x - w / 2;
  return { x0, y0: n.y - h / 2, x1: x0 + w, y1: n.y + h / 2 };
}

/** Does segment a→b come within `pad` of an axis-aligned box? */
function segmentHitsBox(a, b, box, pad = 0) {
  const x0 = box.x0 - pad, y0 = box.y0 - pad, x1 = box.x1 + pad, y1 = box.y1 + pad;
  const inside = (p) => p[0] >= x0 && p[0] <= x1 && p[1] >= y0 && p[1] <= y1;
  if (inside(a) || inside(b)) return true;
  const corners = [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
  for (let i = 0; i < 4; i++) {
    const c = corners[i], d = corners[(i + 1) % 4];
    // proper segment intersection via orientation signs
    const o = (p, q, r) => Math.sign((q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]));
    if (o(a, b, c) !== o(a, b, d) && o(c, d, a) !== o(c, d, b)) return true;
  }
  return false;
}

/** Where renderCallout puts the numbered badge: opposite the side the leader leaves on. */
const badgeAt = (c) => ({ n: c.n, x: c.x + (c.x <= c.to[0] ? -14 : 14), y: c.y });

/**
 * Check one spec's geometry.
 * @returns {{ level: "error"|"warn", code: string, message: string }[]}
 */
export function checkSpecGeometry(spec) {
  const found = [];
  const err = (code, message) => found.push({ level: "error", code, message });
  const warn = (code, message) => found.push({ level: "warn", code, message });

  const callouts = spec?.callouts ?? [];
  const links = spec?.links ?? [];
  const shapes = outlines(spec ?? {});

  for (const c of callouts) {
    if (!Array.isArray(c.to) || c.to.length < 2) {
      err("pointer-no-target", `callout ${c.n} has no \`to\` point`);
      continue;
    }
    const t = c.to;

    // The badge sits ~14px off the label anchor and is 10.5px across, so a
    // short leader buries the target under its own number. Three callouts had
    // leaders of 0, 0 and 12px: the badge was drawn directly on the dot it was
    // meant to point at, leaving nothing to follow.
    const leader = Math.hypot(c.x - t[0], c.y - t[1]);
    if (leader < LIMITS.minLeader) {
      err("badge-on-target", `callout ${c.n}'s leader is only ${leader.toFixed(0)}px — the badge covers its own target`);
    }

    // A coloured (role'd) link is fine: it is a different ink and the pointer
    // ends in an open ring there, so the two stay legible on top of each other.
    links.forEach((l, i) => {
      if (l.role) return;
      const d = polyDist(t, l.points ?? [], false);
      if (d <= LIMITS.onArrow) {
        err("pointer-on-arrow", `callout ${c.n} lands ${d.toFixed(1)}px from uncoloured link #${i} — give the link a \`role\` or move the target`);
      }
    });

    // Nearest ink of any kind, counting "inside a filled region" as a hit.
    let best = Infinity;
    for (const l of links) best = Math.min(best, polyDist(t, l.points ?? [], false));
    for (const s of shapes) {
      const inside = s.region && s.closed && inPoly(t, s.pts);
      const d = inside ? 0 : polyDist(t, s.pts, s.closed);
      if (d < best) best = d;
    }
    if (best > LIMITS.orphan) {
      err("pointer-orphan", `callout ${c.n} is ${Number.isFinite(best) ? `${best.toFixed(1)}px` : "∞"} from anything drawn`);
    }

    // A leader ruled straight through a given italic label defaces it — the
    // halo behind the label then bites a gap out of the leader too.
    for (const nt of spec?.notes ?? []) {
      const b = noteBox(nt);
      if (!b) continue;
      if (segmentHitsBox([c.x, c.y], t, b, LIMITS.leaderLabel)) {
        warn("leader-through-label", `callout ${c.n}'s leader crosses the label "${String(nt.text).replace(/\n/g, " ")}"`);
      }
    }

    for (const o of callouts) {
      if (o === c || !Array.isArray(o.to)) continue;
      const d = segDist(t, [o.x, o.y], o.to);
      if (d <= LIMITS.leader) {
        warn("pointer-on-leader", `callout ${c.n}'s target sits ${d.toFixed(1)}px from callout ${o.n}'s leader line`);
      }
    }
  }

  for (let i = 0; i < callouts.length; i++) {
    for (let j = i + 1; j < callouts.length; j++) {
      const a = callouts[i], b = callouts[j];
      if (!Array.isArray(a.to) || !Array.isArray(b.to)) continue;
      const d = Math.sqrt(d2(a.to, b.to));
      if (d < LIMITS.crowd) {
        warn("pointer-crowding", `callouts ${a.n} and ${b.n} target points ${d.toFixed(1)}px apart`);
      }
    }
  }

  // Badges: unreadable if they overlap each other or a given label.
  const badges = callouts.filter((c) => Array.isArray(c.to)).map(badgeAt);
  const need = LIMITS.badgeR * 2 + LIMITS.badgeGap;
  for (let i = 0; i < badges.length; i++) {
    for (let j = i + 1; j < badges.length; j++) {
      const d = Math.hypot(badges[i].x - badges[j].x, badges[i].y - badges[j].y);
      if (d < need) {
        err("badge-collision", `badges ${badges[i].n} and ${badges[j].n} overlap (${d.toFixed(0)}px apart, need ${need.toFixed(0)})`);
      }
    }
  }
  // Tangency is not clearance: the badge carries a 1.2px stroke and every glyph
  // a 3.2px halo, so a rim exactly touching the text box already reads as a
  // collision (the glacier's badge 2 measured 10.6px from "bedrock" and looked
  // squarely on top of it). Insist on labelGap of daylight.
  const reach = LIMITS.badgeR + LIMITS.labelGap;
  for (const b of badges) {
    for (const n of spec?.notes ?? []) {
      const box = noteBox(n);
      if (!box) continue;
      const cx = Math.max(box.x0, Math.min(b.x, box.x1));
      const cy = Math.max(box.y0, Math.min(b.y, box.y1));
      if (Math.hypot(b.x - cx, b.y - cy) < reach) {
        err("badge-collision", `badge ${b.n} sits on the given label "${String(n.text).replace(/\n/g, " ")}"`);
      }
    }
  }

  return found;
}
