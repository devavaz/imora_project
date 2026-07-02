"use client";

import { useEffect, useState } from "react";

const KEY = "completed_episodes";

function load(): Set<string> {
  if (typeof window === "undefined") return new Set();
  try {
    const raw = localStorage.getItem(KEY);
    return new Set(raw ? (JSON.parse(raw) as string[]) : []);
  } catch {
    return new Set();
  }
}

export function markDone(id: string) {
  const set = load();
  set.add(id);
  localStorage.setItem(KEY, JSON.stringify([...set]));
  window.dispatchEvent(new CustomEvent("episodes-updated"));
}

export function useCompletedEpisodes(): Set<string> {
  const [done, setDone] = useState<Set<string>>(new Set());

  useEffect(() => {
    setDone(load());
    const handler = () => setDone(load());
    window.addEventListener("episodes-updated", handler);
    return () => window.removeEventListener("episodes-updated", handler);
  }, []);

  return done;
}
