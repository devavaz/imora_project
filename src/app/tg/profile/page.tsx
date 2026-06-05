"use client";

import { useQuery } from "@tanstack/react-query";
import { useAuth } from "@/context/AuthContext";
import { useTelegramNav } from "@/hooks/useTelegramNav";
import {
  Lightning,
  Flame,
  Target,
  ChartLineUp,
  CheckCircle,
  BookOpen,
  Star,
} from "@phosphor-icons/react";

interface StatsResponse {
  currentScore: number;
  practiceStats: {
    totalQuestions: number;
    correctAnswers: number;
    accuracy: number;
    totalHours: number;
  };
  weekStats: {
    sessions: number;
    questions: number;
    correct: number;
    accuracy: number;
  };
  courseProgress: { courseSlug: string; completedLessons: number }[];
}

interface HomeResponse {
  profile: {
    displayName: string;
    xp: number;
    level: number;
    streak: number;
    longest_streak: number;
    completedLessons: number;
  };
}

export default function TgProfile() {
  const { user } = useAuth();

  const { data: home } = useQuery<HomeResponse>({
    queryKey: ["tg-home", user?.uid ?? null],
    queryFn: async () => {
      const r = await fetch("/api/home");
      if (!r.ok) throw new Error(`Failed to load home (${r.status})`);
      return r.json();
    },
    enabled: !!user,
  });

  const { data: stats, isLoading } = useQuery<StatsResponse>({
    queryKey: ["tg-profile-stats", user?.uid ?? null],
    queryFn: async () => {
      const r = await fetch("/api/profile/stats");
      if (!r.ok) throw new Error(`Failed to load stats (${r.status})`);
      return r.json();
    },
    enabled: !!user,
  });

  useTelegramNav({ backPath: "/tg" });

  const displayName = user?.displayName || home?.profile?.displayName || "Student";
  const initial = displayName.charAt(0).toUpperCase();
  const profile = home?.profile;
  const ps = stats?.practiceStats;
  const ws = stats?.weekStats;
  const loading = isLoading || !stats;

  const totalLessons = stats?.courseProgress?.reduce((sum, c) => sum + c.completedLessons, 0) || 0;

  return (
    <div className="p-5 animate-fade-up">
      {/* Header */}
      <div className="flex items-center gap-4">
        <div className="flex h-14 w-14 items-center justify-center rounded-full bg-gradient-to-br from-primary to-emerald-400 text-xl font-black text-white shadow-[0_4px_16px_rgba(46,204,113,0.25)]">
          {initial}
        </div>
        <div>
          <h1 className="text-lg font-black text-foreground">{displayName}</h1>
          <p className="text-xs text-muted">{user?.email || "Telegram user"}</p>
          {stats?.currentScore ? (
            <p className="mt-0.5 text-[10px] font-bold text-primary">
              Est. Band: {stats.currentScore.toFixed(1)}
            </p>
          ) : null}
        </div>
      </div>

      {loading ? (
        <div className="mt-6 space-y-3">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-20 animate-pulse rounded-2xl bg-surface" />
          ))}
        </div>
      ) : (
        <>
          {/* Key stats grid */}
          <div className="mt-5 grid grid-cols-2 gap-3">
            <StatTile
              icon={<Lightning size={18} weight="fill" className="text-amber-500" />}
              label="Total XP"
              value={(profile?.xp || 0).toLocaleString()}
              bg="bg-amber-50"
              border="border-amber-200/60"
            />
            <StatTile
              icon={<Star size={18} weight="fill" className="text-primary" />}
              label="Level"
              value={String(profile?.level || 1)}
              bg="bg-emerald-50"
              border="border-emerald-200/60"
            />
            <StatTile
              icon={<Flame size={18} weight="fill" className="text-orange-500" />}
              label="Current Streak"
              value={`${profile?.streak || 0}d`}
              sublabel={`Best: ${profile?.longest_streak || 0}`}
              bg="bg-orange-50"
              border="border-orange-200/60"
            />
            <StatTile
              icon={<Target size={18} weight="fill" className="text-blue" />}
              label="Accuracy"
              value={`${ps?.accuracy || 0}%`}
              sublabel={`${ps?.totalQuestions || 0} questions`}
              bg="bg-blue-50"
              border="border-blue-200/60"
            />
          </div>

          {/* Progress section */}
          <div className="mt-5">
            <h2 className="text-sm font-bold text-foreground">Progress</h2>
            <div className="mt-3 space-y-2.5">
              <ProgressRow
                icon={<BookOpen size={16} weight="duotone" className="text-violet-500" />}
                label="Lessons Completed"
                value={String(totalLessons)}
              />
              <ProgressRow
                icon={<CheckCircle size={16} weight="duotone" className="text-primary" />}
                label="Questions Answered"
                value={(ps?.totalQuestions || 0).toLocaleString()}
              />
              <ProgressRow
                icon={<ChartLineUp size={16} weight="duotone" className="text-amber-500" />}
                label="Correct Answers"
                value={(ps?.correctAnswers || 0).toLocaleString()}
              />
            </div>
          </div>

          {/* This week */}
          <div className="mt-5">
            <h2 className="text-sm font-bold text-foreground">This Week</h2>
            <div className="mt-3 rounded-2xl border border-border bg-white p-4">
              <div className="grid grid-cols-3 gap-3 text-center">
                <div>
                  <p className="text-lg font-black text-foreground">{ws?.sessions || 0}</p>
                  <p className="text-[10px] font-semibold text-muted">Sessions</p>
                </div>
                <div>
                  <p className="text-lg font-black text-foreground">{ws?.questions || 0}</p>
                  <p className="text-[10px] font-semibold text-muted">Questions</p>
                </div>
                <div>
                  <p className="text-lg font-black text-foreground">{ws?.accuracy || 0}%</p>
                  <p className="text-[10px] font-semibold text-muted">Accuracy</p>
                </div>
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
}

function StatTile({
  icon,
  label,
  value,
  sublabel,
  bg,
  border,
}: {
  icon: React.ReactNode;
  label: string;
  value: string;
  sublabel?: string;
  bg: string;
  border: string;
}) {
  return (
    <div className={`rounded-2xl border ${border} ${bg} p-3.5`}>
      <div className="flex items-center gap-2 mb-2">
        {icon}
        <span className="text-[10px] font-bold uppercase tracking-wider text-muted">{label}</span>
      </div>
      <p className="text-xl font-black text-foreground leading-none">{value}</p>
      {sublabel && <p className="mt-1 text-[10px] font-medium text-muted">{sublabel}</p>}
    </div>
  );
}

function ProgressRow({
  icon,
  label,
  value,
}: {
  icon: React.ReactNode;
  label: string;
  value: string;
}) {
  return (
    <div className="flex items-center gap-3 rounded-xl border border-border bg-white p-3">
      <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-surface">
        {icon}
      </div>
      <span className="flex-1 text-xs font-semibold text-foreground">{label}</span>
      <span className="text-sm font-black text-foreground">{value}</span>
    </div>
  );
}
