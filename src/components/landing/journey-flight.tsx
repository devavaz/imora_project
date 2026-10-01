"use client";

import React from "react";

/*
  The hero's paper plane, carried down the page by the scroll.

  The plane that strikes "world" in the hero (`world-word.tsx`) takes off from
  that word as soon as the reader scrolls, and flies down to the five journey
  panels in `pillars.tsx`. At each panel it lands on that step's note — a
  Telegram-style message from Imora — folds into it, and the note pops open.
  Scroll on and it lifts out of the note and flies to the next one; scroll back
  and it flies back, collecting the notes as it goes. One plane, five
  deliveries: the band, the major, the country, the offer, the job.

  ── How it is wired ──────────────────────────────────────────────────────
  Nothing here knows the page's layout. On mount (and whenever the layout
  changes) it measures three kinds of marked element and draws one route
  through them:

    · `[data-flight-origin]` — the word "world", where the hero's plane hits;
    · `[data-flight-anchor="<i>"]` — the tail of step i's note, the landing
      point (it sits wherever the note sits, so a repositioned note moves
      the landing with it);
    · `[data-flight-panel]` — the panel holding that note, whose centre
      crossing the middle of the screen is the moment of delivery. That is
      the same rule `useActiveStep` in pillars.tsx uses to light the list, so
      the step lights up as its message lands.

  The route is one SVG path, sampled into a lookup table once per layout, so a
  scroll frame is arithmetic rather than `getPointAtLength`. Scroll position
  maps to a distance along that path: eased between stops, held still for a
  stretch around each one so the delivery is a beat rather than a blip. The
  plane chases that distance with a little lag, which is what makes a jerky
  mouse wheel read as a glide, and leaves a dotted contrail that fades out
  when the reader stops.

  ── Why it stays smooth ──────────────────────────────────────────────────
    · The plane and the contrail are plain elements moved with `transform`
      and `opacity` only, so every frame is a compositor move — nothing is
      repainted, nothing is laid out. The scroll handler reads no layout
      either: the host's offset is cached at measure time.
    · The chase, the turn and the contrail's fade are all scaled by the
      frame's real duration, so a 120Hz screen glides at the same pace as a
      60Hz one.
    · Hysteresis on the two things a trackpad's bounce would otherwise
      toggle: the plane only turns round after a real stretch of reverse
      travel, and a note only folds away once the plane is clearly past it.
    · Only a width change re-measures on resize. A phone's address bar
      changes the height on every scroll direction change, and re-measuring
      for it would make the plane jump.
    · The hero's own looping plane is hidden while this one is out (the
      `data-journey-live` attribute on the host), so there are never two.

  Everything per-frame is written straight to the DOM — no React state — and
  the loop only runs while something is still settling.

  Reduced motion renders nothing: the notes show as plain, already-delivered
  messages (see `.flight-note` in globals.css).
*/

const LUT_STEP = 4; // px of path between samples
const TAIL = 16; // contrail dots
const TAIL_GAP = 14; // px of path between them
const PLANE_PX = 52; // the plane is drawn at this size and only ever scaled down, so it stays crisp
// px of reverse travel along the route (about 60px of scroll) before the plane
// turns round: a trackpad bounce stays under it.
const TURN_AFTER = 80;
const FOLD_AFTER = 36; // px the plane must back off a note before it folds away

type Pt = { x: number; y: number };

type Geo = {
  lut: Float32Array; // x0,y0,x1,y1… every LUT_STEP px
  total: number;
  stops: number[]; // path length at each anchor
  holds: Array<[number, number]>; // scroll range (from the host's top) in which the plane sits on stop i
  hostTop: number; // the host's offset from the top of the document
  wraps: HTMLElement[]; // the element that takes `data-delivered` for stop i
  scale: number;
};

