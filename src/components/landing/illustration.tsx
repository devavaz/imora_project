"use client";

import React, { useCallback, useState } from "react";

/**
 * A landing illustration served straight from `/public`.
 *
 * Two sources feed the same slots. The originals are unDraw SVGs; they are
 * being replaced slot by slot with renders of the Imo mascot, which arrive as
 * PNG and ship as WebP, pre-sized to 2x the slot's rendered width (the 1200px
 * PNG masters stay beside them as the re-encode source). Which one a slot is
 * on is recorded in `ILLUSTRATIONS[name].ext`.
 *
 * ── Where the unDraw files come from ───────────────────────────────────────
 * https://undraw.co — free for commercial use, **no attribution and no credit
 * line required**, which is why it was chosen over Storyset (whose free tier
 * legally requires a visible credit on the page).
 *
 * Every file here ships recoloured: unDraw's accent is `#6c63ff`, and a plain
 * string swap to `#6db802` is exactly what their own colour picker does, so
 * downloading at the default and replacing afterwards gives a byte-identical
 * result to picking the brand green on the site. Do the same when replacing one.
 *
 * Note unDraw's licence also restricts automated/scripted downloading. These
 * came through the site's download button rather than by scraping the CDN, but
 * do not add a script that pulls them on a schedule.
 *
 * Drop each file in `public/landing/illustrations/` under the exact name and
 * extension the manifest asks for. `ILLUSTRATIONS` below is that manifest —
 * every entry names its source so a missing or replaced file can be re-sourced
 * without guessing what it used to be.
 *
 * ── Why a plain `<img>` and not `next/image` ───────────────────────────────
 * `next/image` refuses to optimise SVG unless `dangerouslyAllowSVG` is on, and
 * next.config.ts scopes that to a host allowlist for remote Wikimedia diagrams.
 * Widening it for local decoration would be the wrong trade, and there is
 * nothing to optimise in a few KB of vector anyway.
 *
 * The mascot PNGs *could* go through `next/image`, but then half the slots
 * would render through one component and half through another, and the
 * missing-file fallback below — the whole reason a section can lose its art
 * without losing its layout — only exists on this path. They ship pre-sized
 * and quantised instead; see the README for the target dimensions.
 *
 * ── Why it can vanish ──────────────────────────────────────────────────────
 * If a file is missing the component renders nothing rather than a broken-image
 * glyph, and its section closes up around the gap. The sections are laid out so
 * that losing an illustration costs decoration, never meaning — the copy still
 * says everything the page needs to say. That is also what lets this ship
 * before the SVGs are downloaded.
 */

/**
 * Manifest: slot name → the file it expects.
 *
 * `ext` exists because the slots are being migrated from unDraw SVG to mascot
 * renders one at a time (see MASCOT-PROMPTS.md). ChatGPT cannot emit real
 * vector, so a mascot slot is a `.webp` (~20KB at 300px against ~70KB for the
 * 600px PNG it came from); every slot still on unDraw is a `.svg`. Both
 * render through the same `<img>`, so swapping a slot is this one field plus
 * the file — no change to the sections that consume it.
 */
export const ILLUSTRATIONS = {
  "cta-graduation": { ext: "webp", source: "Imo mascot — graduation trio", url: "" },

  /* Feature-row spot art — see `RowSpot` below for why these are small. */
  "row-band-score": { ext: "webp", source: "Imo mascot — holding a marked report card", url: "" },
  "row-reading-trace": { ext: "webp", source: "Imo mascot — magnifying glass and a fan of cards", url: "" },
  "row-listening": { ext: "webp", source: "Imo mascot — headphones and music notes", url: "" },
  "row-planner": { ext: "webp", source: "Imo mascot — at a desk with a monitor and stopwatch", url: "" },
  "row-streak": { ext: "webp", source: "Imo mascot — over a stack of question cards", url: "" },

  /* The two guidance rows ship without a spot on purpose. No slug is named
     here because the README's own warning applies — plenty of slugs that turn
     up in search 404, and a wrong one is worse than none. `RowSpot` collapses
     when a file is missing, so both rows are already correct; pick the art on
     undraw.co, drop the recoloured SVG in under exactly these names, and the
     spots appear with no code change. */
  "row-destinations": { ext: "svg", source: "Unpicked — look for a map, a passport or a departures board", url: "https://undraw.co/illustrations" },
  "row-career": { ext: "svg", source: "Unpicked — look for a career ladder, an office or a job interview", url: "https://undraw.co/illustrations" },
} as const;

export type IllustrationName = keyof typeof ILLUSTRATIONS;

export function Illustration({
  name,
  alt,
  className = "",
  loading = "lazy",
}: {
  name: IllustrationName;
  /** Empty string marks it decorative — correct when adjacent copy already says it. */
  alt: string;
  className?: string;
  /**
   * `eager` for art that is swapped in response to a click rather than met by
   * scrolling. `Showcase` re-keys its panel on every tab change, which remounts
   * this `<img>`; left lazy, each switch re-fetches and the corner sits blank
   * for a beat. Everything reached by scrolling stays lazy.
   */
  loading?: "lazy" | "eager";
}) {
  const [failed, setFailed] = useState(false);

  /*
    `onError` alone is not enough. The browser starts fetching as soon as the
    markup streams in, so an image can fail *before* React has hydrated and
    attached the handler — the event fires into the void and the broken glyph
    stays on screen forever. Which images that hits is a race: the CTA sits far
    enough down the page to lose it, the three step images do not.

    A finished-but-zero-width image is the DOM's own record of exactly that
    failure, so checking the node as it attaches catches whatever the event
    missed. Both paths are needed: this one for failures before hydration,
    `onError` for anything that fails after.

    Done in a ref callback rather than an effect deliberately — this reads a
    property of the DOM node at the moment it attaches, which is what ref
    callbacks are for, and an effect doing the same thing is a setState-in-
    effect cascade the lint rule (correctly) rejects.
  */
  const checkOnAttach = useCallback((el: HTMLImageElement | null) => {
    if (el?.complete && el.naturalWidth === 0) setFailed(true);
  }, []);

  if (failed) return null;

  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      ref={checkOnAttach}
      src={`/landing/illustrations/${name}.${ILLUSTRATIONS[name].ext}`}
      alt={alt}
      aria-hidden={alt === "" || undefined}
      loading={loading}
      decoding="async"
      onError={() => setFailed(true)}
      className={`h-full w-full object-contain ${className}`}
    />
  );
}

/**
 * The spot mark above a feature-row heading.
 *
 * Feature rows already carry a product tile — the frozen UI that proves the
 * feature is real — so the illustration in that row is the *second* visual and
 * has to behave like one. At ~104px it reads as a mark on the copy; at tile
 * scale the row would have two focal points and the weaker one is always the
 * stock drawing.
 *
 * ── Why the box is height-fixed, not square ────────────────────────────────
 * unDraw art has no common aspect ratio — these five span 0.88 to 1.31. In a
 * square box with `object-contain` the wide ones render short, so five spots
 * that should read as one set come out at five different optical weights.
 * Pinning the *height* and letting width run to a cap normalises them: every
 * spot is 104px tall, and `object-left` keeps them on the text's left margin
 * instead of floating in the middle of their box.
 *
 * `empty:hidden` collapses the whole thing if the file is missing — no
 * reserved gap above the heading. See `Illustration`.
 */
export function RowSpot({ name }: { name: IllustrationName }) {
  return (
    <div className="mb-7 h-[104px] w-full max-w-[150px] empty:hidden">
      <Illustration name={name} alt="" className="object-left" />
    </div>
  );
}
