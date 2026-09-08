/**
 * Progress fused to a card's top edge.
 *
 * The dashboard's two instruction cards — Today's Plan and Daily Challenge —
 * each used to carry a pill meter in the header *and* a written count beside
 * it, two readouts of one number within 40px of each other, plus (in the
 * challenge card) a third copy on a labelled bar in the body. The number moved
 * to the card's own edge instead: clipped by the pane's corner radius, so it
 * reads as part of the card rather than a widget parked inside it, and it
 * leaves the header free to say the one thing a header should.
 *
 * The pane must be `relative overflow-hidden` for the clip to happen.
 */
export default function ProgressEdge({
  pct,
  barClass = "bg-primary",
}: {
  /** 0–100. */
  pct: number;
  /** Fill colour — each card's own identity hue. */
  barClass?: string;
}) {
  return (
    <div className="absolute inset-x-0 top-0 h-[3px] bg-border/70" aria-hidden>
      <div
        className={`h-full transition-[width] duration-700 ease-out ${barClass}`}
        style={{ width: `${pct}%` }}
      />
    </div>
  );
}
