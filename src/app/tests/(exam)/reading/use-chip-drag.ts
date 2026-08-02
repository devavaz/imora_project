"use client";

/**
 * Pointer-based drag engine for the matching drills.
 *
 * Deliberately hand-rolled rather than reusing @hello-pangea/dnd: that library
 * models reorderable *lists*, while matching needs a reusable palette dropping
 * into fixed slots (and, for `matching_features`, the same chip landing in
 * several slots at once). ~200 lines buys exact control over reuse, swap and
 * edge auto-scroll.
 *
 * Touch behaviour: a chip only starts a touch drag from its grip handle, so
 * flicking anywhere else on a chip still scrolls the panel. Mouse drags start
 * anywhere on the chip. Every drag interaction also has a tap-to-place
 * equivalent, so touch and keyboard users never need to drag at all.
 */

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from "react";

/** Where a dragged chip came from: the palette, or a question slot. */
export type ChipSource = { kind: "pool" } | { kind: "slot"; qNum: number };

/** Where a chip was released: a question slot, the palette (= unassign), or nowhere. */
export type ChipTarget = { kind: "pool" } | { kind: "slot"; qNum: number } | null;

export interface DragState {
  label: string;
  source: ChipSource;
  /** Viewport coords of the pointer. */
  x: number;
  y: number;
  /** Pointer offset inside the chip, so the ghost keeps its grab point. */
  offsetX: number;
  offsetY: number;
  width: number;
  over: ChipTarget;
}

/** Distance (px) the pointer must travel before a mouse press becomes a drag. */
const DRAG_THRESHOLD = 4;
/** Distance (px) from a scroll container edge where auto-scroll kicks in. */
const AUTOSCROLL_EDGE = 76;
const AUTOSCROLL_MAX_SPEED = 14;

/** Marks a droppable question slot; the value is the question number. */
export const SLOT_ATTR = "data-chip-slot";
/** Marks the palette, droppable to send a chip back. */
export const POOL_ATTR = "data-chip-pool";

function isScrollable(el: Element): boolean {
  const style = window.getComputedStyle(el);
  return (
    /(auto|scroll|overlay)/.test(style.overflowY) &&
    el.scrollHeight > el.clientHeight + 1
  );
}

function nearestScrollParent(el: Element | null): Element | null {
  let node = el?.parentElement ?? null;
  while (node) {
    if (isScrollable(node)) return node;
    node = node.parentElement;
  }
  return null;
}

function targetAt(x: number, y: number): ChipTarget {
  const el = document.elementFromPoint(x, y);
  if (!el) return null;
  const slot = el.closest(`[${SLOT_ATTR}]`);
  if (slot) {
    const n = Number(slot.getAttribute(SLOT_ATTR));
    if (Number.isFinite(n)) return { kind: "slot", qNum: n };
  }
  if (el.closest(`[${POOL_ATTR}]`)) return { kind: "pool" };
  return null;
}

export interface UseChipDragOptions {
  /** Called when a chip is released over a valid target. */
  onDrop: (label: string, source: ChipSource, target: ChipTarget) => void;
  /** Called once a press has been promoted to a real drag. */
  onDragStart?: () => void;
  /** Drags are inert once the drill is submitted. */
  disabled?: boolean;
}

