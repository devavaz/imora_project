"use client";

import React, { useEffect, useRef } from "react";

import { LOGO_SPRITE_URL } from "./university-logo-url";

/**
 * University logo sprite — one `<defs>` block, one `<use>` per lockup.
 *
 * ── Where the symbols live ─────────────────────────────────────────────────
 * In `public/landing/university-logos.svg`, not in this file. As JSX the
 * sprite was 108KB of path data shipped twice on every landing view — once in
 * the HTML and once more in the page's script, because this is a client
 * component — a third of the document and two thirds of the route's own
 * bundle, to draw thirteen marks at 20-30px. The file is fetched once, cached,
 * and injected into this element, so each `<use href="#ulogo-…">` resolves
 * in-document exactly as before (an external `<use>` would not carry the
 * masks reliably across browsers). `app/page.tsx` preloads it so the request
 * runs beside the script rather than after it; each lockup's box is sized by
 * its viewBox, so the row holds its layout while the marks arrive.
 *
 * Everything below describes how that file was produced and still applies to
 * editing it. It is plain SVG now: attributes are hyphenated, not camelCased.
 *
 * ── Provenance ─────────────────────────────────────────────────────────────
 * Harvard, Oxford, Cambridge, Toronto, Melbourne, UCL and Sydney are the
 * institutions' own current SVGs, taken from the logo their own site serves in
 * its header or footer. Stanford, MIT, Imperial, Carnegie Mellon and ETH come
 * from Wikimedia Commons under public-domain copyright tags (simple
 * typographic or geometric marks, below the threshold of originality). NUS
 * publishes no vector mark, so it is a PNG in the registry, not a symbol here.
 *
 * Copyright and trademark are separate questions and none of the above settles
 * the second. Every mark here is a registered trademark, and the identity
 * policies at these universities restrict third-party use that implies
 * affiliation or endorsement. Ship with permission.
 *
 * ── Two monochrome strategies ──────────────────────────────────────────────
 * `flat` marks are single-colour art, so every paint just becomes
 * `currentColor`. Two-tone badges cannot be flattened that way: recolouring
 * Oxford's or Harvard's crest fills the whole escutcheon and renders a blank
 * white shield. Those go through a `<mask>` — each shape is repainted pure
 * white (ink) or pure black (cut) in document order, then a `currentColor`
 * rect is masked by the result, so knockouts still cut through the shapes
 * beneath them.
 *
 * **A luminance mask encodes meaning in paint order**, which makes it fragile
 * in a way ordinary SVG is not. SVGO's `mergePaths` reorders shapes that share
 * attributes; run it over Harvard's mask and the knockouts end up painted over
 * the ink, so the whole mark silently renders as nothing. Masked marks are
 * optimised with `mergePaths` and `removeUselessStrokeAndFill` disabled. Do not
 * "tidy" the symbols below by hand.
 *
 * Harvard's footer lockup pairs a *white* wordmark with a crimson shield whose
 * VERITAS books are knocked out in white too; no single polarity resolves both,
 * so it is cropped to the shield and the row prints "Harvard" beside it.
 * Melbourne and Oxford are cropped to their crests for the same reason — their
 * stacked wordmarks are illegible at 26px.
 *
 * ── Generated, not hand-written ────────────────────────────────────────────
 * Transforms applied on the way in, each for a reason that cost real time:
 *   • hyphenated presentation attributes are camelCased and `class` becomes
 *     `className` — `stroke-width` is an invalid DOM property in React and is
 *     dropped with a console error;
 *   • inline `style` strings are removed (JSX wants an object);
 *   • `<style>` blocks are removed — their braces break the JSX parse, AND an
 *     SVG `<style>` is scoped to the *document*, not its own `<svg>`, so one
 *     stray `path{fill:currentColor}` repaints every path on the page and
 *     silently destroys every mask knockout on it. The catch: an asset whose
 *     colour lived ONLY in that block is left with no fill at all, and SVG's
 *     default fill is black — Cambridge shipped black on a dark hero for
 *     exactly this reason. Any symbol whose paths carry no fill of their own
 *     needs `fill="currentColor"` on the `<symbol>`;
 *   • internal ids are namespaced — several assets independently use `id="a"`
 *     for a clipPath, and in a shared sprite the first definition wins;
 *   • geometry outside a cropped viewBox is dropped, then SVGO runs at
 *     1-decimal precision. These render at 20-30px; the set went 299KB -> 90KB.
 */

export const LOGO_VIEWBOX = {
  harvard: "0 0 104 123",
  stanford: "0 0 65.078 98.113",
  oxford: "0 0 46 48",
  cambridge: "0 0 211 44",
  mit: "0 0 321 166",
  imperial: "0 0 800 220",
  cmu: "0 0 178.5 16",
  eth: "0 0 192 32",
  toronto: "0 0 428.5 159",
  melbourne: "0 0 253 203",
  ucl: "0 0 1394 391",
  sydney: "0 0 168 64",
} as const;

let sprite: Promise<string> | null = null;

export function UniversityLogoSprite() {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let alive = true;
    sprite ??= fetch(LOGO_SPRITE_URL).then((res) => {
      if (!res.ok) throw new Error(`logo sprite ${res.status}`);
      return res.text();
    });
    sprite
      .then((svg) => {
        if (alive && ref.current) ref.current.innerHTML = svg;
      })
      .catch(() => {
        // Marks stay blank and the row keeps its names; the next mount retries.
        sprite = null;
      });
    return () => {
      alive = false;
    };
  }, []);

  return <div ref={ref} aria-hidden className="absolute h-0 w-0 overflow-hidden" />;
}
