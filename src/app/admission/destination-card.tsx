"use client";

import Link from "next/link";
import { cn } from "@/lib/utils";
import { DestinationScene, PRIMER_ACCENT } from "@/components/admission/destination-art";
import { COUNTRY_META, type CountryCode } from "@/components/admission/country-meta";
import { sceneTones } from "@/lib/admission/scene-tones";
import type { AdmissionPackage } from "@/data/admission/packages";

/**
 * One destination, as a poster — the course shelf's book, at poster size.
 *
 * ## What it takes from `course-book-card.tsx`
 *
 * **The object carries the subject; the caption carries one fact and one
 * state.** A course book is a plate with its title set on it and, underneath,
 * `12 dars · Bepul` — nothing else. That card had a blurb and a second
 * progress bar once and both came off, because "the cover carries the subject
 * and three renderings of *how far along am I* in one tile is furniture".
 *
 * This card was built the other way round first: a scene, then a title plate,
 * then a three-cell strip of `YILLIK TO'LOV / IELTS / ARIZA MUDDATI`, then a
 * verdict bar. Four bands, three of them labelled, and the labels repeated
 * thirty times down the page — which is a table with a picture on top of it,
 * not a poster. What a reader wants off a wall of destinations is *where*,
 * *how much*, and *can I go*. So: the landmark says where, and the caption
 * says the other two in one line.
 *
 * **Everything on the board is sized in `cqw`** against the card's own
 * `@container`, which is the single thing that lets the poster read as a
 * poster at 2-up on a phone and 3-up on a laptop with no breakpoints. Swap to
 * `px`/`rem` and the type stops being a title at one end of the range or the
 * other.
 *
 * ## What it does differently, and why
 *
 * **The title is dark on the sky, not white on a plate.** The book sets its
 * title over artwork and needs a measured veil under it —
 * `build-cover-plates.mjs` exists almost entirely for that. Here the sky is
 * *generated* from the country's own accent, so the pairing is known before
 * anything is drawn: `scene-tones.test.ts` holds `deep` on `sky1` and on
 * `sky2` to 4.5:1 for every country in the registry (the worst is Hong Kong
 * at 5.43:1). No scrim, no blur, no veil, no per-country measurement.
 *
 * **The endonym is the kicker.** A book prints its imprint at the foot; a
 * travel poster prints the place in its own language. `Italia`, `Österreich`,
 * `日本 · Nihon` — the registry has carried these since it was written and
 * called them "the card's quiet authenticity tell", and this is the first
 * surface that sets one large enough to read as one.
 *
 * **No flag.** The book has no series device on a plated cover, on the
 * grounds that "a plate already has a subject and a second mark on top of it
 * is clutter". A landmark and the country's own name for itself are two
 * identifications already; a flag chip in the corner is a sticker on a poster.
 */

/** Where the type sits, as a share of the board's width. Matches the book. */
const TYPE_AREA_CQW = 86;

/** Average character advance of the app sans, lower-case. From `cover-type.ts`. */
const ADVANCE = 0.6;

/**
 * Editorial size, stepped by title length — the same idea as the book's, at
 * the sizes a card three times its area can carry.
 */
function titleStep(len: number): number {
  if (len <= 14) return 17;
  if (len <= 20) return 15;
  if (len <= 26) return 13;
  return 11.5;
}

/**
 * Physical size. A word cannot break across lines on a poster, so the type can
 * only be as large as the *longest word* fits across the board — character
 * count of the whole string is not that measure. This is the check that keeps
 * "Britaniyada" inside the trim; without it the step function alone runs it
 * off the edge, which is exactly how the course shelf lost "Imtihonga".
 */
function titleFit(text: string): number {
  const longest = text.split(/\s+/).reduce((m, w) => Math.max(m, w.length), 1);
  return TYPE_AREA_CQW / (longest * ADVANCE);
}