export function useChipDrag({ onDrop, onDragStart, disabled }: UseChipDragOptions) {
  const [drag, setDrag] = useState<DragState | null>(null);
  /**
   * True while the click that browsers synthesise after a drag is still
   * pending. Chips read it to tell a real tap (arm the chip) from the tail of a
   * drag they just finished.
   */
  const suppressClickRef = useRef(false);
  // Mirrors `drag` for use inside listeners/rAF without re-subscribing.
  const dragRef = useRef<DragState | null>(null);
  const scrollRef = useRef<Element | null>(null);
  const rafRef = useRef<number | null>(null);
  // Kept in refs so a drag in flight always calls the latest handlers without
  // re-creating `startDrag` (and thus every chip's pointer handler) mid-gesture.
  const onDropRef = useRef(onDrop);
  const onDragStartRef = useRef(onDragStart);
  useEffect(() => {
    onDropRef.current = onDrop;
    onDragStartRef.current = onDragStart;
  });

  const setDragState = useCallback((next: DragState | null) => {
    dragRef.current = next;
    setDrag(next);
  }, []);

  const stopAutoScroll = useCallback(() => {
    if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
    rafRef.current = null;
  }, []);

  /**
   * Scroll the enclosing pane while the pointer hovers near its edges, so a
   * chip can reach rows that were off-screen when the drag started.
   */
  const startAutoScroll = useCallback(() => {
    stopAutoScroll();
    function step() {
      rafRef.current = requestAnimationFrame(step);
      const state = dragRef.current;
      if (!state) return;
      const container = scrollRef.current;
      const rect = container?.getBoundingClientRect();
      const top = rect ? rect.top : 0;
      const bottom = rect ? rect.bottom : window.innerHeight;

      let delta = 0;
      if (state.y < top + AUTOSCROLL_EDGE) {
        delta = -((top + AUTOSCROLL_EDGE - state.y) / AUTOSCROLL_EDGE) * AUTOSCROLL_MAX_SPEED;
      } else if (state.y > bottom - AUTOSCROLL_EDGE) {
        delta = ((state.y - (bottom - AUTOSCROLL_EDGE)) / AUTOSCROLL_EDGE) * AUTOSCROLL_MAX_SPEED;
      }
      if (delta === 0) return;
      if (container) container.scrollTop += delta;
      else window.scrollBy(0, delta);
    }
    rafRef.current = requestAnimationFrame(step);
  }, [stopAutoScroll]);

  useEffect(() => stopAutoScroll, [stopAutoScroll]);

  /**
   * Attach to a chip's `onPointerDown`. `grip` selects the touch-drag handle:
   * touch presses that don't land inside `[data-chip-grip]` are left alone so
   * the panel can still scroll.
   */
  const startDrag = useCallback(
    (e: ReactPointerEvent, label: string, source: ChipSource) => {
      if (disabled) return;
      if (e.button !== undefined && e.button !== 0) return;
      const isTouch = e.pointerType !== "mouse";
      const target = e.target as HTMLElement;
      if (isTouch && !target.closest("[data-chip-grip]")) return;

      const chip = e.currentTarget as HTMLElement;
      const rect = chip.getBoundingClientRect();
      const startX = e.clientX;
      const startY = e.clientY;
      const pointerId = e.pointerId;
      let active = false;

      const begin = (x: number, y: number) => {
        active = true;
        suppressClickRef.current = true;
        scrollRef.current = nearestScrollParent(chip);
        // Stop the drag from painting a text selection across the panel.
        document.body.style.userSelect = "none";
        document.body.style.cursor = "grabbing";
        setDragState({
          label,
          source,
          x,
          y,
          offsetX: startX - rect.left,
          offsetY: startY - rect.top,
          width: rect.width,
          over: targetAt(x, y),
        });
        startAutoScroll();
        onDragStartRef.current?.();
      };

      const move = (ev: PointerEvent) => {
        if (ev.pointerId !== pointerId) return;
        if (!active) {
          if (Math.hypot(ev.clientX - startX, ev.clientY - startY) < DRAG_THRESHOLD) return;
          begin(ev.clientX, ev.clientY);
          return;
        }
        ev.preventDefault();
        const prev = dragRef.current;
        if (!prev) return;
        setDragState({ ...prev, x: ev.clientX, y: ev.clientY, over: targetAt(ev.clientX, ev.clientY) });
      };

      const teardown = () => {
        window.removeEventListener("pointermove", move);
        window.removeEventListener("pointerup", finish);
        window.removeEventListener("pointercancel", cancel);
        stopAutoScroll();
        document.body.style.userSelect = "";
        document.body.style.cursor = "";
        setDragState(null);
      };

      const finish = (ev: PointerEvent) => {
        if (ev.pointerId !== pointerId) return;
        const state = dragRef.current;
        teardown();
        // Let the synthetic click land and be swallowed, then re-arm taps.
        if (active) setTimeout(() => { suppressClickRef.current = false; }, 0);
        if (!active || !state) return;
        // A drag that ends on empty space is a no-op, not an unassign — that
        // would make a slightly-off drop silently wipe an answer.
        if (state.over) onDropRef.current(state.label, state.source, state.over);
      };

      const cancel = (ev: PointerEvent) => {
        if (ev.pointerId !== pointerId) return;
        teardown();
        if (active) setTimeout(() => { suppressClickRef.current = false; }, 0);
      };

      window.addEventListener("pointermove", move, { passive: false });
      window.addEventListener("pointerup", finish);
      window.addEventListener("pointercancel", cancel);

      // Touch drags start from the grip, where scrolling is already disabled
      // via `touch-action: none`, so the press is unambiguously a drag.
      if (isTouch) begin(startX, startY);
    },
    [disabled, setDragState, startAutoScroll, stopAutoScroll],
  );

  return { drag, startDrag, suppressClickRef };
}
