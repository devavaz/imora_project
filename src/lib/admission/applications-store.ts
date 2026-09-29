"use client";

import { useCallback, useEffect, useSyncExternalStore } from "react";

import { useAuth } from "@/context/AuthContext";
import {
  EMPTY_STATE,
  hasContent,
  MAX_APPLICATIONS,
  nextStatus,
  sanitizeState,
  type Application,
  type ApplicationsState,
  type ChatMessage,
  type TaskKey,
  type TaskStatus,
} from "./applications";

/**
 * The student's applications: localStorage in front, the account behind it.
 *
 * Everything the board reads and writes goes through `useApplications()`.
 * Same `useSyncExternalStore` shape as `useSavedUniversities` and the admission
 * intake: SSR renders the empty state, hydration adopts the stored one, and
 * two open tabs stay in agreement.
 *
 * **Two copies, one rule.** Every write lands in localStorage at once — that
 * is what makes a tick survive a dropped connection — and, for a signed-in
 * student, goes to `/api/admission/applications` a moment later. On sign-in
 * the two are compared by their `at` stamp and the later one wins, the same
 * rule as the lesson notes. A signed-out student keeps a browser-only list,
 * and it moves to their account the first time they sign in.
 *
 * The sync state is module-level, not per hook: `/admission/universities`
 * mounts this hook too, and two instances must not pull or push twice.
 */

const KEY = "imora.admission.applications.v1";
/** Same-tab notification; the native `storage` event only fires cross-tab. */
const EVENT = "imora:admission-applications";

let snapshotRaw: string | null | undefined;
let snapshot: ApplicationsState = EMPTY_STATE;

function rawFromStorage(): string | null {
  try {
    return window.localStorage.getItem(KEY);
  } catch {
    return null;
  }
}

function read(): ApplicationsState {
  const raw = rawFromStorage();
  if (raw !== snapshotRaw) {
    snapshotRaw = raw;
    try {
      snapshot = raw ? sanitizeState(JSON.parse(raw)) : EMPTY_STATE;
    } catch {
      snapshot = EMPTY_STATE;
    }
  }
  return snapshot;
}

function write(next: ApplicationsState, { local = false }: { local?: boolean } = {}) {
  /* A local edit is stamped now; a copy adopted from the account keeps its
     own stamp, or it would read as newer than itself on the next compare. */
  if (!local) next = { ...next, at: new Date().toISOString() };
  const raw = JSON.stringify(next);
  snapshot = next;
  snapshotRaw = raw;
  try {
    window.localStorage.setItem(KEY, raw);
  } catch {
    /* private mode — this tab still renders from the snapshot */
  }
  window.dispatchEvent(new Event(EVENT));
  if (!local) schedulePush();
}

function update(fn: (s: ApplicationsState) => ApplicationsState) {
  write(fn(read()));
}

function subscribe(notify: () => void) {
  window.addEventListener("storage", notify);
  window.addEventListener(EVENT, notify);
  return () => {
    window.removeEventListener("storage", notify);
    window.removeEventListener(EVENT, notify);
  };
}

const serverSnapshot = () => EMPTY_STATE;

/* ── Account copy ──────────────────────────────────────────────────────── */

const API = "/api/admission/applications";
/** Long enough to fold a burst of ticks into one request. */
const PUSH_DELAY_MS = 800;

/** The signed-in account the pushes go to, or null for a browser-only list. */
let syncUid: string | null = null;
let pushTimer: ReturnType<typeof setTimeout> | null = null;

/* True while the account copy for a newly signed-in student is on its way:
   the board holds its skeleton rather than flash the onboarding at a student
   whose list is about to arrive. */
const SYNC_EVENT = "imora:admission-applications-sync";
let syncing = false;
function setSyncing(next: boolean) {
  if (syncing === next) return;
  syncing = next;
  window.dispatchEvent(new Event(SYNC_EVENT));
}
function subscribeSyncing(notify: () => void) {
  window.addEventListener(SYNC_EVENT, notify);
  return () => window.removeEventListener(SYNC_EVENT, notify);
}

function push(keepalive = false) {
  if (pushTimer) clearTimeout(pushTimer);
  pushTimer = null;
  if (!syncUid) return;
  void fetch(API, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    credentials: "same-origin",
    keepalive,
    body: JSON.stringify({ state: read() }),
  }).catch(() => {
    /* offline — the browser copy has it, and the next edit or sign-in retries */
  });
}

function schedulePush() {
  if (!syncUid) return;
  if (pushTimer) clearTimeout(pushTimer);
  pushTimer = setTimeout(push, PUSH_DELAY_MS);
}

/* A pending push must not die with the tab. `keepalive` lets it outlive it. */
function flushOnHide() {
  if (pushTimer) push(true);
}

