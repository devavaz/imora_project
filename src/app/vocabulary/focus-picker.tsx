"use client";

import { useEffect, useRef } from "react";
import Link from "next/link";
import { Check, Lock, X } from "lucide-react";

import { cn } from "@/lib/utils";
import {
  LENGTHS,
  LENGTH_COST,
  LENGTH_LABEL,
  setFocusId,
  setRoundLength,
  type FocusId,
  type RoundLength,
} from "@/lib/vocab/focus";
import type { FocusSet } from "./focus-sets";

/**
 * Choosing what to drill.
 *
 * **It has two openings and says a different thing in each.** Opened from the
 * focus bar it is "Focus" — you know what this is, you came to change it.
 * Opened by the board on a reader's first ever visit it is a question, because
 * at that moment nobody has told them any of this exists and a dialog headed
 * "Focus" over a list of twenty-five decks explains nothing. Same dialog, same
 * controls, same behaviour; only the two lines at the top change.
 *
 * **Picking closes it. Length does not.** A click on a set is the answer to
 * the question the dialog asked, so it closes on the click — no Done button
 * confirming a choice already made. The segmented control at the foot is a
 * different kind of thing: it is a *setting on* the choice, the reader may want
 * to see both halves settle before leaving, and a control that closed the
 * dialog would make trying a longer round cost a re-open.
 *
 * **A set too small to deal is listed too, disabled, with its count.** Hiding
 * it would mean a learner who has never lapsed a word never learns "Weak
 * words" exists, and meets it for the first time on the day it finally has
 * three words in it. Greyed with the number visible is the row explaining
 * itself: *this is what it is, come back when it has filled.* It catches three
 * real cases — the two computed sets on day one, and "My words" for anyone who
 * has not saved any.
 *
 * **Locked decks are listed, not hidden.** A free reader who cannot see the
 * twenty-two Pro decks has no idea what Pro buys, and a picker showing five
 * options where the pricing page promises twenty-three is the worse of the two
 * failures. Clicking one is what is blocked; seeing it is the point — so a
 * locked row carries its real count and links to /pricing rather than doing
 * nothing.
 */
/**
 * The fewest words a set may hold and still be worth choosing.
 *
 * Not arbitrary: Match and Memory deal boards of five, Speed and Collocations
 * offer four options a card, and a pool the size of one board would ask the
 * same five words every round with the rotation log unable to do anything
 * about it. Ten is two boards' worth — the point at which a round stops being
 * a loop. The phone's picker uses the same floor.
 */
const MIN_POOL = 10;

export function FocusPicker({
  sets,
  focusId,
  length,
  intro,
  onClose,
}: {
  sets: FocusSet[];
  focusId: FocusId;
  length: RoundLength;
  /** First-run copy. See the header. */
  intro?: boolean;
  onClose: () => void;
}) {
  const panel = useRef<HTMLDivElement>(null);

  // Escape closes, and focus moves into the dialog so a keyboard reader is not
  // left behind on the board underneath.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);
    panel.current?.focus();
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);

  const choose = (id: FocusId) => {
    setFocusId(id);
    onClose();
  };

  // The two computed sets first, then the corpus, then the decks. The order is
  // the argument: a deck is an editorial grouping decided when the corpus was
  // authored, where Weak words and In flight are cut from what this reader has
  // actually done, and nothing else in the category can offer them.
  const computed = sets.filter((s) => s.id === "weak" || s.id === "flight");
  const rest = sets.filter((s) => s.id !== "weak" && s.id !== "flight");

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
      <button
        type="button"
        aria-label="Close"
        onClick={onClose}
        className="absolute inset-0 cursor-default bg-foreground/40 backdrop-blur-[3px] animate-[fadeIn_0.2s_ease-out]"
      />
      <div
        ref={panel}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-labelledby="vocab-focus-title"
        className="relative z-10 flex max-h-[85vh] w-full max-w-[520px] flex-col animate-[slideUp_0.3s_ease-out] outline-none"
      >
        <div className="pane pane-overlay flex min-h-0 flex-col overflow-hidden">
          <header className="flex items-start gap-3 border-b border-border/50 px-5 py-4">
            <div className="min-w-0 flex-1">
              <h2
                id="vocab-focus-title"
                className="text-lg font-semibold tracking-tight"
              >
                {intro ? "What do you want to drill?" : "Focus"}
              </h2>
              <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">
                {intro
                  ? // Says where it lives, because this is the only time the
                    // reader is told. Without the second clause the dialog
                    // reads as a one-off setup step and the bar above the
                    // board — which is how they change their mind — stays
                    // invisible.
                    "Every game deals from this. All words is a fine place to start, and the bar above the board changes it any time."
                  : "Which words every game deals from. It stays put until you change it."}
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close"
              className="-mr-1 shrink-0 rounded-lg p-1.5 text-muted-foreground transition-colors hover:bg-secondary/50 hover:text-foreground"
            >
              <X className="h-4 w-4" />
            </button>
          </header>

          <div className="min-h-0 flex-1 space-y-1.5 overflow-y-auto px-5 py-4">
            {computed.map((s) => (
              <FocusRow
                key={s.id}
                set={s}
                selected={s.id === focusId}
                onChoose={choose}
              />
            ))}
            <div className="!my-3 h-px bg-border/60" />
            {rest.map((s) => (
              <FocusRow
                key={s.id}
                set={s}
                selected={s.id === focusId}
                onChoose={choose}
              />
            ))}
          </div>

          <footer className="space-y-2 border-t border-border/50 px-5 py-4">
            <p className="text-xs font-semibold">Round length</p>
            <div
              role="radiogroup"
              aria-label="Round length"
              className="flex gap-1 rounded-lg bg-secondary/60 p-1"
            >
              {LENGTHS.map((l) => (
                <button
                  key={l}
                  type="button"
                  role="radio"
                  aria-checked={l === length}
                  onClick={() => setRoundLength(l)}
                  className={cn(
                    "flex-1 cursor-pointer rounded-md px-3 py-2 text-[13px] font-semibold transition-colors",
                    l === length
                      ? "bg-white text-foreground shadow-sm"
                      : "text-muted-foreground hover:text-foreground",
                  )}
                >
                  {LENGTH_LABEL[l]}
                  <span className="ml-1.5 text-[11px] font-normal tabular-nums text-muted-foreground/70">
                    {LENGTH_COST[l]}
                  </span>
                </button>
              ))}
            </div>
            {/* Time, never a word count. Nobody knows whether twenty words is
                ninety seconds or six minutes, and the count differs per game
                anyway — twenty True or False cards and twenty Memory tiles are
                not the same sitting. */}
            <p className="text-[11px] text-muted-foreground/70">
              {`About ${LENGTH_COST[length].replace("≈", "").trim()} a round, whichever game you open.`}
            </p>
          </footer>
        </div>
      </div>
    </div>
  );
}

