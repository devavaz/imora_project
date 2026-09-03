"use client";

// Animates a "+N XP" badge from a source element to the XP stat pill in the
// header. On arrival the target pill pulses. The motion is a natural arc
// (quadratic-bezier via CSS offset-path, falling back to a straight lerp).
//
// Usage: render <XpFlyIn /> once somewhere high in the tree. Call `flyXp()`
// imperatively to launch. It needs refs to the source and target elements.

import { useCallback, useRef, useState } from "react";

import { toast } from "@/lib/toast";

export interface FlyXpPayload {
  amount: number;
  sourceRect: DOMRect;
  targetRect: DOMRect;
  onArrive?: () => void;
}

type FlyingItem = FlyXpPayload & { id: number; phase: "fly" | "done" };

let idCounter = 0;
const FLIGHT_MS = 620;

export default function XpFlyIn() {
  const [items, setItems] = useState<FlyingItem[]>([]);
  const itemsRef = useRef(items);
  itemsRef.current = items;

  const launch = useCallback((p: FlyXpPayload) => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      p.onArrive?.();
      return;
    }
    const id = ++idCounter;
    setItems((prev) => [...prev, { ...p, id, phase: "fly" }]);
    setTimeout(() => {
      p.onArrive?.();
      setItems((prev) => prev.filter((x) => x.id !== id));
    }, FLIGHT_MS);
  }, []);

  // Expose launch imperatively via a global — avoids prop-drilling through the
  // whole page tree. Consumers call `flyXp(...)` from anywhere.
  if (typeof window !== "undefined") {
    (window as unknown as Record<string, unknown>).__flyXp = launch;
  }

  return (
    <div className="pointer-events-none fixed inset-0 z-[250]" aria-hidden>
      {items.map((item) => {
        const sx = item.sourceRect.left + item.sourceRect.width / 2;
        const sy = item.sourceRect.top + item.sourceRect.height / 2;
        const tx = item.targetRect.left + item.targetRect.width / 2;
        const ty = item.targetRect.top + item.targetRect.height / 2;
        const dx = tx - sx;
        const dy = ty - sy;

        return (
          <span
            key={item.id}
            className="absolute rounded-full bg-amber-400 px-2.5 py-1 text-xs font-black text-white shadow-lg shadow-amber-400/30"
            style={{
              left: sx,
              top: sy,
              transform: "translate(-50%, -50%) scale(1)",
              animation: `xp-fly ${FLIGHT_MS}ms cubic-bezier(0.22, 1, 0.36, 1) forwards`,
              // Pass flight vector as CSS vars for the keyframe.
              ["--fly-dx" as string]: `${dx}px`,
              ["--fly-dy" as string]: `${dy}px`,
            }}
          >
            +{item.amount} XP
          </span>
        );
      })}
    </div>
  );
}

/**
 * Call from anywhere after the component has mounted to launch a flying XP badge.
 * If the component isn't mounted yet (SSR / initial load), it's a no-op.
 */
export function flyXp(payload: FlyXpPayload): void {
  const fn = (typeof window !== "undefined" && (window as unknown as Record<string, unknown>).__flyXp) as
    | ((p: FlyXpPayload) => void)
    | undefined;
  fn?.(payload);
}

/** A short squash-and-pop on whatever the learner just clicked. */
const CLICK_POP: Keyframe[] = [
  { transform: "scale(1)" },
  { transform: "scale(0.94)", offset: 0.2 },
  { transform: "scale(1.06)", offset: 0.55 },
  { transform: "scale(1)" },
];

const PILL_POP: Keyframe[] = [
  { transform: "scale(1)" },
  { transform: "scale(1.18)" },
  { transform: "scale(0.96)" },
  { transform: "scale(1)" },
];

/**
 * Same motion as the home "Claim today's reward" button: a +XP badge arcs
 * from `source` into `#xp-pill`, then the pill pops. Returns false if the
 * pill isn't on the page (caller should fall back).
 */
export function flyXpToPill(amount: number, source: Element, onArrive?: () => void): boolean {
  const target = document.getElementById("xp-pill");
  const launch = (typeof window !== "undefined" && (window as unknown as Record<string, unknown>).__flyXp) as
    | ((p: FlyXpPayload) => void)
    | undefined;
  if (!target || !launch) return false;
  launch({
    amount,
    sourceRect: source.getBoundingClientRect(),
    targetRect: target.getBoundingClientRect(),
    onArrive: () => {
      target.animate(PILL_POP, { duration: 400, easing: "ease-out" });
      onArrive?.();
    },
  });
  return true;
}

/** True when the learner has asked the OS for less motion. */
function reducedMotion(): boolean {
  return (
    typeof window !== "undefined" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );
}

/** The press feedback on its own — a click that earns nothing still lands. */
export function pulse(el: HTMLElement): void {
  if (reducedMotion()) return;
  el.animate(CLICK_POP, { duration: 320, easing: "cubic-bezier(0.22, 1, 0.36, 1)" });
}

/**
 * The reward animation for a click that earns XP.
 *
 * One call, every lesson surface, whatever chrome the page happens to have:
 * the clicked element pops, and a "+N XP" badge arcs into the header pill when
 * the page carries one (`#xp-pill`). Boards with no pill — `/grammar`, The
 * Road — get the toast pill instead, which is where the app already shows XP
 * that has nowhere to land.
 *
 * `onDone` always fires exactly once, including under reduced motion, so a
 * caller can navigate on it.
 */
export function celebrateXp(
  amount: number,
  source: Element | null,
  opts: { label?: string; onDone?: () => void } = {},
): void {
  const { label = "", onDone } = opts;
  if (source instanceof HTMLElement) pulse(source);

  let settled = false;
  const finish = () => {
    if (settled) return;
    settled = true;
    onDone?.();
  };

  if (source && flyXpToPill(amount, source, finish)) return;

  toast.xp(amount, label);
  // Match the flight so the two paths hand over at the same moment.
  window.setTimeout(finish, reducedMotion() ? 0 : FLIGHT_MS);
}
