"use client";

import { useCallback, useEffect, useId, useState, type ReactNode } from "react";
import { ArrowRight, CaretDown, Check, Shuffle } from "@phosphor-icons/react";

import { cn } from "@/lib/utils";

// Same pill styles as `components/drills/productive/shell.tsx` (the
// Writing/Speaking chrome) — copied rather than imported, since that file
// pulls in Navbar and session-recording helpers that have nothing to do with
// this component. Keep the two in sync if the global `btn-solid`/`btn-ghost`
// classes ever change shape.
const ACTION =
  "btn-solid inline-flex shrink-0 items-center justify-center gap-2 px-7 text-sm font-bold";
const GHOST =
  "btn-ghost inline-flex shrink-0 items-center justify-center gap-2 px-6 text-sm font-bold";

/**
 * The topic reel — a slot machine that never gambles.
 *
 * A question type has several topics behind it (four charts for "bar chart",
 * four essay questions for "opinion", or a whole Reading/Listening drill
 * pool running up to ~85), and picking one from a list is a decision nobody
 * wants to make before they have even started. So the reel makes the choice
 * *for* them and turns the half-second of not-knowing into the reason to
 * press the button.
 *
 * **The winner is chosen before the animation starts.** `choose()` decides,
 * the strip is built to end on that topic, and the spin is theatre played
 * over a decision already made. Nothing is left to the animation, which is
 * what lets the pick be weighted (unseen topics first) while still looking
 * like luck — and what makes "land it" trivial: stop the strip, the answer
 * was always there.
 *
 * Two rules keep it from wearing out:
 *
 *   - **A second press lands it.** The spin is 900ms, which is delightful
 *     once and an obstacle on the twentieth rep. Pressing again during a
 *     spin snaps to the result rather than starting a new one.
 *   - **It is never the only way through.** "Pick one" opens the plain list,
 *     for the reader who wants the chart they got wrong yesterday.
 *
 * `prefers-reduced-motion` skips the spin entirely: same pick, no movement.
 */

export interface ReelItem {
  id: string;
  title: string;
  /**
   * Optional trailing badge — a Pro-lock/Free/difficulty chip. Rendered on
   * the landed row and in the "Pick one" list, never on the blurred spin
   * filler.
   */
  meta?: ReactNode;
  /**
   * Pro-locked for this reader. The reel never deals a locked item — a free
   * reader's spin lands on a free one — but it stays in "Pick one", badged.
   */
  locked?: boolean;
}

/** Item height in px — the strip's translate is a multiple of it. */
const ROW = 44;
/** How long the strip is in motion. Long enough to read as a spin, short enough to sit through. */
const SPIN_MS = 900;
/** Rows that blur past before the winner. More than any type is long, so short lists still spin. */
const RUNWAY = 14;

/**
 * The pick: an unseen topic if there is one, and never the one showing.
 *
 * Weighted rather than random — a shuffle that deals the same chart twice
 * running is the reason people stop pressing shuffle. Pure and outside the
 * component so the reel can seed its own opening state with it.
 */
function choose(items: ReelItem[], done: readonly string[], current?: string): ReelItem {
  // Only what this reader can open is dealt. A free reader with one free item
  // gets that item again rather than a paywall.
  const open = items.filter((i) => !i.locked);
  const deck = open.length > 0 ? open : items;
  const fresh = deck.filter((i) => !done.includes(i.id) && i.id !== current);
  const pool = fresh.length > 0 ? fresh : deck.filter((i) => i.id !== current);
  const from = pool.length > 0 ? pool : deck;
  return from[Math.floor(Math.random() * from.length)]!;
}

/** The runway of filler rows, with the winner last — the only row that stops in view. */
function stripFor(items: ReelItem[], winner: ReelItem): ReelItem[] {
  return [...Array.from({ length: RUNWAY }, (_, i) => items[i % items.length]!), winner];
}

function reducedMotion(): boolean {
  return (
    typeof window !== "undefined" &&
    window.matchMedia?.("(prefers-reduced-motion: reduce)").matches === true
  );
}

