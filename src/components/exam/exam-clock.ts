"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";

/**
 * An exam countdown held OUTSIDE React state.
 *
 * Why: the exam clock ticks 3,600 times over a full Reading paper. When the
 * remaining seconds lived in the exam component's `useState`, every tick
 * re-rendered that component — and with it the passage pane and all 40
 * questions (`cd-questions.tsx` is ~1,400 lines). That is ~3,600 full-tree
 * renders per paper, on top of one per keystroke.
 *
 * Instead the seconds live in a ref with a subscriber set. Only components that
 * actually *display* the time call `useExamClockSeconds` and re-render each
 * second; the exam body never does. Because the exam component stops
 * re-rendering, the element it passes as `children` keeps the same reference,
 * so React bails out of reconciling the whole question subtree.
 *
 * The countdown is derived from a wall-clock DEADLINE, never by decrementing a
 * counter. Browsers throttle timers in a hidden tab to roughly one call per
 * minute, so `seconds -= 1` per interval handed a test taker back every minute
 * they spent in another tab — and `onExpire` never fired at all if the paper
 * ran out while hidden. Reading the wall clock on every tick also removes the
 * drift that accumulates over 3,600 imprecise intervals.
 *
 * The countdown itself is a plain object (`createExamCountdown`) that takes
 * `now` as an argument: the React layer below is only wiring, and the timing
 * rules are unit-tested in `exam-clock.test.ts` without a DOM.
 */
export type ExamClock = {
  subscribe: (onChange: () => void) => () => void;
  /** Current seconds remaining. Safe to read during render — it never tears,
   *  because ticks are driven by an interval, not by concurrent React work. */
  get: () => number;
  /** Jump the countdown to a restored value (a resumed draft). Storage is read
   *  after mount, so the starting value cannot be a hook argument. */
  restore: (secondsLeft: number) => void;
};

export type ExamCountdownHandlers = {
  /** Fired once, when the countdown first reaches 0. */
  onExpire?: () => void;
  /** Fired whenever the displayed second changes. A throttled or hidden tab
   *  can skip values, so treat this as "at most this many seconds are left"
   *  (`<=`), never as an exact-match trigger. */
  onTick?: (secondsLeft: number) => void;
};

export type ExamCountdown = ExamClock & {
  /** Rebuild the deadline from the remaining seconds and start counting. */
  resume: (now: number) => void;
  /** Freeze. `get()` keeps returning the seconds left at this moment. */
  pause: () => void;
  /** Recompute the remaining seconds from the deadline. No-op while paused. */
  sync: (now: number) => void;
  /** Jump to a new duration — a different paper, or a restored draft. */
  reset: (seconds: number, now: number, paused: boolean) => void;
  setHandlers: (handlers: ExamCountdownHandlers) => void;
};

export function createExamCountdown(
  initialSeconds: number,
  handlers: ExamCountdownHandlers = {},
): ExamCountdown {
  let seconds = Math.max(0, Math.floor(initialSeconds));
  /** Epoch ms at which the countdown hits zero. Null while paused. */
  let deadline: number | null = null;
  let expired = seconds <= 0;
  let live = handlers;
  const listeners = new Set<() => void>();

  const emit = (next: number) => {
    if (next === seconds) return;
    seconds = next;
    for (const fn of listeners) fn();
    live.onTick?.(next);
    if (next === 0 && !expired) {
      expired = true;
      live.onExpire?.();
    }
  };

  const reset = (next: number, now: number, paused: boolean) => {
    seconds = Math.max(0, Math.floor(next));
    expired = seconds <= 0;
    deadline = paused ? null : now + seconds * 1000;
    for (const fn of listeners) fn();
  };

  return {
    subscribe(onChange) {
      listeners.add(onChange);
      return () => listeners.delete(onChange);
    },
    get: () => seconds,
    setHandlers(next) {
      live = next;
    },
    resume(now) {
      deadline = now + seconds * 1000;
    },
    pause() {
      deadline = null;
    },
    sync(now) {
      if (deadline === null) return;
      emit(Math.max(0, Math.ceil((deadline - now) / 1000)));
    },
    reset,
    // The core takes `now` as an argument so its rules can be tested without a
    // fake timer; `restore` is the convenience the React layer hands to callers.
    restore: (next) => reset(next, Date.now(), deadline === null),
  };
}

type Options = {
  /** Starting seconds. Changing this resets the clock. */
  total: number;
  /** Freeze the countdown (pause overlay, submitting, already submitted). */
  paused?: boolean;
  /** Seconds remaining at mount — a resumed draft, not a fresh paper. Read
   *  once; later changes are ignored so a restore cannot rewind a live clock. */
  startFrom?: number;
  onExpire?: () => void;
  onTick?: (secondsLeft: number) => void;
};

export function useExamClock({
  total,
  paused,
  startFrom,
  onExpire,
  onTick,
}: Options): ExamClock {
  const start =
    typeof startFrom === "number" ? Math.max(0, Math.min(total, startFrom)) : total;
  // A lazy state initialiser, not a memo: this must run exactly once, and
  // `useMemo` is free to discard and recompute.
  const [countdown] = useState(() => createExamCountdown(start));

  // Keep callbacks off the effect deps so an inline arrow prop doesn't restart
  // the interval — restarting would drop the partial second in flight.
  const pausedRef = useRef(paused);
  useEffect(() => {
    countdown.setHandlers({ onExpire, onTick });
    pausedRef.current = paused;
  });

  // A new total means a different paper (or a restricted single-passage run).
  // `startFrom` is deliberately not a dependency: it is a restore value read
  // once, and re-running on a later change would rewind a running clock.
  const firstTotal = useRef(total);
  useEffect(() => {
    if (total === firstTotal.current) return;
    countdown.reset(total, Date.now(), !!pausedRef.current);
  }, [countdown, total]);

  useEffect(() => {
    if (paused) {
      countdown.pause();
      return;
    }
    countdown.resume(Date.now());
    const tick = () => countdown.sync(Date.now());
    const id = setInterval(tick, 1000);
    // A hidden tab gets its interval throttled to ~1/min, so catch up the
    // moment it comes back rather than waiting for the next throttled call.
    const onVisible = () => {
      if (document.visibilityState === "visible") tick();
    };
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("focus", tick);
    return () => {
      clearInterval(id);
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("focus", tick);
      countdown.pause();
    };
  }, [countdown, paused]);

  return countdown;
}

/**
 * Subscribe a component to the clock. Only call this in leaves that render the
 * time — anything that calls it re-renders once per second.
 */
export function useExamClockSeconds(clock: ExamClock | undefined): number | undefined {
  const subscribe = useCallback(
    (onChange: () => void) => clock?.subscribe(onChange) ?? (() => {}),
    [clock],
  );
  const get = useCallback(() => clock?.get(), [clock]);
  return useSyncExternalStore(subscribe, get, get);
}
