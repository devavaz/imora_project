"use client";

import { ArrowClockwise, CheckCircle } from "@phosphor-icons/react";

/**
 * What the road is owed, in the rail header.
 *
 * The one surface that makes the schedule real. Without it every lesson is
 * still a thing you finish once, and the boxes in `grammar_review` are a
 * database nobody reads.
 *
 * **It says the backlog, and deals a sitting.** The count is everything due —
 * a number the reader can watch fall — while pressing it opens at most
 * `REVIEW_SESSION_SIZE` cards, because handing someone forty is how they do
 * none. That split is the same one the vocabulary hub had to learn.
 *
 * When nothing is due it does not disappear. A control that vanishes is one
 * the reader has to rediscover, and worse, its absence reads as "this feature
 * is gone" rather than "you are up to date" — so it stays, states which of the
 * two it is, and stops being a button.
 *
 * Hidden entirely for a reader with no account (`useGrammarReview` is inert
 * there) and while the map is still loading, because a tile that says "0 due"
 * and then corrects itself to "9" has told the reader something false at the
 * only moment they were looking.
 */
export default function ReviewTile({
  due,
  nextDue,
  onOpen,
}: {
  due: number;
  /** When the soonest card comes round; null if nothing is scheduled yet. */
  nextDue: number | null;
  onOpen: () => void;
}) {
  if (due === 0) {
    // Nothing owed. Say so, and say when that changes if it is known.
    return (
      <div className="mt-2 flex items-center gap-2 rounded-lg bg-surface/70 px-3 py-2 text-[11px] font-semibold text-muted">
        <CheckCircle size={13} weight="fill" className="shrink-0 text-primary/70" />
        <span className="truncate">
          {nextDue === null ? "Nothing to review yet" : `Reviewed up to date · next ${whenLabel(nextDue)}`}
        </span>
      </div>
    );
  }

  return (
    <button
      type="button"
      onClick={onOpen}
      className="mt-2 flex w-full items-center gap-2 rounded-lg bg-primary/10 px-3 py-2 text-left text-xs font-bold text-primary ring-1 ring-primary/20 transition-all hover:bg-primary/[0.16] active:scale-[0.98]"
    >
      <ArrowClockwise size={14} weight="bold" className="shrink-0" />
      <span>Review</span>
      <span className="ml-auto rounded-md bg-primary/15 px-1.5 py-0.5 text-[11px] tabular-nums">
        {due} due
      </span>
    </button>
  );
}

/** Coarse on purpose: the exact hour is not a thing anyone acts on. */
function whenLabel(at: number): string {
  const days = Math.ceil((at - Date.now()) / 86_400_000);
  if (days <= 0) return "today";
  if (days === 1) return "tomorrow";
  if (days < 14) return `in ${days} days`;
  return `in ${Math.round(days / 7)} weeks`;
}
