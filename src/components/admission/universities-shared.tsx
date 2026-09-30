"use client";

import { useCallback, useSyncExternalStore } from "react";
import { Bookmark } from "@phosphor-icons/react";

import { cn } from "@/lib/utils";
import { formatBand } from "@/lib/admission/universities";

/** IELTS band axis used by every score visual on these pages. */
const BAND_MIN = 4;
const BAND_MAX = 9;

/* ── Control tokens ────────────────────────────────────────────────────
 * Every small control on these pages (pills, chips, selects, icon buttons)
 * shares one focus ring and one press response, so the toolbar reads as a
 * single set rather than a pile of one-off buttons. Press scales down —
 * lift is reserved for hover on `.pane`, per the app elevation rules. */

export const FOCUS_RING =
  "outline-none focus-visible:ring-2 focus-visible:ring-brand-primary/40 focus-visible:ring-offset-2 focus-visible:ring-offset-background";

/** Rounded control: 36px tall, brand focus ring, subtle press. */
export const CONTROL_BASE = cn(
  "inline-flex shrink-0 cursor-pointer select-none items-center justify-center gap-2 rounded-full",
  "whitespace-nowrap text-[13px] font-medium transition-[background-color,color,box-shadow,transform]",
  "duration-150 active:scale-[0.97] disabled:pointer-events-none disabled:opacity-50",
  FOCUS_RING,
);

/**
 * Unselected control surface. The page canvas (#f7f8fa) and `--secondary`
 * (#f7f7f7) are the same tone, so a filled grey pill disappears into the
 * background — quiet controls borrow the card language instead: white fill,
 * hairline ring, ring darkens on hover (never a lighter fill, which reads
 * backwards).
 */
export const CONTROL_QUIET = cn(
  "bg-card text-foreground/70 shadow-[0_0_0_1px_rgb(0_0_0/0.06)]",
  "hover:text-foreground hover:shadow-[0_0_0_1px_rgb(0_0_0/0.14)]",
);

/** Selected control surface. */
export const CONTROL_ACTIVE = "bg-foreground text-background hover:bg-foreground/90";

const SAVED_KEY = "imora:saved-universities";

/* ── Saved (bookmarked) universities ───────────────────────────────── */

/**
 * Bookmarks live in localStorage and are read through `useSyncExternalStore`,
 * so SSR renders an empty list and hydration picks up the stored one without a
 * state-setting effect. `snapshot` is cached because getSnapshot must return a
 * stable reference between reads.
 */
const EMPTY_SAVED: string[] = [];
let savedSnapshot: string[] | null = null;
const savedListeners = new Set<() => void>();

function readSaved(): string[] {
  if (savedSnapshot) return savedSnapshot;
  let next: string[] = EMPTY_SAVED;
  try {
    const parsed = JSON.parse(window.localStorage.getItem(SAVED_KEY) ?? "null");
    if (Array.isArray(parsed)) next = parsed.filter((v): v is string => typeof v === "string");
  } catch {
    /* private mode / corrupt value — start empty */
  }
  savedSnapshot = next;
  return next;
}

function writeSaved(next: string[]) {
  savedSnapshot = next;
  try {
    window.localStorage.setItem(SAVED_KEY, JSON.stringify(next));
  } catch {
    /* ignore */
  }
  savedListeners.forEach((notify) => notify());
}

function subscribeSaved(notify: () => void) {
  savedListeners.add(notify);
  const onStorage = (e: StorageEvent) => {
    if (e.key === SAVED_KEY) {
      savedSnapshot = null;
      notify();
    }
  };
  window.addEventListener("storage", onStorage);
  return () => {
    savedListeners.delete(notify);
    window.removeEventListener("storage", onStorage);
  };
}

export function useSavedUniversities() {
  const saved = useSyncExternalStore(subscribeSaved, readSaved, () => EMPTY_SAVED);

  const toggle = useCallback((id: string) => {
    const current = readSaved();
    writeSaved(
      current.includes(id) ? current.filter((x) => x !== id) : [...current, id],
    );
  }, []);

  return { saved, toggle };
}

/* ── Primitives ────────────────────────────────────────────────────── */

export function BookmarkButton({
  saved,
  onToggle,
  label,
  className,
}: {
  saved: boolean;
  onToggle: () => void;
  label: string;
  className?: string;
}) {
  return (
    <button
      type="button"
      onClick={onToggle}
      aria-pressed={saved}
      aria-label={saved ? `Remove ${label} from saved` : `Save ${label}`}
      className={cn(
        "flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-full",
        "transition-[background-color,color,transform] duration-150 active:scale-90",
        saved
          ? "text-brand-primary hover:bg-brand-surface"
          : "text-muted-foreground/50 hover:bg-secondary hover:text-foreground",
        FOCUS_RING,
        className,
      )}
    >
      <Bookmark className={cn("h-[18px] w-[18px]", saved && "fill-current")} />
    </button>
  );
}

/**
 * The IELTS analogue of OnePrep's score distribution: a 4.0–9.0 axis with the
 * university's minimum marked and everything above it shaded as "you qualify".
 */
export function BandScale({ required }: { required: number }) {
  const clamped = Math.max(BAND_MIN, Math.min(BAND_MAX, required));
  const left = ((clamped - BAND_MIN) / (BAND_MAX - BAND_MIN)) * 100;

  return (
    <div>
      <div className="relative h-2.5 rounded-full bg-secondary">
        <div
          className="absolute inset-y-0 right-0 rounded-full bg-brand-primary/30"
          style={{ left: `${left}%` }}
        />
        <span
          className="absolute top-1/2 h-4 w-4 -translate-x-1/2 -translate-y-1/2 rounded-full bg-brand-primary ring-[3px] ring-white"
          style={{ left: `${left}%` }}
        />
      </div>
      <div className="mt-2.5 flex items-center justify-between text-[11px] font-medium tabular-nums text-muted-foreground/60">
        <span>{formatBand(BAND_MIN)}</span>
        <span>{formatBand(BAND_MAX)}</span>
      </div>
    </div>
  );
}
