"use client";

import { useState } from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { ArrowRight, CalendarBlank, Lightning, Trophy } from "@phosphor-icons/react";
import Navbar from "@/components/Navbar";
import { PageHeader, PageShell } from "@/components/PageShell";
import { SegmentedTabs, type TabItem } from "@/components/PageTabs";
import { useAuth } from "@/context/AuthContext";
import FieldChart, { type FieldMode } from "./field-chart";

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
}

interface LeaderboardResponse {
  board: FieldMode;
  rows: ApiRow[];
}

const TABS: TabItem[] = [
  { key: "weekly", label: "This week", icon: Lightning },
  { key: "monthly", label: "This month", icon: CalendarBlank },
  { key: "alltime", label: "All time", icon: Trophy },
];

const EMPTY_COPY: Record<FieldMode, string> = {
  weekly: "The week is open — the first drill takes rank 1.",
  monthly: "The month is open — the first drill takes rank 1.",
  alltime: "The field is open — the first drill takes rank 1.",
};

function EmptyNote({ children }: { children: React.ReactNode }) {
  return (
    <div className="pane flex flex-col items-center gap-2 px-6 py-14 text-center">
      <Trophy size={26} weight="duotone" className="text-border" />
      <p className="text-sm font-bold text-foreground">{children}</p>
    </div>
  );
}

function FieldSkeleton() {
  return (
    <div className="pane flex min-h-[min(calc(100dvh-230px),860px)] flex-col p-5 max-md:p-4">
      <span className="h-3 w-16 rounded skeleton" />
      <span className="mt-2 h-5 w-48 rounded skeleton" />
      <span className="mt-3 h-3 w-72 max-w-full rounded skeleton" />
      <span className="mt-4 min-h-[300px] flex-1 rounded-xl skeleton" />
    </div>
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
  }));

  return (
    <div className="min-h-screen bg-background text-foreground">
      <Navbar />

      <PageShell as="main" width="wide">
        <PageHeader
          title="Leaderboard"
          description="The whole field on one canvas — week, month, and all time."
          actions={<SegmentedTabs items={TABS} active={board} onSelect={(k) => setBoard(k as FieldMode)} />}
          className="max-md:flex-col max-md:items-start max-md:gap-3"
        />

        {!user && (
          <div className="pane flex items-center justify-between gap-4 p-4 max-md:flex-col max-md:items-start max-md:gap-3">
            <p className="text-xs font-semibold leading-relaxed text-muted">
              Sign in to take your place on the field.
            </p>
            <Link
              href="/login"
              className="flex h-9 shrink-0 items-center gap-1.5 rounded-lg bg-primary px-4 text-xs font-bold text-white transition-colors hover:bg-primary-hover max-md:w-full max-md:justify-center"
            >
              Sign in
              <ArrowRight size={13} weight="bold" />
            </Link>
          </div>
        )}

        {isLoading || !data ? (
          <FieldSkeleton />
        ) : rows.filter((r) => r.xp > 0).length >= 3 ? (
          <FieldChart key={board} mode={board} rows={rows} />
        ) : (
          <EmptyNote>{EMPTY_COPY[board]}</EmptyNote>
        )}
      </PageShell>
    </div>
  );
}