async function pull(uid: string) {
  setSyncing(true);
  try {
    const res = await fetch(API, { credentials: "same-origin" });
    if (!res.ok || syncUid !== uid) return;
    const json = (await res.json()) as { state?: unknown };
    const remote = json.state ? sanitizeState(json.state) : null;
    const local = read();
    if (remote && (remote.at ?? "") > (local.at ?? "")) {
      write(remote, { local: true });
    } else if (hasContent(local) && local.at !== remote?.at) {
      /* The account has never seen this list, or holds an older one. */
      push();
    }
  } catch {
    /* offline — keep the browser copy on screen */
  } finally {
    if (syncUid === uid) setSyncing(false);
  }
}

/**
 * Point the store at the signed-in account. Called from every hook instance;
 * only a change of account does anything.
 */
function useAccountSync() {
  const { user, loading, sessionSyncing } = useAuth();
  const uid = !loading && !sessionSyncing ? (user?.uid ?? null) : undefined;

  useEffect(() => {
    if (uid === undefined || uid === syncUid) return;
    syncUid = uid;
    if (uid) void pull(uid);
    else setSyncing(false);
  }, [uid]);

  useEffect(() => {
    window.addEventListener("pagehide", flushOnHide);
    return () => window.removeEventListener("pagehide", flushOnHide);
  }, []);

  /* Until auth has settled, a signed-in student's list may still be coming. */
  return uid === undefined;
}

function uid(): string {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

export type AddResult = "added" | "exists" | "full";

export interface Removed {
  app: Application;
  index: number;
  messages: ChatMessage[];
}

export function useApplications() {
  const state = useSyncExternalStore(subscribe, read, serverSnapshot);
  const authPending = useAccountSync();
  const pulling = useSyncExternalStore(subscribeSyncing, () => syncing, () => false);

  const add = useCallback((id: string): AddResult => {
    const s = read();
    if (s.apps.some((a) => a.id === id)) return "exists";
    if (s.apps.length >= MAX_APPLICATIONS) return "full";
    write({ ...s, apps: [...s.apps, { id, addedAt: new Date().toISOString(), tasks: {} }] });
    return "added";
  }, []);

  /**
   * Remove an application and hand back everything needed to undo it — the
   * application, where it sat, and its mentor thread.
   */
  const remove = useCallback((id: string): Removed | null => {
    const s = read();
    const index = s.apps.findIndex((a) => a.id === id);
    if (index < 0) return null;
    const removed = {
      app: s.apps[index],
      index,
      messages: s.messages.filter((m) => m.thread === id),
    };
    write({
      ...s,
      apps: s.apps.filter((a) => a.id !== id),
      messages: s.messages.filter((m) => m.thread !== id),
    });
    return removed;
  }, []);

  /** Put a removed application back where it was, unless the list filled up since. */
  const restore = useCallback((r: Removed) => {
    update((s) => {
      if (s.apps.some((a) => a.id === r.app.id) || s.apps.length >= MAX_APPLICATIONS) return s;
      const apps = [...s.apps];
      apps.splice(Math.min(r.index, apps.length), 0, r.app);
      return { ...s, apps, messages: [...s.messages, ...r.messages] };
    });
  }, []);

  const move = useCallback((id: string, delta: -1 | 1) => {
    update((s) => {
      const i = s.apps.findIndex((a) => a.id === id);
      const j = i + delta;
      if (i < 0 || j < 0 || j >= s.apps.length) return s;
      const apps = [...s.apps];
      [apps[i], apps[j]] = [apps[j], apps[i]];
      return { ...s, apps };
    });
  }, []);

  /** Move `id` to the slot `toId` currently holds — the drag-and-drop path. */
  const moveTo = useCallback((id: string, toId: string) => {
    update((s) => {
      const from = s.apps.findIndex((a) => a.id === id);
      const to = s.apps.findIndex((a) => a.id === toId);
      if (from < 0 || to < 0 || from === to) return s;
      const apps = [...s.apps];
      const [item] = apps.splice(from, 1);
      apps.splice(to, 0, item);
      return { ...s, apps };
    });
  }, []);

  const setTask = useCallback((id: string, key: TaskKey, status?: TaskStatus) => {
    update((s) => ({
      ...s,
      apps: s.apps.map((a) =>
        a.id === id
          ? { ...a, tasks: { ...a.tasks, [key]: status ?? nextStatus(a.tasks[key] ?? "todo") } }
          : a,
      ),
    }));
  }, []);

  const setBand = useCallback((band: number | null) => {
    update((s) => ({ ...s, band }));
  }, []);

  const postMessage = useCallback((msg: Omit<ChatMessage, "id" | "at">) => {
    update((s) => ({
      ...s,
      messages: [...s.messages, { ...msg, id: uid(), at: new Date().toISOString() }],
    }));
  }, []);

  return {
    state,
    /** True while the account copy may still replace what is on screen. */
    syncing: authPending || pulling,
    add,
    remove,
    restore,
    move,
    moveTo,
    setTask,
    setBand,
    postMessage,
  };
}

export type ApplicationsApi = ReturnType<typeof useApplications>;
