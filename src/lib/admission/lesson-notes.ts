"use client";

import { useCallback, useEffect, useRef, useState } from "react";

/**
 * Per-lesson notes and completion for admission package lessons.
 *
 * Storage is localStorage only — notes are private free text and there is no
 * server surface for them yet, so nothing is sent anywhere. Both maps are
 * keyed `<packageSlug>/<lessonSlug>` and kept in one blob each so a lesson
 * page reads a single entry rather than one key per lesson.
 */

const NOTES_KEY = "imora.admission.notes.v1";
const PROGRESS_KEY = "imora.admission.progress.v1";

/** Same-tab subscribers; the native `storage` event only fires cross-tab. */
const PROGRESS_EVENT = "imora:admission-progress";

/** Guards against a runaway paste filling the origin's storage quota. */
const MAX_NOTE_LENGTH = 20_000;

export function lessonKey(packageSlug: string, lessonSlug: string): string {
  return `${packageSlug}/${lessonSlug}`;
}

function readMap(key: string): Record<string, unknown> {
  if (typeof window === "undefined") return {};
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return {};
    const parsed: unknown = JSON.parse(raw);
    return parsed && typeof parsed === "object" && !Array.isArray(parsed)
      ? (parsed as Record<string, unknown>)
      : {};
  } catch {
    return {}; // corrupt JSON or storage disabled
  }
}

function writeMap(key: string, map: Record<string, unknown>): void {
  try {
    window.localStorage.setItem(key, JSON.stringify(map));
  } catch {
    /* quota or private mode — notes stay in component state for this session */
  }
}

export function readNote(packageSlug: string, lessonSlug: string): string {
  const value = readMap(NOTES_KEY)[lessonKey(packageSlug, lessonSlug)];
  return typeof value === "string" ? value : "";
}

export function writeNote(packageSlug: string, lessonSlug: string, text: string): void {
  const map = readMap(NOTES_KEY);
  const k = lessonKey(packageSlug, lessonSlug);
  if (text.trim()) map[k] = text.slice(0, MAX_NOTE_LENGTH);
  else delete map[k]; // an emptied note is a deleted note, not an empty string
  writeMap(NOTES_KEY, map);
}

export function readProgress(): Record<string, boolean> {
  const map = readMap(PROGRESS_KEY);
  const out: Record<string, boolean> = {};
  for (const [k, v] of Object.entries(map)) if (v === true) out[k] = true;
  return out;
}

export function setLessonDone(packageSlug: string, lessonSlug: string, done: boolean): void {
  const map = readMap(PROGRESS_KEY);
  const k = lessonKey(packageSlug, lessonSlug);
  if (done) map[k] = true;
  else delete map[k];
  writeMap(PROGRESS_KEY, map);
  window.dispatchEvent(new Event(PROGRESS_EVENT));
}

/**
 * Completion map for the whole admission section.
 *
 * Starts empty on the server and on first client render, then fills in from
 * localStorage in an effect — reading during render would make the markup
 * differ from the server's and trip hydration.
 */
export function useAdmissionProgress() {
  const [progress, setProgress] = useState<Record<string, boolean>>({});

  useEffect(() => {
    const sync = () => setProgress(readProgress());
    sync();
    window.addEventListener(PROGRESS_EVENT, sync);
    window.addEventListener("storage", sync);
    return () => {
      window.removeEventListener(PROGRESS_EVENT, sync);
      window.removeEventListener("storage", sync);
    };
  }, []);

  const isDone = useCallback(
    (packageSlug: string, lessonSlug: string) =>
      progress[lessonKey(packageSlug, lessonSlug)] === true,
    [progress],
  );

  const toggleDone = useCallback((packageSlug: string, lessonSlug: string, done: boolean) => {
    setLessonDone(packageSlug, lessonSlug, done);
  }, []);

  return { progress, isDone, toggleDone };
}

export type NoteStatus = "idle" | "saving" | "saved";

/**
 * Debounced autosave for one lesson's note. The textarea stays controlled by
 * `text` so typing is never blocked by a write; the flush lands `DEBOUNCE_MS`
 * after the last keystroke, and on unmount so navigating away can't lose it.
 */
const DEBOUNCE_MS = 600;

export function useLessonNote(packageSlug: string, lessonSlug: string) {
  const [text, setText] = useState("");
  const [status, setStatus] = useState<NoteStatus>("idle");
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pending = useRef<string | null>(null);

  // Pulled from storage in an effect rather than during render: the server has
  // no localStorage, so rendering the stored note on the first client pass
  // would not match the server's empty textarea. Also re-runs when navigating
  // to a sibling lesson, which changes params without remounting.
  useEffect(() => {
    const load = () => {
      setText(readNote(packageSlug, lessonSlug));
      setStatus("idle");
    };
    load();
  }, [packageSlug, lessonSlug]);

  const flush = useCallback(() => {
    if (pending.current === null) return;
    writeNote(packageSlug, lessonSlug, pending.current);
    pending.current = null;
    setStatus("saved");
  }, [packageSlug, lessonSlug]);

  // Flush on unmount / lesson change — the debounce timer would otherwise be
  // cleared with an unsaved keystroke still in `pending`.
  useEffect(() => {
    return () => {
      if (timer.current) clearTimeout(timer.current);
      if (pending.current !== null) writeNote(packageSlug, lessonSlug, pending.current);
      pending.current = null;
    };
  }, [packageSlug, lessonSlug]);

  const update = useCallback(
    (next: string) => {
      setText(next);
      setStatus("saving");
      pending.current = next;
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(flush, DEBOUNCE_MS);
    },
    [flush],
  );

  const clear = useCallback(() => {
    if (timer.current) clearTimeout(timer.current);
    pending.current = null;
    setText("");
    writeNote(packageSlug, lessonSlug, "");
    setStatus("idle");
  }, [packageSlug, lessonSlug]);

  return { text, status, update, clear, maxLength: MAX_NOTE_LENGTH };
}
