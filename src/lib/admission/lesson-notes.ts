"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import { useAuth } from "@/context/AuthContext";
import { MAX_NOTE_LENGTH } from "./note-shared";

/**
 * Per-lesson notes and completion for admission package lessons.
 *
 * Both maps are keyed `<packageSlug>/<lessonSlug>` and kept in one blob each so
 * a lesson page reads a single entry rather than one key per lesson.
 *
 * **Notes now have an account copy** (`/api/admission/notes`), with
 * localStorage in front of it. The order matters: the local write is what makes
 * a keystroke survive a closed tab with no network, and the account write is
 * what makes it survive the phone. This module used to say notes were "private
 * to the device, never uploaded" — true, and the reason a student who wrote
 * down a fee, a deadline and a portal login in March had none of it in
 * September if the browser had been cleared in between.
 *
 * Each store stamps its copy with an `at`, and the later stamp wins on load.
 * That is the right rule for a field one person edits from one device at a
 * time, and it degrades honestly: a device that has been offline for a week
 * loses to the phone that has not.
 */

const NOTES_KEY = "imora.admission.notes.v1";
const PROGRESS_KEY = "imora.admission.progress.v1";

/** Same-tab subscribers; the native `storage` event only fires cross-tab. */
const PROGRESS_EVENT = "imora:admission-progress";

export { MAX_NOTE_LENGTH };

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

/** A stored note and when this device last wrote it. */
export interface StoredNote {
  text: string;
  /** ISO stamp, or null for a note written before stamps existed. */
  at: string | null;
}

/**
 * Notes written before the account copy existed are bare strings. They are read
 * as unstamped rather than migrated: an unstamped note loses to any server copy
 * on load, which is the correct answer — the server copy can only exist if it
 * was written later, from a device that already had stamps.
 */
export function readNote(packageSlug: string, lessonSlug: string): StoredNote {
  const value = readMap(NOTES_KEY)[lessonKey(packageSlug, lessonSlug)];
  if (typeof value === "string") return { text: value, at: null };
  if (value && typeof value === "object" && !Array.isArray(value)) {
    const entry = value as Record<string, unknown>;
    return {
      text: typeof entry.text === "string" ? entry.text : "",
      at: typeof entry.at === "string" ? entry.at : null,
    };
  }
  return { text: "", at: null };
}

export function writeNote(
  packageSlug: string,
  lessonSlug: string,
  text: string,
  at: string = new Date().toISOString(),
): void {
  const map = readMap(NOTES_KEY);
  const k = lessonKey(packageSlug, lessonSlug);
  if (text.trim()) map[k] = { text: text.slice(0, MAX_NOTE_LENGTH), at };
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

export type NoteStatus = "idle" | "saving" | "saved" | "local";

/**
 * Debounced autosave for one lesson's note. The textarea stays controlled by
 * `text` so typing is never blocked by a write; the flush lands `DEBOUNCE_MS`
 * after the last keystroke, and on unmount so navigating away can't lose it.
 *
 * Every flush writes localStorage first and the account second. The status the
 * header shows distinguishes the two — "Saqlandi" only once the account has it,
 * "Qurilmada saqlandi" when the request failed or nobody is signed in — because
 * a tick that means "safe" while the note exists on one device is exactly the
 * promise this feature used to break.
 */
const DEBOUNCE_MS = 600;

async function fetchServerNote(
  packageSlug: string,
  lessonSlug: string,
): Promise<StoredNote | null> {
  try {
    const res = await fetch(
      `/api/admission/notes?packageSlug=${encodeURIComponent(packageSlug)}&lessonSlug=${encodeURIComponent(lessonSlug)}`,
      { credentials: "same-origin" },
    );
    if (!res.ok) return null;
    const json = (await res.json()) as { text?: unknown; at?: unknown };
    return {
      text: typeof json.text === "string" ? json.text : "",
      at: typeof json.at === "string" ? json.at : null,
    };
  } catch {
    return null; // offline — the local copy is still the one on screen
  }
}

async function putServerNote(
  packageSlug: string,
  lessonSlug: string,
  text: string,
): Promise<boolean> {
  try {
    const res = await fetch("/api/admission/notes", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      credentials: "same-origin",
      body: JSON.stringify({ packageSlug, lessonSlug, text }),
    });
    return res.ok;
  } catch {
    return false;
  }
}

export function useLessonNote(packageSlug: string, lessonSlug: string) {
  const { user, sessionSyncing } = useAuth();
  const signedIn = !!user && !sessionSyncing;

  const [text, setText] = useState("");
  const [status, setStatus] = useState<NoteStatus>("idle");
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pending = useRef<string | null>(null);
  // Guards the hydrate: a response for the lesson the reader has already left,
  // or one that lands after they have started typing, must not replace what is
  // in the box.
  const edited = useRef(false);

  // Pulled from storage in an effect rather than during render: the server has
  // no localStorage, so rendering the stored note on the first client pass
  // would not match the server's empty textarea. Also re-runs when navigating
  // to a sibling lesson, which changes params without remounting.
  useEffect(() => {
    let live = true;
    edited.current = false;

    // localStorage cannot be read during render (the server has none, and a
    // first client pass that differed from it would trip hydration), so the
    // stored note arrives here — same shape as `useAdmissionProgress` above.
    const local = readNote(packageSlug, lessonSlug);
    const hydrate = () => {
      setText(local.text);
      setStatus("idle");
    };
    hydrate();

    if (!signedIn) return () => { live = false; };

    void (async () => {
      const remote = await fetchServerNote(packageSlug, lessonSlug);
      if (!live || !remote || edited.current) return;

      const remoteWins = (remote.at ?? "") > (local.at ?? "");
      if (remoteWins && remote.text !== local.text) {
        setText(remote.text);
        writeNote(packageSlug, lessonSlug, remote.text, remote.at ?? undefined);
        return;
      }
      // The account has never seen this note, or has an older copy of it —
      // push the device's up so the next phone starts from the right text.
      if (!remoteWins && local.text.trim() && local.text !== remote.text) {
        void putServerNote(packageSlug, lessonSlug, local.text);
      }
    })();

    return () => {
      live = false;
    };
  }, [packageSlug, lessonSlug, signedIn]);

  const flush = useCallback(() => {
    if (pending.current === null) return;
    const next = pending.current;
    pending.current = null;
    writeNote(packageSlug, lessonSlug, next);

    if (!signedIn) {
      setStatus("local");
      return;
    }
    void putServerNote(packageSlug, lessonSlug, next).then((ok) =>
      setStatus(ok ? "saved" : "local"),
    );
  }, [packageSlug, lessonSlug, signedIn]);

  // Flush on unmount / lesson change — the debounce timer would otherwise be
  // cleared with an unsaved keystroke still in `pending`. The account write is
  // fired without awaiting it: the page may be going away, and localStorage has
  // already taken the text either way.
  useEffect(() => {
    return () => {
      if (timer.current) clearTimeout(timer.current);
      if (pending.current !== null) {
        writeNote(packageSlug, lessonSlug, pending.current);
        if (signedIn) void putServerNote(packageSlug, lessonSlug, pending.current);
      }
      pending.current = null;
    };
  }, [packageSlug, lessonSlug, signedIn]);

  const update = useCallback(
    (next: string) => {
      edited.current = true;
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
    edited.current = true;
    setText("");
    writeNote(packageSlug, lessonSlug, "");
    if (signedIn) void putServerNote(packageSlug, lessonSlug, "");
    setStatus("idle");
  }, [packageSlug, lessonSlug, signedIn]);

  return { text, status, update, clear, maxLength: MAX_NOTE_LENGTH, signedIn };
}