export function DestinationCard({
  pkg,
  locked = false,
  eager = false,
}: {
  pkg: AdmissionPackage;
  locked?: boolean;
  /** In the first row, so its plate is fetched rather than deferred. */
  eager?: boolean;
}) {
  const country = pkg.country as CountryCode | undefined;
  const meta = country ? COUNTRY_META[country] : null;
  const tones = sceneTones(meta?.accent ?? PRIMER_ACCENT, meta?.wash ?? PRIMER_ACCENT);
  const titleCqw = Math.min(titleStep(pkg.title.length), titleFit(pkg.title));


  return (
    <Link
      href={`/admission/packages/${pkg.slug}`}
      aria-label={`${pkg.title}${locked ? " (Pro)" : ""}`}
      className="group block outline-none"
    >
      {/* The board. `@container` is what lets everything on it be sized in
          `cqw` — the whole reason this reads as a poster at every width. */}
      <div
        className={cn(
          "@container relative aspect-[3/4] overflow-hidden rounded-xl",
          "shadow-[0_1px_2px_rgb(0_0_0/0.06),0_10px_20px_-14px_rgb(0_0_0/0.35)]",
          "transition-[transform,box-shadow] duration-500 ease-[cubic-bezier(0.16,1,0.3,1)]",
          "group-hover:-translate-y-1.5 group-hover:shadow-[0_2px_4px_rgb(0_0_0/0.08),0_26px_40px_-20px_rgb(0_0_0/0.45)]",
          "group-focus-visible:-translate-y-1.5 group-focus-visible:ring-2 group-focus-visible:ring-primary",
          "motion-reduce:transition-none motion-reduce:group-hover:translate-y-0",
          locked && "saturate-[0.6]",
        )}
      >
        {/* The scene is placed by a wrapper rather than by a class on itself.
            `DestinationScene` sets its own `relative` — its subject band is
            absolutely positioned against it — so passing `absolute` in
            `className` puts two position utilities on one element, and which
            one wins is decided by Tailwind's own rule order, not by the order
            they are written. It resolved to `relative`, which left the scene
            *in flow*, filling the board and pushing the title block below it,
            where `overflow-hidden` clipped it away. The artwork looked
            perfect and every card lost its name. */}
        <div className="absolute inset-0 overflow-hidden">
          <DestinationScene
            country={country}
            eager={eager}
            className={cn(
              "h-full w-full origin-bottom",
              "transition-transform duration-700 ease-out group-hover:scale-[1.035]",
              "motion-reduce:transition-none motion-reduce:group-hover:scale-100",
            )}
          />
        </div>

        {/* The type. Dark on the country's own sky — see the note above on why
            there is nothing between the two. */}
        <div
          className="relative flex h-full flex-col p-[7cqw]"
          style={{ color: tones.deep }}
        >
          <p className="text-[max(8px,2.6cqw)] font-bold uppercase leading-none tracking-[0.18em] opacity-80">
            {meta ? meta.endonym : "Boshlang’ich"}
          </p>
          <h3
            className="mt-[3.5cqw] font-bold tracking-[-0.035em]"
            style={{ fontSize: `clamp(17px, ${titleCqw}cqw, 64px)`, lineHeight: 0.98 }}
          >
            {/* Set as written — `textTransform` never, so the accessible name,
                find-on-page and the `oʻ` digraph all survive intact. */}
            {pkg.title}
          </h3>
        </div>

        {/* One card in thirty wears this, which is what makes it a signal
            rather than furniture. It is the only textual mark on the board
            besides the title. */}
        {/* The one mark on the board besides the title. `Pro` is the single
            thing a reader needs to know *before* they open a card rather than
            after, so it is the only thing that earns space here — it moved up
            from the caption when that went, because a lock is a property of
            the thing and belongs on the thing.

            `featured` is deliberately not drawn. "Eng ommabop" was a label on
            one card in thirty, and a poster shelf where one poster wears a
            promotional sticker reads as an advert rather than as a shelf. The
            flag survives in the data; nothing renders it. */}
        {locked ? (
          <span className="absolute right-[6cqw] top-[6cqw] rounded-full bg-white/85 px-[2.6cqw] py-[1.2cqw] text-[max(7px,2.2cqw)] font-bold uppercase leading-none tracking-[0.08em] text-amber-700 shadow-sm ring-1 ring-black/[0.06]">
            Pro
          </span>
        ) : null}
      </div>

    </Link>
  );
}

