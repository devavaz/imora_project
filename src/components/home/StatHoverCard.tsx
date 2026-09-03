"use client";

import {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { createPortal } from "react-dom";

const CARD_WIDTH = 288;
/** Enough travel to cross the 8px gap to the card without it closing. */
const CLOSE_DELAY = 140;
/** Long enough that sweeping the cursor across the rail opens nothing. */
const OPEN_DELAY = 90;

export type StatCardMode = "closed" | "hover" | "pinned";

/**
 * A stat in the dashboard header, with its detail card on hover.
 *
 * This replaces a click-to-open modal. A modal is the wrong instrument for
 * "what is this number": it takes the whole screen, needs a deliberate
 * dismissal, and puts a page transition between a reader and a one-line
 * answer. Four of them behind four adjacent numbers made the header feel
 * like a menu of pages rather than a readout.
 *
 * Three ways in, because hover is not available to everyone:
 * - **hover** opens after a beat, so dragging the cursor across the rail on
 *   the way somewhere else does not flash four cards;
 * - **click** pins, so a card survives the pointer leaving — which is the
 *   only way a touch device can open one at all, and the only way a reader
 *   can move the cursor onto the card to select text in it;
 * - **focus** opens it for the keyboard, and Escape closes and hands focus
 *   back to the trigger.
 *
 * Only one card is open at a time; the rail owns that, not the cards.
 *
 * Positioning is `fixed` and portalled to `document.body`. The header rail is
 * a rounded `pane` that clips, and the dashboard has stacking contexts above
 * it — an in-flow card would be cropped to the pill.
 */
export default function StatHoverCard({
  id,
  label,
  openId,
  openMode,
  onOpen,
  onClose,
  children,
  card,
  pillId,
}: {
  /** Identity within the rail. */
  id: string;
  /** Accessible name for the trigger — the card is a description of it. */
  label: string;
  openId: string | null;
  /**
   * How the open card was opened. Held by the rail rather than each card:
   * as local state it would need an effect to clear itself when a sibling
   * took over, and "was I pinned" is derived from "which card is open and
   * how", not a second source of truth that can disagree with it.
   */
  openMode: StatCardMode;
  onOpen: (id: string, mode: StatCardMode) => void;
  /**
   * "Close, if I am still the open one." The id matters: sweeping from one
   * pill to the next arms this card's close (140ms) and the neighbour's open
   * (90ms) at the same instant, so the neighbour opens and then *this* card's
   * timer fires 50ms later. A plain `close()` would shut the card that just
   * opened. The rail resolves it against current state, which is the only
   * place that can be certain.
   */
  onClose: (id: string) => void;
  /** The pill's own contents (icon + number). */
  children: React.ReactNode;
  /** The detail card. Rendered only while open, so its charts cost nothing. */
  card: React.ReactNode;
  /** DOM id for the pill itself — `#xp-pill` is the XP fly-in's landing pad. */
  pillId?: string;
}) {
  const cardId = useId();
  const triggerRef = useRef<HTMLButtonElement>(null);
  const cardRef = useRef<HTMLDivElement>(null);
  const openTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const closeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [pos, setPos] = useState<{ top: number; left: number } | null>(null);

  const open = openId === id;
  const pinned = open && openMode === "pinned";

  const clearTimers = useCallback(() => {
    if (openTimer.current) clearTimeout(openTimer.current);
    if (closeTimer.current) clearTimeout(closeTimer.current);
    openTimer.current = null;
    closeTimer.current = null;
  }, []);

  const close = useCallback(
    (restoreFocus: boolean) => {
      clearTimers();
      onClose(id);
      if (restoreFocus) triggerRef.current?.focus();
    },
    [clearTimers, onClose, id],
  );

  const openAfterDelay = useCallback(() => {
    clearTimers();
    openTimer.current = setTimeout(() => onOpen(id, "hover"), OPEN_DELAY);
  }, [clearTimers, onOpen, id]);

  const closeAfterDelay = useCallback(() => {
    if (pinned) return;
    clearTimers();
    closeTimer.current = setTimeout(() => onClose(id), CLOSE_DELAY);
  }, [pinned, clearTimers, onClose, id]);

  // Measured before paint so the card never shows at the wrong coordinates.
  // `pos === null` keeps the very first open hidden until it has real ones;
  // afterwards a stale pos is harmless, because this runs before the browser
  // paints the reopened card and overwrites it.
  useLayoutEffect(() => {
    if (!open) return;
    const place = () => {
      const r = triggerRef.current?.getBoundingClientRect();
      if (!r) return;
      // Centre under the pill, then clamp inside the viewport — the rail sits
      // hard against the right edge on a laptop, so an uncorrected centre
      // puts half the card off-screen.
      const left = Math.max(
        8,
        Math.min(r.left + r.width / 2 - CARD_WIDTH / 2, window.innerWidth - CARD_WIDTH - 8),
      );
      setPos({ top: r.bottom + 8, left });
    };
    place();
    // Reposition rather than close: a trackpad scroll while reading a card is
    // ordinary, and a card that vanishes on it reads as a bug.
    window.addEventListener("scroll", place, true);
    window.addEventListener("resize", place);
    return () => {
      window.removeEventListener("scroll", place, true);
      window.removeEventListener("resize", place);
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: PointerEvent) => {
      const t = e.target as Node;
      if (!triggerRef.current?.contains(t) && !cardRef.current?.contains(t)) close(false);
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") close(true);
    };
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open, close]);

  useEffect(() => clearTimers, [clearTimers]);

  return (
    <>
      <button
        ref={triggerRef}
        id={pillId}
        type="button"
        aria-label={label}
        aria-expanded={open}
        aria-controls={open ? cardId : undefined}
        onPointerEnter={(e) => {
          // Touch fires pointerenter immediately before click; letting it open
          // here would make the following click read as a toggle-closed.
          if (e.pointerType === "touch") return;
          openAfterDelay();
        }}
        onPointerLeave={(e) => {
          if (e.pointerType === "touch") return;
          closeAfterDelay();
        }}
        onFocus={() => onOpen(id, "hover")}
        onClick={() => {
          if (pinned) {
            close(false);
          } else {
            clearTimers();
            onOpen(id, "pinned");
          }
        }}
        className="flex cursor-pointer items-center gap-1.5 rounded-full px-3 py-1.5 transition-colors hover:bg-surface active:scale-[0.96] max-md:flex-1 max-md:justify-center max-md:gap-1 max-md:px-2"
      >
        {children}
      </button>

      {open &&
        createPortal(
          <div
            ref={cardRef}
            id={cardId}
            role="dialog"
            aria-label={label}
            style={{
              top: pos?.top ?? 0,
              left: pos?.left ?? 0,
              width: CARD_WIDTH,
              visibility: pos ? "visible" : "hidden",
            }}
            onPointerEnter={clearTimers}
            onPointerLeave={closeAfterDelay}
            className="fixed z-[80] origin-top animate-[statCardIn_140ms_ease-out] overflow-hidden rounded-2xl border border-border/70 bg-white shadow-[0_20px_56px_-16px_rgba(15,23,42,0.28)]"
          >
            {card}
          </div>,
          document.body,
        )}
    </>
  );
}
