"use client";

/**
 * Text size for a lesson — the control the exam player carries, on the reading
 * surface that needed it next.
 *
 * The steps are the exam's own (`CD_SCALE`) rather than a second set of
 * multipliers: a reader who set A+ on a reading paper and A+ on a lesson should
 * get the same size in both, and two scales drift the moment one is tuned.
 *
 * Device-local, and an external store rather than state seeded in an effect —
 * the same shape as `lib/curriculum/level.ts`, for the same reasons. The lesson
 * is server-rendered, so the server snapshot (the default) and the client
 * snapshot reconcile on hydration without a setState cascade, and two tabs stay
 * in step for free.
 */

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { TextAa } from "@phosphor-icons/react";
import { CD_SCALE, type CdFontScale } from "@/components/exam/cd-exam-shared";

const KEY = "imora:reader:text-size:v1";
const DEFAULT_SIZE: CdFontScale = "base";

const listeners = new Set<() => void>();
/** Fallback when localStorage throws (private mode, blocked storage). */
let memory: CdFontScale | null = null;

function isScale(value: string | null): value is CdFontScale {
  return value === "sm" || value === "base" || value === "lg";
}

function onStorage(event: StorageEvent) {
  if (event.key === null || event.key === KEY) for (const l of listeners) l();
}

function subscribe(onChange: () => void): () => void {
  listeners.add(onChange);
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(onChange);
    if (listeners.size === 0) window.removeEventListener("storage", onStorage);
  };
}

function getSize(): CdFontScale {
  if (memory) return memory;
  try {
    const stored = window.localStorage.getItem(KEY);
    return isScale(stored) ? stored : DEFAULT_SIZE;
  } catch {
    return DEFAULT_SIZE;
  }
}

/** The server renders the default; the client corrects it on hydration. */
function getServerSize(): CdFontScale {
  return DEFAULT_SIZE;
}

export function setReaderSize(size: CdFontScale): void {
  try {
    window.localStorage.setItem(KEY, size);
    memory = null;
  } catch {
    memory = size;
  }
  for (const l of listeners) l();
}

export function useReaderScale(): {
  size: CdFontScale;
  scale: number;
  setSize: (v: CdFontScale) => void;
} {
  const size = useSyncExternalStore(subscribe, getSize, getServerSize);
  const setSize = useCallback((v: CdFontScale) => setReaderSize(v), []);
  return { size, scale: CD_SCALE[size], setSize };
}

const STEPS: Array<{ value: CdFontScale; label: string; px: number }> = [
  { value: "sm", label: "Kichik", px: 11 },
  { value: "base", label: "Oddiy", px: 13 },
  { value: "lg", label: "Katta", px: 16 },
];

export function ReaderScaleControl({
  value,
  onChange,
}: {
  value: CdFontScale;
  onChange: (v: CdFontScale) => void;
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-label="Matn o'lchami"
        title="Matn o'lchami"
        className={`flex h-9 w-9 flex-none items-center justify-center rounded-lg transition-colors hover:bg-surface ${
          open ? "bg-surface text-foreground" : "text-muted"
        }`}
      >
        <TextAa size={18} />
      </button>

      {open && (
        <div className="absolute right-0 top-full z-50 mt-1.5 w-40 rounded-xl border border-border bg-background p-2 shadow-lg">
          <p className="mb-1.5 px-1 text-[11px] font-bold uppercase tracking-wider text-muted">
            Matn o&apos;lchami
          </p>
          <div className="flex items-stretch gap-1">
            {STEPS.map((step) => (
              <button
                key={step.value}
                type="button"
                onClick={() => onChange(step.value)}
                aria-pressed={value === step.value}
                title={step.label}
                className={`flex flex-1 items-center justify-center rounded-lg py-1.5 font-bold leading-none transition-colors ${
                  value === step.value
                    ? "bg-foreground text-background"
                    : "bg-surface text-muted hover:text-foreground"
                }`}
                style={{ fontSize: step.px }}
              >
                A
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
