"use client";

import { useState } from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { ArrowRight, CalendarBlank, Lightning, Trophy } from "@phosphor-icons/react";
import Navbar from "@/components/Navbar";
import { PageHeader, PageShell } from "@/components/PageShell";
import { SegmentedTabs, type TabItem } from "@/components/PageTabs";
import { useAuth } from "@/context/AuthContext";
import FieldChart, { CHART_MIN_H, type FieldMode } from "./field-chart";
import type { BoardWindow } from "./season-clock";
import YourStanding, { type Standing } from "./your-standing";

/**
 * The leaderboard as a single canvas — the field chart IS the board, in three
 * windows: this week, this month, all time.
 *
 * Weekly and monthly plot XP against days practised in the window; all-time
 * plots lifetime XP against the current day streak. Rank, level and faces all
 * live in the dots and their tooltips. The weekly-league card grid this
 * replaced lives in git history if a list view is ever wanted back; ranked
 * season XP still accrues server-side (src/lib/session-write.ts) and is what
 * the weekly and monthly boards read.
 *
 * Above the canvas sits one strip: the caller's own standing. The field is a
 * top-60 and most learners are not in it, so without that strip the page is
 * about other people — and the API appends the caller's row either way, so
 * their dot is on the canvas at any rank.
 */

interface ApiRow {
  id: string;
  name: string;
  xp: number;
  rank: number;
  days: number;
  streak: number;
  photo: string;
  lifetimeXp: number;
  isYou?: boolean;
  inField: boolean;
}

interface LeaderboardResponse {
  board: FieldMode;
  rows: ApiRow[];
  you: Standing | null;
  window: BoardWindow;
}

const TABS: TabItem[] = [
  { key: "weekly", label: "This week", icon: Lightning },
  { key: "monthly", label: "This month", icon: CalendarBlank },
  { key: "alltime", label: "All time", icon: Trophy },
];

function BoardSkeleton() {
  return (
    <>
      <div className="pane flex items-center gap-3.5 p-4">
        <span className="h-11 w-11 shrink-0 rounded-full skeleton" />
        <span className="flex-1">
          <span className="block h-5 w-24 rounded skeleton" />
          <span className="mt-2 block h-3 w-40 max-w-full rounded skeleton" />
        </span>
        <span className="h-9 w-24 rounded skeleton max-md:hidden" />
      </div>
      <div className={`pane flex flex-col p-5 max-md:p-4 ${CHART_MIN_H}`}>
        <span className="h-3 w-16 rounded skeleton" />
        <span className="mt-2 h-5 w-48 rounded skeleton" />
        <span className="mt-3 h-3 w-72 max-w-full rounded skeleton" />
        <span className="mt-4 min-h-[380px] flex-1 rounded-xl skeleton" />
      </div>
    </>
  );
}

export default function LeaderboardClient() {
  const { user, sessionSyncing } = useAuth();
  const [board, setBoard] = useState<FieldMode>("weekly");

  const { data, isLoading } = useQuery({
    queryKey: ["leaderboard", board, user?.uid ?? null],
    queryFn: async () => {
      // `?preview=1` renders the dev fixture board. Read here rather than
      // through useSearchParams so a development-only flag costs the page no
      // Suspense boundary — queryFn only ever runs on the client, and the API
      // ignores it in production.
      const q = new URLSearchParams(window.location.search);
      q.set("board", board);
      const res = await fetch(`/api/leaderboard?${q.toString()}`);
      if (!res.ok) return null;
      return (await res.json()) as LeaderboardResponse;
    },
    enabled: !sessionSyncing,
    staleTime: 120_000,
  });

  const rows = (data?.rows ?? []).map((r) => ({
    uid: r.id,
    name: r.name,
    xp: r.xp,
    rank: r.rank,
    days: r.days,
    streak: r.streak,
    photo: r.photo,
    lifetimeXp: r.lifetimeXp,
    isYou: Boolean(r.isYou),
    inField: r.inField !== false,
  }));

  const mine = rows.find((r) => r.isYou) ?? null;

  return (
    <div className="min-h-screen bg-background text-foreground">
      <Navbar />

      <PageShell as="main" width="wide">
        <PageHeader
          title="Leaderboard"
          actions={<SegmentedTabs items={TABS} active={board} onSelect={(k) => setBoard(k as FieldMode)} />}
          className="max-md:flex-col max-md:items-start max-md:gap-3"
        />

        {isLoading || !data ? (
          <BoardSkeleton />
        ) : (
          <>
            {/* A standing without an account only happens under the dev
                preview fixture, but "show the strip whenever the server gave
                us a place to show" is the honest condition either way. */}
            {user || data.you ? (
              <YourStanding
                mode={board}
                standing={data.you}
                /* The row's id, not `user.uid`: the server ships an opaque
                   id per learner (it must never ship a real uid — see
                   lib/leaderboard/public-id), and the strip has to seed its
                   avatar tint from the same string the chart's dot does or the
                   caller appears as two different people on one screen. */
                uid={mine?.uid ?? "you"}
                name={mine?.name ?? user?.displayName ?? "You"}
                photo={mine?.photo ?? ""}
                streak={mine?.streak ?? 0}
              />
            ) : (
              <div className="pane flex items-center justify-between gap-4 p-4 max-md:flex-col max-md:items-start max-md:gap-3">
                <p className="text-xs font-semibold leading-relaxed text-muted">
                  Sign in to take your place on the field.
                </p>
                <Link
                  href="/login"
                  className="btn-solid btn-solid-sm flex shrink-0 items-center gap-1.5 px-4 text-xs font-bold max-md:w-full max-md:justify-center"
                >
                  Sign in
                  <ArrowRight size={13} weight="bold" />
                </Link>
              </div>
            )}

            {/* No minimum. An empty field is still the field — it draws its
                axes with nobody on them, which is a truer picture of a board
                nobody has scored on than a pane explaining the board is not
                here yet. The old copy also had to be written twice, once for
                a visitor and once for someone already on a board too small to
                plot, and neither reading told them anything the empty grid
                does not. */}
            <FieldChart
              key={board}
              mode={board}
              rows={rows}
              window={data.window}
              total={data.you?.total}
            />
          </>
        )}
      </PageShell>
    </div>
  );
}
