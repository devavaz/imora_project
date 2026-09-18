"use client";

import {
  CaretDown,
} from "@phosphor-icons/react";

import { LENGTH_COST, type RoundLength } from "@/lib/vocab/focus";
import type { FocusSet } from "./focus-sets";

/**
 * What the games are drilling — one line, above the board.
 *
 * **This is the alternative to a setup dialog before every round, and the
 * argument for it is the whole design.** The obvious build asks twice — pick a
 * category, pick a word count — every time you open a game. It answers the
 * right question and charges the wrong price: two decisions paid again on the
 * fourth round of an evening, when the answer has not changed since the first.
 * So the choice is a *setting* (`lib/vocab/focus.ts`): made once, kept, and
 * shown here so it is never something the app is doing behind the reader's
 * back. Zero clicks to play, one to change.
 *
 * **It is chrome, not a card.** The board below is six panes; a seventh pane
 * above them would read as a seventh thing to click, competing with the tiles
 * it is describing. So it is a bare row on a rule — what a scope bar looks like
 * everywhere else, and what a reader already reads as "this filters what is
 * below" rather than as content.
 *
 * **Changing the focus fades the new name in, and that is not decoration.**
 * The picker closes over this row, so a hard swap happens *behind* a
 * disappearing surface and is simply missed — the reader looks up at a bar
 * that has always said "Environment" with no confirmation their click did
 * anything. Keying the glyph and the title on the focus id restarts the
 * animation on every pick, which is the acknowledgement. Reduced-motion
 * readers get the same row without it: the name is the information, the fade
 * is only how it arrives.
 */
export function FocusBar({
  set,
  length,
  onOpen,
}: {
  set: FocusSet;
  length: RoundLength;
  onOpen: () => void;
}) {
  const Icon = set.icon;
  return (
    <button
      type="button"
      onClick={onOpen}
      className="group mb-3 flex w-full cursor-pointer items-center gap-2.5 border-b border-border/60 pb-2.5 text-left"
      aria-label={`Focus: ${set.title}, ${set.count} words. Choose what the games deal from.`}
    >
      {/* Keyed on the focus so the glyph and the name arrive together — a hue
          that changed a frame before its title would read as two edits. */}
      <span
        key={set.id}
        className="flex min-w-0 items-center gap-2.5 motion-safe:animate-[fadeIn_0.24s_ease-out]"
      >
        <span aria-hidden style={{ color: set.tint }}>
          <Icon className="h-4 w-4" strokeWidth={2} />
        </span>
        <span className="truncate text-sm font-semibold text-foreground">
          {set.title}
        </span>
      </span>
      {/* Tabular figures because this number changes under the reader as they
          play — a proportional 1 would shuffle the whole line sideways. */}
      <span className="flex-1 truncate text-xs tabular-nums text-muted-foreground transition-[color] duration-200">
        {`· ${set.count.toLocaleString("en-US")} ${set.count === 1 ? "word" : "words"}`}
      </span>
      {/* The one thing on this row that is clickable has to look it. The row is
          the button, but a reader scanning a page of cards reads bare grey text
          as a caption, not an affordance — so the cost and its chevron sit in a
          bordered pill, which is the shape everything else on the site uses to
          say "press me". */}
      <span className="flex shrink-0 items-center gap-1.5 rounded-full border border-border bg-background px-2.5 py-1 text-xs font-medium tabular-nums text-foreground shadow-xs transition-colors group-hover:border-foreground/25 group-hover:bg-muted">
        {LENGTH_COST[length]}
        <CaretDown className="h-3.5 w-3.5 shrink-0 text-muted-foreground transition-colors group-hover:text-foreground" />
      </span>
    </button>
  );
}
