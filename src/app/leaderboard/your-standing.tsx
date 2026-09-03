"use client";

import { useMemo } from "react";
import Link from "next/link";
import { ArrowRight, ArrowUp, Crown } from "@phosphor-icons/react";
import { cn } from "@/lib/utils";
import { doodleFor } from "./face";
import type { FieldMode } from "./field-chart";

/**
 * Where *you* are, above the field.
 *
 * The board is a top-60, so most learners are not in it. Without this strip
 * the page is about other people: no rank, no number, nothing to act on. It
 * carries the rank, the population it is out of, the gap to the one learner
 * directly above, and the window's two numbers — anything more would make it
 * a dashboard instead of a place in a race.
 *
 * The gap is the point. "140 XP behind Aziz" is something a learner at rank
 * 87 can do tonight; "you are 87th of 412" is only a description.
 */

export interface Standing {
  rank: number;
  xp: number;
  days: number;
  nextName: string | null;
  nextXp: number | null;
  total: number;
  /** Whether the top-N already contained them. */
  inField: boolean;
}

interface YourStandingProps {
  mode: FieldMode;
  standing: Standing | null;
  uid: string;
  /** The caller's own field row, for the face and the streak. */
  photo: string;
  streak: number;
}

const XP_LABEL: Record<FieldMode, string> = {
  weekly: "XP this week",
  monthly: "XP this month",
  alltime: "Lifetime XP",
};

function Stat({ value, label }: { value: string; label: string }) {
  return (
    <div className="text-right max-md:text-left">
      <p className="text-lg font-black leading-none tracking-tight tabular-nums text-foreground">
        {value}
      </p>
      <p className="mt-1.5 text-[10px] font-black uppercase tracking-[0.14em] text-muted">{label}</p>
    </div>
  );
}

export default function YourStanding({ mode, standing, uid, photo, streak }: YourStandingProps) {
  const face = useMemo(() => photo || doodleFor(uid || "you"), [photo, uid]);

  const avatar = (
    /* eslint-disable-next-line @next/next/no-img-element -- data URI or a tiny auth photo; next/image adds nothing here */
    <img
      src={face}
      alt=""
      className="h-11 w-11 shrink-0 rounded-full bg-surface object-cover ring-2 ring-primary/30"
    />
  );

  // Nothing scored in this window yet — an invitation, not a rank of "last".
  if (!standing) {
    return (
      <section className="pane flex items-center justify-between gap-4 p-4 max-md:flex-col max-md:items-start max-md:gap-3.5">
        <div className="flex min-w-0 items-center gap-3.5">
          {avatar}
          <p className="text-[13px] font-black tracking-tight text-foreground">
            You&rsquo;re not on the field yet
          </p>
        </div>
        <Link
          href="/drills"
          className="flex h-9 shrink-0 items-center gap-1.5 rounded-lg bg-primary px-4 text-xs font-bold text-white transition-colors hover:bg-primary-hover max-md:w-full max-md:justify-center"
        >
          Practise
          <ArrowRight size={13} weight="bold" />
        </Link>
      </section>
    );
  }

  const gap = standing.nextXp == null ? null : Math.max(1, standing.nextXp - standing.xp);

  return (
    <section className="pane flex items-center gap-4 p-4 max-md:flex-col max-md:items-stretch max-md:gap-3.5">
      <div className="flex min-w-0 flex-1 items-center gap-3.5">
        {avatar}
        <div className="min-w-0">
          <div className="flex items-baseline gap-1.5">
            <span className="text-[26px] font-black leading-none tracking-tight tabular-nums text-foreground">
              #{standing.rank.toLocaleString()}
            </span>
            <span className="truncate text-[11px] font-bold text-muted">
              of {standing.total.toLocaleString()}
            </span>
          </div>

          {standing.rank === 1 ? (
            <p className="mt-2 flex items-center gap-1.5 text-xs font-black tracking-tight text-gold">
              <Crown size={13} weight="fill" />
              Leading the field
            </p>
          ) : gap != null ? (
            <p className="mt-2 flex items-center gap-1.5 truncate text-xs font-bold tracking-tight text-foreground">
              <ArrowUp size={12} weight="bold" className="shrink-0 text-primary" />
              <span className="tabular-nums">{gap.toLocaleString()} XP</span>
              <span className="truncate font-semibold text-muted">
                behind {standing.nextName ?? "the next rank"}
              </span>
            </p>
          ) : (
            <p className="mt-2 text-xs font-semibold text-muted">You&rsquo;re on the board.</p>
          )}
        </div>
      </div>

      <div
        className={cn(
          "flex shrink-0 items-start gap-7 max-md:gap-8",
          "max-md:border-t max-md:border-border max-md:pt-3.5",
        )}
      >
        <Stat value={standing.xp.toLocaleString()} label={XP_LABEL[mode]} />
        {mode === "alltime" ? (
          <Stat value={streak.toLocaleString()} label="day streak" />
        ) : (
          <Stat
            value={mode === "weekly" ? `${standing.days}/7` : String(standing.days)}
            label="days practised"
          />
        )}
      </div>
    </section>
  );
}
