"use client";

import { useCallback, useEffect, useMemo, useRef, useSyncExternalStore } from "react";

/**
 * Crash recovery for a paper in progress.
 *
 * A full Reading paper is an hour of work held entirely in React state. A
 * refresh, an out-of-memory tab kill, an accidental back-swipe on a phone or a
 * flat battery lost all forty answers with nothing to go back to — the notes
 * pad persisted, the answers did not.
 *
 * The caller hands over a `collect` function rather than a value, because a
 * draft is written at moments the caller does not control (a `pagehide`, the
 * idle heartbeat) and the seconds left on the clock must be read *then*, not
 * whenever the last answer happened to change.
 *
 * Nothing is restored implicitly: `restored` is handed back for the caller to
 * offer, so a stale draft never silently overwrites a fresh sitting.
 *
 * Deliberately NOT used for Listening. The recording plays once and its
 * position cannot be recovered, so restoring answers without the audio would
 * leave a test taker stranded mid-section — starting over is the honest option.
 */

const PREFIX = "imora:exam-draft:";
const VERSION = 1;
/** A day-old draft is a different sitting. Past that we start clean. */
const MAX_AGE_MS = 24 * 60 * 60 * 1000;
/** Trailing throttle on answer-driven writes. */
const THROTTLE_MS = 1000;
/** Idle re-write, so `secondsLeft` stays honest during a long think. */
const HEARTBEAT_MS = 15_000;

export type ExamDraftMeta = {
  /** Seconds left on the clock when the draft was written. */
  secondsLeft: number;
  /** Epoch ms of the write, used to age drafts out and to label the prompt. */
  savedAt: number;
};

export type ExamDraft<T> = T & ExamDraftMeta;

type StoredDraft<T> = ExamDraft<T> & { v: number };

/**
 * Parsed drafts, cached by key so `getSnapshot` below returns a stable
 * reference — `useSyncExternalStore` re-reads on every render and would loop
 * forever on a freshly parsed object.
 */
const parsed = new Map<string, unknown>();

function readCached<T>(key: string): ExamDraft<T> | null {
  if (!parsed.has(key)) parsed.set(key, read<T>(key));
  return parsed.get(key) as ExamDraft<T> | null;
}

/** No draft ever changes underneath us, so there is nothing to subscribe to. */
const subscribeNever = () => () => {};

function read<T>(key: string): ExamDraft<T> | null {
  try {
    const raw = window.localStorage.getItem(PREFIX + key);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as StoredDraft<T>;
    if (!parsed || parsed.v !== VERSION) return null;
    if (typeof parsed.savedAt !== "number" || typeof parsed.secondsLeft !== "number") {
      return null;
    }
    if (Date.now() - parsed.savedAt > MAX_AGE_MS) {
      window.localStorage.removeItem(PREFIX + key);
      return null;
    }
    return parsed;
  } catch {
    // Private mode, quota, or a hand-edited value — treat as no draft.
    return null;
  }
}

export type UseExamDraftResult<T> = {
  /**
   * The draft found at mount, or null when there is none.
   *
   * Read through `useSyncExternalStore` with a null server snapshot: these exam
   * components are server-rendered, so touching storage during the first client
   * render would not match the server's markup. React hands over the real value
   * on the render after hydration.
   */
  restored: ExamDraft<T> | null;
  /** Schedule a throttled write. Safe to call on every keystroke. */
  save: () => void;
  /** Drop the draft — call once the paper has been submitted. */
  clear: () => void;
};

export function useExamDraft<T extends object>(
  /** Storage key for this paper. `null` disables persistence entirely (mocks). */
  key: string | null,
  /** Snapshot of everything worth restoring. Return null to skip the write. */
  collect: () => (T & { secondsLeft: number }) | null,
): UseExamDraftResult<T> {
  const restored = useSyncExternalStore(
    subscribeNever,
    () => (key ? readCached<T>(key) : null),
    () => null,
  );

  const collectRef = useRef(collect);
  useEffect(() => {
    collectRef.current = collect;
  });

  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const cleared = useRef(false);

  const write = useCallback(() => {
    if (timer.current) {
      clearTimeout(timer.current);
      timer.current = null;
    }
    if (!key || cleared.current) return;
    const data = collectRef.current();
    if (!data) return;
    try {
      const payload: StoredDraft<T> = {
        ...(data as unknown as T),
        secondsLeft: data.secondsLeft,
        savedAt: Date.now(),
        v: VERSION,
      };
      window.localStorage.setItem(PREFIX + key, JSON.stringify(payload));
    } catch {
      // Quota or private mode — the paper carries on, just without recovery.
    }
  }, [key]);

  // `pagehide` covers the reload, the tab close and the iOS back-swipe, none of
  // which `beforeunload` fires for on Safari.
  useEffect(() => {
    if (!key) return;
    const onHide = () => write();
    const onVisibility = () => {
      if (document.visibilityState === "hidden") write();
    };
    const beat = setInterval(write, HEARTBEAT_MS);
    window.addEventListener("pagehide", onHide);
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      clearInterval(beat);
      window.removeEventListener("pagehide", onHide);
      document.removeEventListener("visibilitychange", onVisibility);
      write();
    };
  }, [key, write]);

  const save = useCallback(() => {
    if (!key || cleared.current || timer.current) return;
    timer.current = setTimeout(() => {
      timer.current = null;
      write();
    }, THROTTLE_MS);
  }, [key, write]);

  const clear = useCallback(() => {
    cleared.current = true;
    if (timer.current) {
      clearTimeout(timer.current);
      timer.current = null;
    }
    if (!key) return;
    // Drop the parsed copy too, or a remount inside the same page session
    // would offer back a draft the test taker has already discarded.
    parsed.delete(key);
    try {
      window.localStorage.removeItem(PREFIX + key);
    } catch {
      // nothing to do
    }
  }, [key]);

  // Memoised: a fresh object here re-runs every caller effect that lists the
  // draft as a dependency, on every render. That reopened the results dialog
  // the moment it was closed.
  return useMemo(
    () => ({ restored, save, clear }),
    [restored, save, clear],
  );
}

/**
 * Browser "leave site?" prompt while a paper is live.
 *
 * The draft above makes a reload survivable, but a mistyped URL or a closed tab
 * still ends the sitting, and the clock does not stop for it. Chrome only
 * honours this after the page has seen a user gesture, which any exam has.
 */
export function useUnloadGuard(active: boolean) {
  useEffect(() => {
    if (!active) return;
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      // Legacy browsers need a returnValue for the prompt to show at all. The
      // string is ignored — every current browser uses its own wording.
      e.returnValue = "";
      return "";
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, [active]);
}

/** "3 minutes ago" — labels the resume prompt. */
export function describeSavedAt(savedAt: number, now = Date.now()): string {
  const mins = Math.round((now - savedAt) / 60000);
  if (mins < 1) return "a moment ago";
  if (mins === 1) return "1 minute ago";
  if (mins < 60) return `${mins} minutes ago`;
  const hours = Math.round(mins / 60);
  return hours === 1 ? "1 hour ago" : `${hours} hours ago`;
}
