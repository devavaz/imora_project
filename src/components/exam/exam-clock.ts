"use client";

import { useCallback, useEffect, useMemo, useRef, useSyncExternalStore } from "react";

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
 */
export type ExamClock = {
  subscribe: (onChange: () => void) => () => void;
  /** Current seconds remaining. Safe to read during render — it never tears,
   *  because ticks are driven by an interval, not by concurrent React work. */
  get: () => number;
};

type Options = {
  /** Starting seconds. Changing this resets the clock. */
  total: number;
  /** Freeze the countdown (pause overlay, submitting, already submitted). */
  paused?: boolean;
  /** Fired once, when the clock first reaches 0. */
  onExpire?: () => void;
  /** Fired after every tick with the new value. Use for threshold warnings. */
  onTick?: (secondsLeft: number) => void;
};

export function useExamClock({ total, paused, onExpire, onTick }: Options): ExamClock {
  const seconds = useRef(total);
  const listeners = useRef(new Set<() => void>());
  const expired = useRef(false);

  // Keep callbacks in refs so the interval effect doesn't restart when an
  // inline arrow prop changes identity — restarting would drop partial seconds.
  const onExpireRef = useRef(onExpire);
  const onTickRef = useRef(onTick);
  useEffect(() => {
    onExpireRef.current = onExpire;
    onTickRef.current = onTick;
  });

  const clock = useMemo<ExamClock>(
    () => ({
      subscribe: (onChange) => {
        listeners.current.add(onChange);
        return () => listeners.current.delete(onChange);
      },
      get: () => seconds.current,
    }),
    [],
  );

  // A new total means a different paper (or a restricted single-passage run).
  useEffect(() => {
    seconds.current = total;
    expired.current = false;
    for (const fn of listeners.current) fn();
  }, [total]);

  useEffect(() => {
    if (paused) return;
    const id = setInterval(() => {
      if (seconds.current <= 0) return;
      seconds.current -= 1;
      for (const fn of listeners.current) fn();
      onTickRef.current?.(seconds.current);
      if (seconds.current === 0 && !expired.current) {
        expired.current = true;
        onExpireRef.current?.();
      }
    }, 1000);
    return () => clearInterval(id);
  }, [paused]);

  return clock;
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
