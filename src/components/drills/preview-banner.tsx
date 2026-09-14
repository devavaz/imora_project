/**
 * The frame every drill-card archetype is drawn in, and the palette it is
 * drawn with.
 *
 * It began inside `productive/type-preview.tsx`, with the file that first
 * needed it, and moved here when the third caller arrived: the Reading and
 * Listening hubs draw their own sixteen archetypes
 * (`question-type-art.tsx`). All four grids sit one click apart under the
 * same "Drills" heading, so a banner whose height, gradient, hover scale or
 * ink differed by a hair would read as two products — and importing the frame
 * out of `type-preview.tsx` would have dragged its twelve Writing drawings
 * into the Reading bundle with it.
 */

const BOX = "0 0 200 76";

/**
 * The palette, carried on the drawing itself rather than on whatever frames
 * it.
 *
 * A drawing whose colours live on someone else's wrapper renders as invisible
 * shapes the first time it is reused — the landing page and the sign-in
 * screen draw these archetypes on their own grounds.
 */
export const PALETTE =
  "[--pv-ink:#2a3a55] [--pv-accent:#6db802] [--pv-mid:#a9b6ca] [--pv-soft:#dfe3ec] [--pv-ground:#ffffff] " +
  "dark:[--pv-ink:#93a7c9] dark:[--pv-accent:#7ecc10] dark:[--pv-mid:#55617a] dark:[--pv-soft:#333a4a] dark:[--pv-ground:#1c1c26]";

export const INK = "var(--pv-ink)";
export const ACCENT = "var(--pv-accent)";
export const SOFT = "var(--pv-soft)";
/** Between the two: a real element that is neither the subject nor the ground. */
export const MID = "var(--pv-mid)";
export const GROUND = "var(--pv-ground)";

/** The drawing surface. Sized by height, so a caller sets the box and it fits. */
export function Art({ children }: { children: React.ReactNode }) {
  return (
    <svg
      viewBox={BOX}
      preserveAspectRatio="xMidYMid meet"
      aria-hidden="true"
      focusable="false"
      className={`h-full w-auto max-w-full ${PALETTE}`}
    >
      {children}
    </svg>
  );
}

/**
 * The banner across the top of a type card.
 *
 * Decorative: the card's own heading already names the type, so a screen
 * reader gains nothing from a second description and loses a beat to it.
 *
 * Symmetric padding, because nothing shares the banner. This briefly had a
 * 96px right inset reserving a corner for a grade badge — at three columns the
 * banner is ~260px and the badge ~95px, so a centred drawing could not clear
 * it at any size worth drawing.
 */
export function PreviewBanner({
  children,
  className,
}: {
  children: React.ReactNode;
  /** Extra ground classes — the Reading hub dims a banner with no drills behind it. */
  className?: string;
}) {
  return (
    <div
      className={[
        "relative flex h-[88px] items-center justify-center overflow-hidden px-5 py-3",
        "border-b border-border/40 bg-gradient-to-b from-surface/70 to-card",
        className ?? "",
      ].join(" ")}
    >
      <div className="flex h-full w-full items-center justify-center transition-transform duration-300 ease-out group-hover:scale-[1.04] motion-reduce:transform-none motion-reduce:transition-none">
        {children}
      </div>
    </div>
  );
}