export default function TopicReel({
  items,
  done,
  autoDeal,
  onStart,
}: {
  items: ReelItem[];
  /** Ids already finished on this device — the reel deals these last. */
  done: readonly string[];
  /**
   * Open mid-spin. Set when the reader has just finished a topic and pressed
   * for another: that should cost one press, not three.
   *
   * It is opening *state*, not an effect — an effect that deals on mount
   * would render the resting reel first and then immediately replace it.
   * Only ever true after an interaction, so there is no server render of a
   * spinning reel to hydrate against.
   */
  autoDeal?: boolean;
  onStart: (id: string) => void;
}) {
  const [opening] = useState(() => (autoDeal ? choose(items, done) : null));
  const [landed, setLanded] = useState<ReelItem | null>(() =>
    opening && reducedMotion() ? opening : null,
  );
  const [strip, setStrip] = useState<ReelItem[]>(() =>
    opening && !reducedMotion() ? stripFor(items, opening) : [],
  );
  const [spinning, setSpinning] = useState(() => Boolean(opening) && !reducedMotion());
  const [listOpen, setListOpen] = useState(false);
  const listId = useId();

  const land = useCallback(() => {
    setSpinning(false);
    setLanded((current) => strip[strip.length - 1] ?? current);
  }, [strip]);

  /**
   * The reel is in motion, so land it when the animation is up. An effect
   * because a timer is exactly what an effect is for — and the cleanup is
   * what makes "land it" free: pressing the button clears `spinning`, which
   * tears the timeout down on the way past.
   */
  useEffect(() => {
    if (!spinning) return;
    const t = setTimeout(land, SPIN_MS);
    return () => clearTimeout(t);
  }, [spinning, land]);

  const deal = useCallback(() => {
    // Mid-spin, the button lands the reel instead of re-rolling it.
    if (spinning) {
      land();
      return;
    }
    const winner = choose(items, done, landed?.id);
    setListOpen(false);
    if (reducedMotion()) {
      setLanded(winner);
      return;
    }
    setLanded(null);
    setStrip(stripFor(items, winner));
    setSpinning(true);
  }, [spinning, land, items, done, landed]);

  const doneCount = items.filter((i) => done.includes(i.id)).length;

  return (
    <div className="space-y-3">
      <div className="flex items-baseline justify-between">
        <p className="text-xs font-semibold uppercase tracking-wider text-muted">
          {items.length} topics
        </p>
        {doneCount > 0 && (
          <p className="text-xs text-muted">
            {doneCount} of {items.length} done
          </p>
        )}
      </div>

      {/* The window. One row tall, and the strip slides through it. */}
      <div
        className="relative h-[44px] overflow-hidden rounded-xl border border-border bg-background/60"
        aria-live="polite"
        aria-atomic="true"
      >
        {spinning ? (
          <div
            className="reel-strip absolute inset-x-0 top-0"
            style={{
              // The strip starts fully above the window and eases to 0, so
              // the last row — the winner — is what stops in view.
              ["--reel-from" as string]: `-${(strip.length - 1) * ROW}px`,
              ["--reel-ms" as string]: `${SPIN_MS}ms`,
            }}
          >
            {strip.map((item, i) => (
              <Row key={`${item.id}-${i}`} title={item.title} muted />
            ))}
          </div>
        ) : landed ? (
          <div className="reel-land">
            <Row title={landed.title} done={done.includes(landed.id)} meta={landed.meta} />
          </div>
        ) : (
          <Row title="Press deal for a topic" muted />
        )}
      </div>

      <div className="flex flex-wrap items-center gap-3">
        {landed && !spinning ? (
          <>
            <button type="button" className={ACTION} onClick={() => onStart(landed.id)}>
              Start <ArrowRight size={16} weight="bold" />
            </button>
            <button type="button" className={GHOST} onClick={deal}>
              <Shuffle size={16} weight="bold" /> Deal again
            </button>
          </>
        ) : (
          <button type="button" className={ACTION} onClick={deal}>
            <Shuffle size={16} weight="bold" /> {spinning ? "Land it" : "Deal a topic"}
          </button>
        )}
        {/* Third rank in the row, and a disclosure rather than a link — it
            opens a list in place, it does not go anywhere, so the underline
            was lying about what it does. The caret is the app's own
            disclosure mark (see deck-drill.tsx) and it is what carries the
            open state, which is why the label no longer swaps to "Hide the
            list": a control that renames itself makes the reader re-read it
            every time to find out what it now does, and the noun they were
            looking for disappears exactly when the list is on screen.

            No fill and no border, deliberately. Two boxed buttons already sit
            to the left; a third would read as a third equal action. It still
            takes the row's full 46px + 4px so its hit area is honest and it
            sits on the same line as the two beside it. */}
        <button
          type="button"
          onClick={() => setListOpen((o) => !o)}
          className="mb-1 inline-flex min-h-[46px] shrink-0 items-center gap-1.5 px-2 text-xs font-bold text-muted transition-colors hover:text-foreground"
          aria-expanded={listOpen}
          aria-controls={listId}
        >
          Pick one
          <CaretDown
            size={13}
            weight="bold"
            aria-hidden
            className={cn("transition-transform duration-200", listOpen && "rotate-180")}
          />
        </button>
      </div>

      {listOpen && (
        <ul
          id={listId}
          className="max-h-80 divide-y divide-border/60 overflow-y-auto overflow-x-hidden rounded-xl border border-border"
        >
          {items.map((item) => (
            <li key={item.id}>
              <button
                type="button"
                onClick={() => onStart(item.id)}
                className="flex w-full items-center gap-2 px-3.5 py-2.5 text-left text-sm transition-colors hover:bg-secondary/60"
              >
                <span className="min-w-0 flex-1 truncate">{item.title}</span>
                {item.meta}
                {done.includes(item.id) && (
                  <span className="inline-flex shrink-0 items-center gap-1 text-[11px] font-semibold text-primary">
                    <Check size={12} weight="bold" /> done
                  </span>
                )}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function Row({
  title,
  muted,
  done,
  meta,
}: {
  title: string;
  muted?: boolean;
  done?: boolean;
  meta?: ReactNode;
}) {
  return (
    <div className="flex h-[44px] items-center gap-2 px-3.5">
      <span
        className={cn(
          "min-w-0 flex-1 truncate text-sm font-semibold",
          muted ? "text-muted" : "text-foreground",
        )}
      >
        {title}
      </span>
      {meta}
      {done && (
        <span className="inline-flex shrink-0 items-center gap-1 text-[11px] font-semibold text-primary">
          <Check size={12} weight="bold" /> done
        </span>
      )}
    </div>
  );
}
