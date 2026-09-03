"use client";

import { useEffect, useState } from "react";
import { cn } from "@/lib/utils";

/**
 * What window the board is a board of, and how much of it is left.
 *
 * A weekly leaderboard whose week is invisible is just a scatter plot — the
 * reason to practise on Saturday is that Sunday closes the book. The clock
 * says which season this is, how far through it we are, and when it resets.
 *
 * The last day turns gold: the same colour as the leader's crown on the
 * field, so "the board is about to matter" and "someone is about to win it"
 * read as one idea. All-time has no reset, so it renders the label alone.
 */

export interface BoardWindow {
  /** "Season 138" / "This month" / "All time". */
  eyebrow: string;
  /** "Aug 17 – Aug 23" / "August 2026". */
  label: string;
  /** Epoch ms the window closes — null for all-time. */
  endsAt: number | null;
  startsAt: number | null;
}

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

/** "2d 14h" · "14h 20m" · "47m" · "under a minute". */
export function formatTimeLeft(ms: number): string {
  if (ms <= 0) return "any moment";
  if (ms < MINUTE) return "under a minute";
  if (ms < HOUR) return `${Math.floor(ms / MINUTE)}m`;
  if (ms < DAY) return `${Math.floor(ms / HOUR)}h ${Math.floor((ms % HOUR) / MINUTE)}m`;
  return `${Math.floor(ms / DAY)}d ${Math.floor((ms % DAY) / HOUR)}h`;
}

export default function SeasonClock({ window: w }: { window: BoardWindow }) {
  /* Read the clock at first render rather than in an effect: the board is
     fetched client-side, so this component never exists during SSR and there
     is no server timestamp for it to disagree with. */
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    // Minute-level precision, so half-minute ticks are enough — a countdown
    // that repaints every second is a distraction on a page you read.
    const id = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(id);
  }, []);

  const left = w.endsAt != null ? w.endsAt - now : null;
  const closing = left != null && left < DAY;
  const progress =
    w.endsAt != null && w.startsAt != null && w.endsAt > w.startsAt
      ? Math.min(1, Math.max(0, (now - w.startsAt) / (w.endsAt - w.startsAt)))
      : null;

  return (
    <div className="shrink-0 text-right">
      <p className="text-[11px] font-black uppercase tracking-[0.16em] text-muted">{w.eyebrow}</p>
      <p className="mt-1 text-[13px] font-bold tracking-tight text-foreground max-md:hidden">
        {w.label}
      </p>

      {left != null && (
        <>
          <p
            className={cn(
              "mt-2 text-[11px] font-bold tabular-nums transition-colors",
              closing ? "text-gold" : "text-muted",
            )}
          >
            resets in {formatTimeLeft(left)}
          </p>
          {/* The meter sits below its own caption. Directly under the label it
              read as an underline of it - same width, same hairline. */}
          {progress != null && (
            <div
              className="ml-auto mt-1.5 h-[3px] w-20 overflow-hidden rounded-full bg-border max-md:w-16"
              role="presentation"
            >
              <div
                className={cn(
                  "h-full rounded-full transition-[width,background-color] duration-700 ease-out",
                  closing ? "bg-gold" : "bg-foreground/25",
                )}
                style={{ width: `${(progress * 100).toFixed(1)}%` }}
              />
            </div>
          )}
        </>
      )}
    </div>
  );
}
