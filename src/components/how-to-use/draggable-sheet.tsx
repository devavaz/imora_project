"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  animate,
  motion,
  useDragControls,
  useMotionValue,
  useTransform,
  type PanInfo,
} from "motion/react";
import { X } from "@phosphor-icons/react";

/**
 * A bottom sheet the reader can drag between three heights — peek, half and
 * full — instead of a fixed-height modal that only opens and closes.
 *
 * Dragging is confined to the handle: the panel sets `dragListener={false}`
 * and the handle calls `dragControls.start(e)` on pointer-down, so a tap
 * inside the content (a video's own play/seek controls, a button) never
 * starts a drag by accident.
 *
 * The panel's own height never changes — only its `translateY` does — so
 * nothing inside re-measures or re-flows while dragging. `y` is a
 * `useMotionValue`, not React state, for the same reason `useExamClock`
 * keeps the countdown out of state: a value that changes on every drag frame
 * must not be a value that re-renders the tree.
 *
 * Peek is deliberately non-modal: the backdrop drops its pointer-events and
 * fades to nothing there, so a peeking sheet is a mini player the reader can
 * leave running while they keep using the page underneath — not a wall.
 */

const SNAPS = { peek: 0.22, half: 0.5, full: 0.92 } as const;
export type SnapKey = keyof typeof SNAPS;

const SPRING = { type: "spring", stiffness: 380, damping: 38, mass: 0.9 } as const;
/** Fling projection: how far the release velocity carries the sheet before it snaps. */
const VELOCITY_FACTOR = 0.2;

function offsetsFor(vh: number): Record<SnapKey, number> {
  // Offset is the translateY from "full" — 0 means fully expanded, a larger
  // number means more collapsed. Visible height at a snap is always
  // `panelHeight - offset`, which is exactly `snapFraction * vh` by
  // construction, so the header (and a peeking video) always sit in the
  // slice that stays on screen.
  return {
    full: 0,
    half: (SNAPS.full - SNAPS.half) * vh,
    peek: (SNAPS.full - SNAPS.peek) * vh,
  };
}

export interface DraggableSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  initialSnap?: SnapKey;
  title: string;
  closeLabel?: string;
  children: React.ReactNode;
  /** Fires whenever the sheet settles on a new snap point, drag or open. */
  onSnapChange?: (snap: SnapKey) => void;
}

export function DraggableSheet({
  open,
  onOpenChange,
  initialSnap = "half",
  title,
  closeLabel = "Close",
  children,
  onSnapChange,
}: DraggableSheetProps) {
  const y = useMotionValue(0);
  const dragControls = useDragControls();
  const [offsets, setOffsets] = useState(() =>
    offsetsFor(typeof window !== "undefined" ? window.innerHeight : 800),
  );
  // The *settled* snap — updated only once a drag (or the open animation)
  // finishes, so the backdrop's pointer-events never flicker mid-gesture.
  const [snap, setSnap] = useState<SnapKey>(initialSnap);
  const closeBtnRef = useRef<HTMLButtonElement>(null);
  const restoreFocusTo = useRef<Element | null>(null);

  useEffect(() => {
    const measure = () => setOffsets(offsetsFor(window.innerHeight));
    window.addEventListener("resize", measure);
    return () => window.removeEventListener("resize", measure);
  }, []);

  useEffect(() => {
    if (!open) return;
    restoreFocusTo.current = document.activeElement;
    y.set(offsets[initialSnap]);
    setSnap(initialSnap);
    const t = window.setTimeout(() => closeBtnRef.current?.focus(), 50);
    return () => window.clearTimeout(t);
    // Only re-run when the sheet transitions open — dragging must not reset it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onOpenChange(false);
    };
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
      (restoreFocusTo.current as HTMLElement | null)?.focus?.();
    };
  }, [open, onOpenChange]);

  // Body scroll locks only while the backdrop is actually blocking taps
  // (half/full) — a peek leaves the page under it fully usable.
  useEffect(() => {
    if (!open || snap === "peek") return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, [open, snap]);

  const settle = useCallback(
    (target: number, next: SnapKey) => {
      animate(y, target, SPRING);
      setSnap(next);
      onSnapChange?.(next);
    },
    [y, onSnapChange],
  );

  const handleDragEnd = useCallback(
    (_event: MouseEvent | TouchEvent | PointerEvent, info: PanInfo) => {
      const projected = y.get() + info.velocity.y * VELOCITY_FACTOR;
      const nearest = (Object.entries(offsets) as [SnapKey, number][]).reduce((best, cur) =>
        Math.abs(cur[1] - projected) < Math.abs(best[1] - projected) ? cur : best,
      );
      settle(nearest[1], nearest[0]);
    },
    [offsets, y, settle],
  );

  const bgOpacity = useTransform(y, [offsets.full, offsets.half, offsets.peek], [0.5, 0.42, 0]);

  if (!open) return null;

  return (
    <>
      <motion.div
        aria-hidden
        onClick={() => onOpenChange(false)}
        className="fixed inset-0 z-[110]"
        style={{
          opacity: bgOpacity,
          backgroundColor: "#000",
          pointerEvents: snap === "peek" ? "none" : "auto",
        }}
      />
      <motion.div
        role="dialog"
        aria-modal={snap !== "peek"}
        aria-label={title}
        drag="y"
        dragControls={dragControls}
        dragListener={false}
        dragConstraints={{ top: offsets.full, bottom: offsets.peek }}
        dragElastic={0.06}
        onDragEnd={handleDragEnd}
        // A tap anywhere on a peeking sheet expands it — the standard
        // affordance for a preview strip, and the only way to reach a
        // peeking video's controls (hidden at that size; see HowToUseButton).
        onClick={() => snap === "peek" && settle(offsets.half, "half")}
        style={{ y, height: `${SNAPS.full * 100}dvh` }}
        className="fixed inset-x-0 bottom-0 z-[120] mx-auto flex w-full max-w-[520px] flex-col overflow-hidden rounded-t-2xl border-t border-border bg-card shadow-2xl outline-none"
      >
        <div
          onPointerDown={(e) => dragControls.start(e)}
          className="flex shrink-0 cursor-grab touch-none items-center justify-center py-2.5 active:cursor-grabbing"
        >
          <span className="h-1.5 w-10 rounded-full bg-foreground/20" />
        </div>

        <div className="flex shrink-0 items-center justify-between px-4 pb-2">
          <h2 className="text-sm font-semibold tracking-tight text-foreground">{title}</h2>
          <button
            ref={closeBtnRef}
            type="button"
            onClick={() => onOpenChange(false)}
            aria-label={closeLabel}
            className="-mr-1.5 rounded-md p-1.5 text-muted-foreground transition-colors hover:bg-foreground/[0.06] hover:text-foreground"
          >
            <X size={16} weight="bold" />
          </button>
        </div>

        <div className="flex min-h-0 flex-1 flex-col overflow-y-auto px-4 pb-[calc(env(safe-area-inset-bottom)+1rem)]">
          {children}
        </div>
      </motion.div>
    </>
  );
}

export { SNAPS };
