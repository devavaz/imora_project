"use client";

import { useSyncExternalStore } from "react";
import {
  activeSale,
  countdownParts,
  formatCountdown,
  saleTimeLeftMs,
  type CountdownPart,
  type Sale,
} from "@/lib/sale";

const TICK_MS = 1000;

/* One interval for the whole app, shared by every countdown consumer. It only
   runs while something is subscribed. Snapshots are quantized to the tick so
   repeat reads inside one second are identical (React requires a stable
   snapshot); the server snapshot is 0 so SSR and hydration agree. */
const listeners = new Set<() => void>();
let timer: ReturnType<typeof setInterval> | null = null;

function subscribeToClock(onStoreChange: () => void): () => void {
  listeners.add(onStoreChange);
  timer ??= setInterval(() => {
    for (const listener of listeners) listener();
  }, TICK_MS);

  return () => {
    listeners.delete(onStoreChange);
    if (listeners.size === 0 && timer) {
      clearInterval(timer);
      timer = null;
    }
  };
}

const getClockSnapshot = () => Math.floor(Date.now() / TICK_MS) * TICK_MS;
const getClockServerSnapshot = () => 0;

/**
 * Live sale + ticking countdown text.
 *
 * `sale` is null until after mount (server and client HTML must match) and goes
 * back to null the second the sale expires, so promo UI hides itself without a
 * reload.
 */
export function useSaleCountdown(): {
  sale: Sale | null;
  /** Flat text, e.g. "23h 46m 03s". */
  countdown: string;
  /** Same countdown split into value/unit pairs for styled rendering. */
  parts: CountdownPart[];
  msLeft: number;
  /** 0 on the server / first paint so SSR HTML matches. */
  now: number;
} {
  const now = useSyncExternalStore(
    subscribeToClock,
    getClockSnapshot,
    getClockServerSnapshot,
  );

  const msLeft = now === 0 ? 0 : saleTimeLeftMs(now);

  return {
    sale: now === 0 ? null : activeSale(now),
    countdown: formatCountdown(msLeft),
    parts: countdownParts(msLeft),
    msLeft,
    now,
  };
}
