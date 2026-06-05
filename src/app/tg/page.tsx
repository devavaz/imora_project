"use client";

import { useRouter } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { useAuth } from "@/context/AuthContext";
import { useTelegramNav } from "@/hooks/useTelegramNav";
import {
  Flame,
  Lightning,
  Star,
  CaretRight,
  Target,
  CheckCircle,
  Trophy,
  BookOpen,
} from "@phosphor-icons/react";

interface HomeData {
  profile: {
    displayName: string;
    xp: number;
    streak: number;
    level: number;
    coins: number;
  };
  activeCourse: {
    courseSlug: string;
    courseTitle: string;
    lessonTitle: string;
    lastLessonSlug: string;
    progressPercent: number;
    completedCount: number;
    totalCount: number;
  } | null;
  challenges: {
    id: string;
    label: string;
    goal: number;
    progress: number;
    xp: number;
    done: boolean;
  }[];
  leaderboard: {
    name: string;
    xp: number;
    rank: number;
    initial: string;
    color: string;
    isYou: boolean;
  }[];
}

export default function TgHome() {
  const router = useRouter();
  const { user } = useAuth();
  const { data, isLoading, isError, refetch } = useQuery<HomeData>({
    queryKey: ["tg-home", user?.uid ?? null],
    queryFn: async () => {
      const r = await fetch("/api/home");
      if (!r.ok) throw new Error(`Failed to load home (${r.status})`);
      return r.json();
    },
    enabled: !!user,
  });

  useTelegramNav({
    showBack: false,
    mainButton: {
      text: "Start Practice",
      onClick: () => router.push("/tg/practice"),
    },
  });

  if (isError) {
    return (
      <div className="p-5">
        <div className="rounded-2xl border border-coral/20 bg-coral/5 p-5 text-center">
          <p className="text-sm font-bold text-foreground">Couldn&apos;t load your data</p>
          <p className="mt-1 text-xs text-muted">Please try again in a moment.</p>
          <button
            onClick={() => refetch()}
            className="mt-3 rounded-xl bg-primary px-4 py-2 text-xs font-bold text-white"
          >
            Retry
          </button>
        </div>
      </div>
    );
  }

  if (isLoading || !data || !data.profile) {
    return (
      <div className="p-5">
        <div className="mb-5 h-7 w-40 animate-pulse rounded-lg bg-surface" />
        <div className="grid grid-cols-3 gap-3">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-[76px] animate-pulse rounded-2xl bg-surface" />
          ))}
        </div>
        <div className="mt-4 h-24 animate-pulse rounded-2xl bg-surface" />
      </div>
    );
  }

  const { profile, activeCourse, challenges, leaderboard } = data;
  const firstName = profile.displayName?.split(" ")[0] || "Student";

  return (
    <div className="p-5 animate-fade-up">
      {/* Greeting */}
      <h1 className="text-xl font-black text-foreground">
        Hey, {firstName}
      </h1>
      <p className="mt-0.5 text-xs text-muted">Let&apos;s keep the momentum going.</p>

      {/* Stat cards */}
      <div className="mt-4 grid grid-cols-3 gap-3">
        <StatCard
          icon={<Flame size={20} weight="fill" className="text-orange-500" />}
          label="Streak"
          value={`${profile.streak}d`}
          bg="bg-orange-50"
          border="border-orange-200/60"
        />
        <StatCard
          icon={<Lightning size={20} weight="fill" className="text-amber-500" />}
          label="XP"
          value={profile.xp.toLocaleString()}
          bg="bg-amber-50"
          border="border-amber-200/60"
        />
        <StatCard
          icon={<Star size={20} weight="fill" className="text-primary" />}
          label="Level"
          value={String(profile.level)}
          bg="bg-emerald-50"
          border="border-emerald-200/60"
        />
      </div>

      {/* Active course */}
      {activeCourse && (
        <button
          onClick={() => router.push(`/tg/courses`)}
          className="mt-4 flex w-full items-center gap-3.5 rounded-2xl border border-primary/25 bg-white p-4 text-left shadow-sm transition-all active:scale-[0.98]"
        >
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-primary/10">
            <BookOpen size={22} weight="duotone" className="text-primary" />
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-[10px] font-bold uppercase tracking-wider text-primary">Continue</p>
            <p className="mt-0.5 truncate text-sm font-bold text-foreground">{activeCourse.courseTitle}</p>
            <div className="mt-2 flex items-center gap-2">
              <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-surface ring-1 ring-border/30">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-primary to-emerald-400 transition-all duration-700"
                  style={{ width: `${activeCourse.progressPercent}%` }}
                />
              </div>
              <span className="text-[10px] font-semibold text-muted">
                {activeCourse.completedCount}/{activeCourse.totalCount}
              </span>
            </div>
          </div>
          <CaretRight size={16} weight="bold" className="shrink-0 text-muted/30" />
        </button>
      )}

      {/* Daily challenges */}
      {challenges.length > 0 && (
        <div className="mt-5">
          <h2 className="text-sm font-bold text-foreground">Daily Challenges</h2>
          <div className="mt-2.5 space-y-2">
            {challenges.map((c) => (
              <div
                key={c.id}
                className={`flex items-center gap-3 rounded-xl border p-3 transition-all ${
                  c.done
                    ? "border-primary/20 bg-primary/5"
                    : "border-border bg-white"
                }`}
              >
                <div className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${
                  c.done ? "bg-primary/15" : "bg-surface"
                }`}>
                  {c.done ? (
                    <CheckCircle size={16} weight="fill" className="text-primary" />
                  ) : (
                    <Target size={16} weight="duotone" className="text-muted" />
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <p className={`text-xs font-semibold ${c.done ? "text-primary" : "text-foreground"}`}>
                    {c.label}
                  </p>
                  <div className="mt-1.5 h-1 w-full overflow-hidden rounded-full bg-surface">
                    <div
                      className={`h-full rounded-full transition-all duration-500 ${
                        c.done ? "bg-primary" : "bg-muted/30"
                      }`}
                      style={{ width: `${Math.min((c.progress / c.goal) * 100, 100)}%` }}
                    />
                  </div>
                </div>
                <span className={`text-[10px] font-bold ${c.done ? "text-primary" : "text-muted"}`}>
                  +{c.xp} XP
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Mini leaderboard */}
      {leaderboard && leaderboard.length > 0 && (
        <div className="mt-5">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-foreground">Leaderboard</h2>
            <button
              onClick={() => router.push("/tg/leaderboard")}
              className="text-[11px] font-semibold text-primary"
            >
              View all
            </button>
          </div>
          <div className="mt-2.5 space-y-1.5">
            {leaderboard.slice(0, 3).map((u) => (
              <div
                key={u.rank}
                className={`flex items-center gap-3 rounded-xl border p-3 ${
                  u.isYou
                    ? "border-primary/25 bg-primary/5"
                    : "border-border bg-white"
                }`}
              >
                <span className="w-5 text-center text-xs font-black text-muted">
                  {u.rank === 1 ? "🥇" : u.rank === 2 ? "🥈" : "🥉"}
                </span>
                <div className={`flex h-7 w-7 items-center justify-center rounded-full ${u.color} text-[11px] font-bold text-white`}>
                  {u.initial}
                </div>
                <span className={`flex-1 text-xs font-semibold ${u.isYou ? "text-primary" : "text-foreground"}`}>
                  {u.name} {u.isYou && "(You)"}
                </span>
                <span className="text-[10px] font-bold text-amber-600">{u.xp.toLocaleString()} XP</span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

function StatCard({
  icon,
  label,
  value,
  bg,
  border,
}: {
  icon: React.ReactNode;
  label: string;
  value: string;
  bg: string;
  border: string;
}) {
  return (
    <div className={`rounded-2xl border ${border} ${bg} p-3 text-center`}>
      <div className="mx-auto mb-1.5 flex h-8 w-8 items-center justify-center rounded-lg bg-white/70 shadow-sm">
        {icon}
      </div>
      <p className="text-lg font-black text-foreground leading-none">{value}</p>
      <p className="mt-0.5 text-[10px] font-semibold text-muted">{label}</p>
    </div>
  );
}