/**
 * A single choice.
 *
 * The progress bar is drawn only where there is something to draw. It costs no
 * storage — see `buildFocusSets` — and it is what turns a list of filters into
 * a list of places the reader is *somewhere in*. Rows with nothing to show draw
 * no track: twenty empty grooves would be a progress screen reporting an
 * absence of progress, twenty times.
 */
function FocusRow({
  set,
  selected,
  onChoose,
}: {
  set: FocusSet;
  selected: boolean;
  onChoose: (id: FocusId) => void;
}) {
  const percent = set.mastery?.percent ?? 0;
  const Icon = set.icon;
  // Chosen *and* too small is reachable — a focus set when forty words were
  // weak is still the focus after they were mastered — so a selected row keeps
  // its checkmark and stays clickable. The games' own empty state is what
  // offers the way out of that one.
  const tooSmall = set.count < MIN_POOL && !selected && !set.locked;

  const body = (
    <>
      <span
        aria-hidden
        className="mt-0.5 shrink-0"
        style={{ color: set.locked ? undefined : set.tint }}
      >
        {set.locked ? (
          <Lock className="h-[18px] w-[18px] text-muted-foreground/60" strokeWidth={2} />
        ) : (
          <Icon className="h-[18px] w-[18px]" strokeWidth={2} />
        )}
      </span>

      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-semibold text-foreground">
          {set.title}
        </span>
        <span className="mt-0.5 block text-xs leading-snug text-muted-foreground">
          {set.blurb}
        </span>
        {percent > 0 && (
          <span
            aria-hidden
            className="mt-1.5 block h-[3px] w-full overflow-hidden rounded-full bg-secondary"
          >
            <span
              className="block h-full rounded-full"
              style={{ width: `${Math.min(100, percent)}%`, backgroundColor: set.tint }}
            />
          </span>
        )}
      </span>

      <span className="shrink-0 self-start pt-0.5 text-sm font-semibold tabular-nums text-muted-foreground">
        {set.count.toLocaleString("en-US")}
      </span>
      <span className="w-4 shrink-0 self-start pt-1">
        {selected && <Check className="h-4 w-4 text-primary" strokeWidth={2.5} />}
      </span>
    </>
  );

  const shell = cn(
    "flex w-full items-start gap-3 rounded-lg border p-3 text-left transition-colors",
    selected
      ? "border-primary/40 bg-primary/5"
      : "border-transparent bg-secondary/40",
    !tooSmall && !selected && "hover:bg-secondary/70",
  );

  const label = `${set.title}, ${set.count} words. ${set.blurb}${
    percent > 0 ? ` ${percent}% learned.` : ""
  }${set.locked ? " Pro only." : ""}${
    tooSmall ? ` Needs at least ${MIN_POOL} words before it can be practised.` : ""
  }`;

  if (set.locked) {
    return (
      <Link href="/pricing" className={cn(shell, "opacity-60")} aria-label={label}>
        {body}
      </Link>
    );
  }

  if (tooSmall) {
    return (
      <div className={cn(shell, "opacity-50")} aria-label={label} role="note">
        {body}
      </div>
    );
  }

  return (
    <button
      type="button"
      onClick={() => onChoose(set.id)}
      aria-label={label}
      aria-pressed={selected}
      className={cn(shell, "cursor-pointer")}
    >
      {body}
    </button>
  );
}