// Half linear, half ease-in-out: it still lifts off and settles softly, but
// its peak speed is 1.3× the average rather than a full ease's 1.6×.
const ease = (t: number) => 0.5 * t + 0.5 * (0.5 - Math.cos(Math.PI * t) / 2);
const smooth = (a: number, b: number, v: number) => {
  const t = Math.min(1, Math.max(0, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
/** A per-frame blend factor `k` at 60fps, rescaled to a frame of `dt` ms. */
const perFrame = (k: number, dt: number) => 1 - Math.pow(1 - k, dt / (1000 / 60));

export function JourneyFlight() {
  const layerRef = React.useRef<HTMLDivElement>(null);
  const routeRef = React.useRef<SVGPathElement>(null);
  const planeRef = React.useRef<HTMLDivElement>(null);
  const tailRef = React.useRef<HTMLDivElement>(null);
  const [on, setOn] = React.useState(false);

  React.useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const sync = () => setOn(!mq.matches);
    sync();
    mq.addEventListener("change", sync);
    return () => mq.removeEventListener("change", sync);
  }, []);

  React.useEffect(() => {
    if (!on) return;
    const layer = layerRef.current;
    const route = routeRef.current;
    const plane = planeRef.current;
    const tail = tailRef.current;
    const host = layer?.parentElement;
    if (!layer || !route || !plane || !tail || !host) return;
    const dots = Array.from(tail.children) as HTMLElement[];

    let geo: Geo | null = null;
    let shown: boolean[] = [];
    let target = 0; // where the scroll says the plane should be, in px of path
    let at = 0; // where it is
    let dir = 1; // which way the plane faces along the route
    let reverse = 0; // reverse travel so far, towards turning round
    let energy = 0; // contrail strength, decays once scrolling stops
    let angle = 0;
    let measured = false;
    let frame = 0;
    let last = 0;
    let width = window.innerWidth;

    const build = () => {
      const originEl = document.querySelector<HTMLElement>("[data-flight-origin]");
      const anchorEls = Array.from(document.querySelectorAll<HTMLElement>("[data-flight-anchor]")).sort(
        (a, b) => Number(a.dataset.flightAnchor) - Number(b.dataset.flightAnchor),
      );
      if (!originEl || anchorEls.length === 0) return (geo = null);

      const hostBox = host.getBoundingClientRect();
      const W = hostBox.width;
      const local = (x: number, y: number): Pt => ({ x: x - hostBox.left, y: y - hostBox.top });

      const o = originEl.getBoundingClientRect();
      // The hero plane strikes between the "r" and the "l" — world-word.tsx.
      const origin = local(o.left + o.width * 0.55, o.top + o.height * 0.5);
      const anchors = anchorEls.map((el) => {
        const r = el.getBoundingClientRect();
        return local(r.left, r.top);
      });
      const panels = anchorEls.map((el) => (el.closest("[data-flight-panel]") as HTMLElement).getBoundingClientRect());

      // How far each leg swings sideways. This is what sets the plane's
      // speed: every extra pixel of swing is path the plane has to cover in
      // the same scroll, and swinging out to the page edges made it cover
      // ~3.5× the scroll distance between stops — a dart, not a glide. So on
      // two columns it only weaves gently either side of the line between
      // the two notes. On a phone the panels are full width with text
      // between them, so it keeps to the margins, which are close anyway.
      const wide = panels[0].left - hostBox.left > W * 0.3;
      const sideX = (i: number, a: Pt, b: Pt) => {
        if (!wide) return i % 2 === 0 ? W - 10 : 10;
        const swing = Math.min(140, W * 0.09) * (i % 2 === 0 ? 1 : -1);
        return Math.min(W - 24, Math.max(24, (a.x + b.x) / 2 + swing));
      };

      // Each leg is two cubics meeting at the swing point, tangent-continuous
      // there, so the plane banks out, runs alongside the reader and turns
      // back in to land. The first leg leaves the word heading
      // down and out — never up, where the fixed header would swallow it.
      let d = `M${origin.x} ${origin.y}`;
      const stops: number[] = [];
      let from = origin;
      anchors.forEach((to, i) => {
        const sx = sideX(i, from, to);
        const dy = to.y - from.y;
        const midY = from.y + dy * 0.5;
        d +=
          ` C${from.x + (sx - from.x) * 0.2} ${from.y + dy * 0.16} ${sx} ${midY - dy * 0.3} ${sx} ${midY}` +
          ` C${sx} ${midY + dy * 0.3} ${to.x + (sx - to.x) * 0.25} ${to.y - dy * 0.16} ${to.x} ${to.y}`;
        route.setAttribute("d", d);
        stops.push(route.getTotalLength());
        from = to;
      });
      const total = stops[stops.length - 1];

      const n = Math.ceil(total / LUT_STEP) + 1;
      const lut = new Float32Array(n * 2);
      for (let k = 0; k < n; k++) {
        const p = route.getPointAtLength(Math.min(total, k * LUT_STEP));
        lut[k * 2] = p.x;
        lut[k * 2 + 1] = p.y;
      }

      // Delivery is when the panel's centre crosses the middle of the screen.
      const vh = window.innerHeight;
      const centres = panels.map((p) => p.top - hostBox.top + p.height / 2 - vh / 2);
      const holds = centres.map((c, i): [number, number] => {
        const gapBefore = i === 0 ? c : c - centres[i - 1];
        const gapAfter = i === centres.length - 1 ? gapBefore : centres[i + 1] - c;
        // A short beat: the longer the hold, the less scroll is left to fly
        // the next leg in, and the faster that leg has to go.
        const h = Math.min(60, Math.min(gapBefore, gapAfter) * 0.1);
        return [c - h, c + h];
      });

      geo = {
        lut,
        total,
        stops,
        holds,
        hostTop: hostBox.top + window.scrollY,
        wraps: anchorEls.map((el) => el.parentElement as HTMLElement),
        scale: (wide ? 1.8 : 1.3) * (28 / PLANE_PX),
      };
    };

    const point = (len: number): Pt => {
      const g = geo!;
      const f = Math.min(g.total, Math.max(0, len)) / LUT_STEP;
      const k = Math.floor(f);
      const t = f - k;
      const k2 = Math.min(k + 1, g.lut.length / 2 - 1);
      return {
        x: g.lut[k * 2] + (g.lut[k2 * 2] - g.lut[k * 2]) * t,
        y: g.lut[k * 2 + 1] + (g.lut[k2 * 2 + 1] - g.lut[k * 2 + 1]) * t,
      };
    };

    /** Scroll position → distance along the route. */
    const lengthFor = () => {
      const g = geo!;
      const s = window.scrollY - g.hostTop;
      let prevEnd = 0;
      let prevLen = 0;
      for (let i = 0; i < g.holds.length; i++) {
        const [a, b] = g.holds[i];
        if (s < a) {
          const span = Math.max(1, a - prevEnd);
          return prevLen + (g.stops[i] - prevLen) * ease(Math.max(0, (s - prevEnd) / span));
        }
        if (s <= b) return g.stops[i];
        prevEnd = b;
        prevLen = g.stops[i];
      }
      return g.total;
    };

    const heading = () => {
      const a = point(at + dir * 6);
      const b = point(at - dir * 6);
      return (Math.atan2(a.y - b.y, a.x - b.x) * 180) / Math.PI;
    };

    /** Paint the current state. Returns whether the turn is still settling. */
    const draw = (dt: number) => {
      const g = geo!;
      const p = point(at);

      const diff = ((heading() - angle + 540) % 360) - 180;
      angle += diff * perFrame(0.16, dt);

      // Fold into the note on landing; lift out of it on leaving. Hidden at
      // the very top, where the hero's own plane is still the one flying.
      let near = Infinity;
      for (const s of g.stops) near = Math.min(near, Math.abs(at - s));
      const alpha = smooth(0, 90, near) * smooth(8, 90, window.scrollY);
      const sc = g.scale * (0.3 + 0.7 * alpha);

      plane.style.transform = `translate3d(${p.x}px, ${p.y}px, 0) rotate(${angle}deg) scale(${sc})`;
      plane.style.opacity = alpha.toFixed(3);

      dots.forEach((dot, k) => {
        const q = point(at - dir * (k + 1) * TAIL_GAP);
        const o = energy * alpha * (1 - (k + 1) / (TAIL + 1)) * 0.95;
        dot.style.transform = `translate3d(${q.x}px, ${q.y}px, 0) scale(${1 - k * 0.035})`;
        dot.style.opacity = o < 0.01 ? "0" : o.toFixed(3);
      });

      const live = window.scrollY > 8;
      if (live !== host.hasAttribute("data-journey-live")) host.toggleAttribute("data-journey-live", live);

      g.stops.forEach((s, i) => {
        const next = at >= s - 2 ? true : at < s - FOLD_AFTER ? false : shown[i];
        if (next !== shown[i]) {
          shown[i] = next;
          g.wraps[i].toggleAttribute("data-delivered", next);
        }
      });

      return Math.abs(diff) > 0.3;
    };

    const tick = (now: number) => {
      frame = 0;
      if (!geo) return;
      const dt = last ? Math.min(64, now - last) : 1000 / 60;
      last = now;

      const prev = at;
      at += (target - at) * perFrame(0.085, dt);
      if (Math.abs(target - at) < 0.3) at = target;
      const v = at - prev;

      if (v * dir < 0) {
        reverse += Math.abs(v);
        if (reverse > TURN_AFTER) {
          dir = -dir;
          reverse = 0;
        }
      } else if (v * dir > 0) {
        reverse = 0;
      }

      energy = Math.max(energy * Math.pow(0.93, dt / (1000 / 60)), Math.min(1, Math.abs(v) / (5 * (dt / (1000 / 60)))));
      const turning = draw(dt);
      if (at !== target || energy > 0.01 || turning) frame = requestAnimationFrame(tick);
      else last = 0;
    };

    const kick = () => {
      if (!geo) return;
      target = lengthFor();
      if (!frame) frame = requestAnimationFrame(tick);
    };

    // A layout change re-measures and puts the plane straight where it
    // belongs — only scrolling should make it fly.
    const relayout = () => {
      build();
      if (!geo) return;
      target = at = lengthFor();
      energy = 0;
      reverse = 0;
      if (!measured) {
        angle = heading();
        shown = geo.stops.map((s) => at >= s - 2);
        geo.wraps.forEach((el, i) => el.toggleAttribute("data-delivered", shown[i]));
        measured = true;
      }
      draw(1000 / 60);
    };

    let pending = 0;
    const scheduleRelayout = () => {
      cancelAnimationFrame(pending);
      pending = requestAnimationFrame(relayout);
    };
    const onResize = () => {
      if (window.innerWidth === width) return;
      width = window.innerWidth;
      scheduleRelayout();
    };

    relayout();
    // The hero headline rises in on load; measure again once it has settled.
    const settle = window.setTimeout(scheduleRelayout, 1400);
    // The page growing or shrinking (the sale bar, the FAQ opening, a font
    // arriving) moves the panels without a resize event.
    const ro = new ResizeObserver(scheduleRelayout);
    ro.observe(host);
    ro.observe(document.body);
    window.addEventListener("scroll", kick, { passive: true });
    window.addEventListener("resize", onResize);

    return () => {
      window.clearTimeout(settle);
      ro.disconnect();
      window.removeEventListener("scroll", kick);
      window.removeEventListener("resize", onResize);
      cancelAnimationFrame(frame);
      cancelAnimationFrame(pending);
      host.removeAttribute("data-journey-live");
      geo?.wraps.forEach((el) => el.removeAttribute("data-delivered"));
    };
  }, [on]);

  if (!on) return null;

  const half = PLANE_PX / 2;
  return (
    <div ref={layerRef} aria-hidden className="journey-flight pointer-events-none absolute inset-0 z-30 overflow-hidden">
      {/* Measured, never drawn. */}
      <svg width="0" height="0" className="absolute">
        <path ref={routeRef} />
      </svg>
      <div ref={tailRef}>
        {Array.from({ length: TAIL }, (_, k) => (
          <span key={k} className="journey-dot" />
        ))}
      </div>
      {/* The hero's plane, nose turned onto the direction of travel. */}
      <div ref={planeRef} className="journey-plane">
        <svg
          viewBox="-14 -14 28 28"
          width={PLANE_PX}
          height={PLANE_PX}
          style={{ position: "absolute", left: -half, top: -half }}
        >
          <g transform="rotate(30)">
            <path d="M-11 -2 L12 -9 L3 10 L-1 3 Z" fill="#ffffff" />
            <path d="M-1 3 L12 -9 L1.5 5.2 Z" fill="#cfe0f3" />
            <path d="M-1 3 L1.5 5.2 L0 8.5 Z" fill="#a9c2de" />
            <path
              d="M-11 -2 L12 -9 L3 10 L-1 3 Z"
              fill="none"
              stroke="rgba(14,58,110,0.34)"
              strokeWidth="0.6"
              strokeLinejoin="round"
            />
          </g>
        </svg>
      </div>
    </div>
  );
}
