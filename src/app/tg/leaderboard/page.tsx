"use client";

import { useQuery } from "@tanstack/react-query";
import { useAuth } from "@/context/AuthContext";
import { useTelegramNav } from "@/hooks/useTelegramNav";
import { Crown, Trophy, Lightning } from "@phosphor-icons/react";

interface LeaderboardEntry {
  name: string;
  xp: number;
  rank: number;
  initial: string;
  color: string;
  isYou: boolean;
}

export default function TgLeaderboard() {
  const { user } = useAuth();
  const { data, isLoading } = useQuery<{ leaderboard: LeaderboardEntry[] }>({
    queryKey: ["tg-leaderboard", user?.uid ?? null],
    queryFn: async () => {
      const r = await fetch("/api/leaderboard");
      if (!r.ok) throw new Error(`Failed to load leaderboard (${r.status})`);
      return r.json();
    },
    enabled: !!user,
  });

  useTelegramNav({ backPath: "/tg" });

  const entries = data?.leaderboard || [];
  const top3 = entries.slice(0, 3);
  const rest = entries.slice(3);

  return (
    <div className="p-5 animate-fade-up">
      <h1 className="text-xl font-black text-foreground">Leaderboard</h1>
      <p className="mt-0.5 text-xs text-muted">Top learners by XP earned.</p>

      {isLoading ? (
        <div className="mt-6 space-y-3">
          {[1, 2, 3, 4, 5].map((i) => (
            <div key={i} className="h-14 animate-pulse rounded-xl bg-surface" />
          ))}
        </div>
      ) : (
        <>
          {/* Podium */}
          {top3.length >= 3 && (
            <div className="mt-6 flex items-end justify-center gap-3">
              {/* 2nd place */}
              <PodiumCard entry={top3[1]} height="h-24" medalColor="bg-slate-300" />
              {/* 1st place */}
              <PodiumCard entry={top3[0]} height="h-32" medalColor="bg-amber-400" isFirst />
              {/* 3rd place */}
              <PodiumCard entry={top3[2]} height="h-20" medalColor="bg-amber-600/70" />
            </div>
          )}

          {/* Rest of the list */}
          <div className="mt-5 space-y-2">
            {rest.map((entry) => (
              <div
                key={entry.rank}
                className={`flex items-center gap-3 rounded-xl border p-3 ${
                  entry.isYou
                    ? "border-primary/25 bg-primary/5"
                    : "border-border bg-white"
                }`}
              >
                <span className="w-6 text-center text-xs font-black text-muted">
                  {entry.rank}
                </span>
                <div
                  className={`flex h-8 w-8 items-center justify-center rounded-full ${entry.color} text-xs font-bold text-white`}
                >
                  {entry.initial}
                </div>
                <span className={`flex-1 text-sm font-semibold ${entry.isYou ? "text-primary" : "text-foreground"}`}>
                  {entry.name}
                  {entry.isYou && (
                    <span className="ml-1.5 text-[10px] font-bold text-primary/70">(You)</span>
                  )}
                </span>
                <div className="flex items-center gap-1">
                  <Lightning size={12} weight="fill" className="text-amber-500" />
                  <span className="text-[11px] font-bold text-amber-600">
                    {entry.xp.toLocaleString()}
                  </span>
                </div>
              </div>
            ))}
          </div>

          {entries.length === 0 && (
            <div className="mt-12 flex flex-col items-center text-center">
              <Trophy size={40} weight="duotone" className="text-muted/30" />
              <p className="mt-3 text-sm font-semibold text-muted">No rankings yet</p>
              <p className="mt-1 text-xs text-muted">Start practicing to appear here!</p>
            </div>
          )}
        </>
      )}
    </div>
  );
}

function PodiumCard({
  entry,
  height,
  medalColor,
  isFirst,
}: {
  entry: LeaderboardEntry;
  height: string;
  medalColor: string;
  isFirst?: boolean;
}) {
  return (
    <div className="flex w-24 flex-col items-center">
      {/* Avatar */}
      <div className="relative mb-2">
        {isFirst && (
          <Crown
            size={18}
            weight="fill"
            className="absolute -top-4 left-1/2 -translate-x-1/2 text-amber-400"
          />
        )}
        <div
          className={`flex h-12 w-12 items-center justify-center rounded-full ${entry.color} text-sm font-bold text-white ring-2 ${
            isFirst ? "ring-amber-400" : "ring-border"
          }`}
        >
          {entry.initial}
        </div>
      </div>
      <p className={`text-xs font-bold text-center truncate w-full ${entry.isYou ? "text-primary" : "text-foreground"}`}>
        {entry.name}
      </p>
      <div className="flex items-center gap-0.5 mt-0.5">
        <Lightning size={10} weight="fill" className="text-amber-500" />
        <span className="text-[10px] font-bold text-amber-600">{entry.xp.toLocaleString()}</span>
      </div>
      {/* Podium bar */}
      <div className={`mt-2 w-full ${height} rounded-t-xl ${medalColor}/20 border border-border/50 flex items-center justify-center`}>
        <span className="text-lg font-black text-muted/50">#{entry.rank}</span>
      </div>
    </div>
  );
}
