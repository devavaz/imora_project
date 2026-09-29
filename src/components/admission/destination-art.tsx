"use client";

import type { CSSProperties } from "react";

import destinationPlates from "@/data/admission/destination-plates.json";
import { sceneTones } from "@/lib/admission/scene-tones";
import { COUNTRY_META, type CountryCode } from "./country-meta";

/**
 * A destination, as a travel poster: a painted landmark standing on the bottom
 * edge of a sky mixed from the country's own flag.
 *
 * ## Painted plates, and nothing drawn behind them
 *
 * Every package has a plate — a **transparent** painted PNG of its landmark
 * group (flag, landmark, one thing the country is known for), generated as one
 * series in one chat so the light, brushwork and baseline agree. The two
 * packages with no country (`foundation`, `application-path`) have still-life
 * plates of their own, keyed by slug.
 *
 * This file used to carry a hand-drawn SVG landmark per country as the
 * fallback for a country without a plate. Once all thirty-six were painted the
 * drawings were a second art style nobody would see, so they went; a package
 * added without a plate now shows its sky and title only, which reads as
 * unfinished rather than as a different series.
 *
 * The transparency is still the whole design. The sky and the title colour are
 * generated from the flag accent by `sceneTones`, and no picture can move
 * them — so no plate can ever make a title unreadable, which is the failure
 * `build-cover-plates.mjs` exists to catch on the course shelf.
 *
 * Written by `scripts/admission/build-destination-plates.mjs`; the brief the
 * images are generated from is `scripts/admission/DESTINATIONS.md`.
 */

/**
 * The accent the primers' sky is painted from — they have no flag to ask, so
 * they have no `wash` either and fade from their own colour into paper. A teal
 * drawn from the app's own rail (`--rail-bg`): the card that is not a country
 * borrows the product's chrome rather than a flag.
 *
 * Exported because the card paints its type from the same tones and the two
 * must not drift; a title in one blue over a sky mixed from another is a seam.
 */
export const PRIMER_ACCENT = "#1F6F7A";

interface DestinationPlate {
  /** WebP, and the `<img src>` — the copy every browser can read. */
  src: string;
  /**
   * AVIF, offered first. Smaller than the WebP on this artwork; optional so a
   * plate built before the second encode existed still renders.
   */
  avif?: string;
  /** Intrinsic size of the trimmed artwork, as a layout-shift hint. */
  w: number;
  h: number;
  /**
   * How much of the scene's height the subject takes, 0–1. Recorded by the
   * script from `--height`, which is a person's decision.
   */
  height?: number;
}

const PLATES = destinationPlates as Record<string, DestinationPlate | undefined>;

/** The plate a package shows: its country's, or — for a primer — its slug's. */
export function plateFor(country: CountryCode | undefined, slug: string): DestinationPlate | undefined {
  return PLATES[country ?? slug];
}

export function DestinationScene({
  country,
  slug,
  className,
  eager = false,
}: {
  country?: CountryCode;
  /** The package slug — the plate key for a package with no country. */
  slug: string;
  className?: string;
  /**
   * Above the fold. `loading="lazy"` on a card the reader is already looking
   * at costs a round trip they have to wait through — the first row is
   * fetched at high priority instead, and everything below it stays lazy so
   * thirty-six plates never decode at once.
   */
  eager?: boolean;
}) {
  const meta = country ? COUNTRY_META[country] : null;
  const tones = sceneTones(meta?.accent ?? PRIMER_ACCENT, meta?.wash ?? PRIMER_ACCENT);
  const plate = plateFor(country, slug);

  return (
    <div
      className={`relative overflow-hidden ${className ?? ""}`}
      style={{
        /* The sky is the whole board and runs the full height of the card:
           the title is set on it, so a gradient that stopped where the plate
           starts would leave the type on a flat band. A CSS gradient rather
           than an SVG one, because thirty-six of these paint on one page and
           an SVG gradient id would collide. */
        backgroundImage: `linear-gradient(180deg, ${tones.sky1} 0%, ${tones.sky2} 100%)`,
      } as CSSProperties}
      aria-hidden
    >
      {/* The subject stands on the bottom edge of the board, in a 3:2 band —
          half the card's height. Everything above it is sky, where the title
          goes; a taller band starts to meet three-line titles. */}
      <div className="absolute inset-x-0 bottom-0 aspect-[3/2]">
        {plate ? (
          /* `object-bottom` is the load-bearing half: the subject stands on
             the bottom edge of the card. The plate is 112% of the card's width
             and centred, so the painted scenes — which are wide — run a little
             past both edges instead of floating small in the middle; the board's
             `overflow-hidden` trims the 6% either side, which is scenery, not
             subject.

             Straight from `/public`, no `next/image` hop: these are
             pre-compressed to the size a card renders, and the optimizer has
             nothing left to win for a round trip per plate.

             `display: contents` on the <picture>: it is a format switch, not a
             box, and the positioning has to land on the <img> itself. */
          <picture className="contents">
            {plate.avif ? <source srcSet={plate.avif} type="image/avif" /> : null}
            <img
              src={plate.src}
              width={plate.w}
              height={plate.h}
              alt=""
              loading={eager ? "eager" : "lazy"}
              fetchPriority={eager ? "high" : "auto"}
              decoding="async"
              className="absolute bottom-0 left-1/2 block w-[112%] max-w-none -translate-x-1/2 object-contain object-bottom"
              style={{ height: `${(plate.height ?? 1) * 100}%` }}
            />
          </picture>
        ) : null}
      </div>
    </div>
  );
}
