"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import { useAuth } from "@/context/AuthContext";
import { MAX_ESSAY_LENGTH } from "./essay";

/**
 * One motivation letter: localStorage in front, the account behind it.
 *
 * The rule is the lesson notes' rule (`lesson-notes.ts`): every keystroke lands
 * on the device first, so a closed tab or a dropped connection loses nothing,
 * and the account copy follows a moment later. On load the later `at` stamp
 * wins, which is right for a document one person edits from one device at a
 * time. The status distinguishes "saved" (the account has it) from "device"
 * (only this browser does), because a tick that means safe while the text
 * exists on one phone is the promise the notes feature used to break.
 */

const KEY = "imora.admission.essays.v1";
const DEBOUNCE_MS = 700;

type Stored = { text: string; at: string | null };

function readMap(): Record<string, unknown> {
  try {
    const raw = window.localStorage.getItem(KEY);
    const parsed: unknown = raw ? JSON.parse(raw) : {};
    return parsed && typeof parsed === "object" && !Array.isArray(parsed)
      ? (parsed as Record<string, unknown>)
      : {};
  } catch {
    return {};
  }
}

function readLocal(id: string): Stored {
  const v = readMap()[id];
  if (v && typeof v === "object") {
    const o = v as Record<string, unknown>;
    return {
      text: typeof o.text === "string" ? o.text : "",
      at: typeof o.at === "string" ? o.at : null,
    };
  }
  return { text: "", at: null };
}

function writeLocal(id: string, text: string, at: string = new Date().toISOString()): void {
  try {
    const map = readMap();
    if (text.trim()) map[id] = { text: text.slice(0, MAX_ESSAY_LENGTH), at };
    else delete map[id];
    window.localStorage.setItem(KEY, JSON.stringify(map));
  } catch {
    /* quota or private mode — the draft stays in component state this session */
  }
}

async function fetchRemote(id: string): Promise<Stored | null> {
  try {
    const res = await fetch(`/api/admission/essays?id=${encodeURIComponent(id)}`, {
      credentials: "same-origin",
    });
    if (!res.ok) return null;
    const j = (await res.json()) as { text?: unknown; at?: unknown };
    return {
      text: typeof j.text === "string" ? j.text : "",
      at: typeof j.at === "string" ? j.at : null,
    };
  } catch {
    return null;
  }
}

async function putRemote(id: string, text: string): Promise<boolean> {
  try {
    const res = await fetch("/api/admission/essays", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      credentials: "same-origin",
      body: JSON.stringify({ id, text }),
    });
    return res.ok;
  } catch {
    return false;
  }
}

export type EssayStatus = "idle" | "saving" | "saved" | "device";

export function useEssay(id: string) {
  const { user, sessionSyncing } = useAuth();
  const signedIn = !!user && !sessionSyncing;

  const [text, setText] = useState("");
  const [status, setStatus] = useState<EssayStatus>("idle");
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pending = useRef<string | null>(null);
  /* A response that lands after the student has started typing must not
     replace what is in the box. */
  const edited = useRef(false);

  useEffect(() => {
    let live = true;
    edited.current = false;
    /* localStorage cannot be read during render (the server has none), so the
       stored draft arrives here. Wrapped like `useLessonNote`'s hydrate. */
    const local = readLocal(id);
    const hydrate = () => {
      setText(local.text);
      setStatus("idle");
    };
    hydrate();
    if (!signedIn) return () => { live = false; };

    void (async () => {
      const remote = await fetchRemote(id);
      if (!live || !remote || edited.current) return;
      const remoteWins = (remote.at ?? "") > (local.at ?? "");
      if (remoteWins && remote.text !== local.text) {
        setText(remote.text);
        writeLocal(id, remote.text, remote.at ?? undefined);
      } else if (!remoteWins && local.text.trim() && local.text !== remote.text) {
        void putRemote(id, local.text);
      }
    })();

    return () => { live = false; };
  }, [id, signedIn]);

  const flush = useCallback(() => {
    if (pending.current === null) return;
    const next = pending.current;
    pending.current = null;
    writeLocal(id, next);
    if (!signedIn) {
      setStatus("device");
      return;
    }
    void putRemote(id, next).then((ok) => setStatus(ok ? "saved" : "device"));
  }, [id, signedIn]);

  /* Flush on leaving — the debounce timer would otherwise be cleared with an
     unsaved keystroke still pending. The account write is not awaited: the page
     may be going away, and the device already has the text. */
  useEffect(() => {
    return () => {
      if (timer.current) clearTimeout(timer.current);
      if (pending.current !== null) {
        writeLocal(id, pending.current);
        if (signedIn) void putRemote(id, pending.current);
      }
      pending.current = null;
    };
  }, [id, signedIn]);

  const update = useCallback(
    (next: string) => {
      edited.current = true;
      setText(next.slice(0, MAX_ESSAY_LENGTH));
      setStatus("saving");
      pending.current = next.slice(0, MAX_ESSAY_LENGTH);
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(flush, DEBOUNCE_MS);
    },
    [flush],
  );

  return { text, status, update, signedIn };
}
