"use client";

import Navbar from "@/components/Navbar";
import Link from "next/link";
import { toast } from "@/lib/toast";
import {
  Lightning,
  Trophy,
  ChartLineUp,
  ArrowRight,
  CaretUp,
  CaretDown,
  Star,
  Target,
  Clock,
  Medal,
  BookOpen,
  MathOperations,
  PencilLine,
  CheckCircle,
  Sparkle,
  Flame,
  Shield,
  Gift,
  Compass,
  Headphones,
  Microphone,
  CalendarBlank,
} from "@phosphor-icons/react";

import { useState, useEffect, useMemo } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import AnimatedNumber from "@/components/AnimatedNumber";
import { useXpPill } from "@/context/XpPillContext";
import { useAuth } from "@/context/AuthContext";

type HomeProfile = {
  displayName?: string;
  xp?: number;
  coins?: number;
  streak?: number;
  completedLessons?: number;
  claimedRewards?: string[];
  streakFreezes?: number;
  satTestDate?: string;
  targetBand?: number;
  weeklyXpGoal?: number;
  dailyMinGoal?: number;
};

type SkillKey = "listening" | "reading" | "writing" | "speaking";

type RecentSession = {
  module: string | null;
  label: string;
  band: number | null;
  correct: number | null;
  total: number | null;
  completed_at: string | null;
};

// Per-skill presentation — colours match the per-skill hues on the Tests hub.
const SKILLS: {
  key: SkillKey;
  label: string;
  icon: React.ElementType;
  tint: string;
  bar: string;
  href: string;
  verb: string;
}[] = [
  { key: "listening", label: "Listening", icon: Headphones, tint: "text-violet-500", bar: "bg-violet-500", href: "/tests", verb: "Take a Listening test" },
  { key: "reading", label: "Reading", icon: BookOpen, tint: "text-blue-500", bar: "bg-blue-500", href: "/drills", verb: "Run Reading drills" },
  { key: "writing", label: "Writing", icon: PencilLine, tint: "text-coral", bar: "bg-coral", href: "/tests", verb: "Practise a Writing task" },
  { key: "speaking", label: "Speaking", icon: Microphone, tint: "text-emerald-500", bar: "bg-emerald-500", href: "/tests", verb: "Enter a Speaking room" },
];

type HomeChallenge = {
  id: string;
  type?: "solve" | "lesson";
  xp: number;
  goal: number;
  progress: number;
  done: boolean;
  newlyCompleted?: boolean;
  title: string;
  desc: string;
  icon: "MathOperations" | "BookOpen" | "PencilLine";
  color: string;
  bg: string;
};

// Route a challenge tile to the practice that fulfils it.
function challengeHref(c: HomeChallenge): string {
  return c.type === "lesson" ? "/tests" : "/drills";
}

// Placeholder challenges shown until the real daily-challenge feed has data.
const MOCK_CHALLENGES: HomeChallenge[] = [
  { id: "mock_drills", type: "solve", goal: 5, progress: 2, done: false, title: "Complete 5 drills", desc: "Sharpen one question type", icon: "BookOpen", color: "text-primary", bg: "bg-primary/8", xp: 30 },
  { id: "mock_reading", type: "lesson", goal: 1, progress: 0, done: false, title: "Finish a Reading test", desc: "Full 60-minute set", icon: "BookOpen", color: "text-blue-500", bg: "bg-blue-500/8", xp: 50 },
  { id: "mock_writing", type: "lesson", goal: 1, progress: 1, done: true, title: "Write a Task 2 essay", desc: "Practise structure & timing", icon: "PencilLine", color: "text-coral", bg: "bg-coral/8", xp: 40 },
];

type HomeLeaderboardUser = {
  rank: number;
  name: string;
  xp: number;
  initial: string;
  color: string;
  change?: number;
  isYou?: boolean;
};

type HomeActiveCourse = {
  courseSlug: string;
  lastLessonSlug: string;
  courseTitle?: string;
  lessonTitle?: string;
  progressPercent?: number;
  remainingLessons?: number;
  lastAccessedAt?: string | null;
  nextLesson?: { slug: string; title: string } | null;
};

type HomeQueryData = {
  profile: HomeProfile | null;
  activeCourse: HomeActiveCourse | null;
  leaderboard: HomeLeaderboardUser[];
  challenges: HomeChallenge[];
  dailyActivity?: { problemsSolved?: number; lessonsCompleted?: number };
  skillBands?: Record<SkillKey, number | null>;
  recentSessions?: RecentSession[];
  weeklyXp?: number;
  dailyMinutes?: number;
  dailyStudy?: { date: string; label: string; minutes: number }[];
};

export default function HomePage() {
  const queryClient = useQueryClient();
  const { showXp } = useXpPill();
  const { user, sessionSyncing } = useAuth();

  const { data: homeData, isLoading, isFetching } = useQuery({
    queryKey: ["home", user?.uid ?? null],
    queryFn: async () => {
      const res = await fetch("/api/home");
      if (!res.ok) return null;
      return (await res.json()) as HomeQueryData;
    },
    enabled: !!user && !sessionSyncing,
    staleTime: 2 * 60 * 1000,
    refetchOnWindowFocus: false,
  });

  const profile = homeData?.profile ?? null;
  const skillBands = useMemo(
    () => homeData?.skillBands ?? { listening: null, reading: null, writing: null, speaking: null },
    [homeData?.skillBands]
  );
  const recentSessions = useMemo(() => homeData?.recentSessions ?? [], [homeData?.recentSessions]);

  // Target band + countdown to test day (set on the profile page).
  const targetBand = typeof profile?.targetBand === "number" ? profile.targetBand : null;
  const testDate = profile?.satTestDate || null;
  const daysUntilTest = testDate
    ? Math.max(0, Math.ceil((new Date(testDate).getTime() - Date.now()) / 86_400_000))
    : null;

  // Today's Route — recommend an unattempted skill first, else the weakest band.
  const recommended = useMemo(() => {
    const withBand = SKILLS.map((s) => ({ ...s, band: skillBands[s.key] ?? null }));
    const untried = withBand.find((s) => s.band === null);
    if (untried) return untried;
    return withBand.reduce((min, s) => ((s.band as number) < (min.band as number) ? s : min));
  }, [skillBands]);
  const attemptedCount = SKILLS.filter((s) => skillBands[s.key] !== null).length;

  // ── Goals grid data ──
  const weeklyXp = homeData?.weeklyXp ?? 0;
  const dailyMinutes = homeData?.dailyMinutes ?? 0;
  const dailyStudy = useMemo(() => homeData?.dailyStudy ?? [], [homeData?.dailyStudy]);
  const weeklyXpGoal = profile?.weeklyXpGoal || 500;
  const dailyMinGoal = profile?.dailyMinGoal || 30;
  const weeklyXpPct = Math.min(100, Math.round((weeklyXp / weeklyXpGoal) * 100));
  // Progress toward test day across a 180-day prep window.
  const testProgressPct =
    daysUntilTest != null ? Math.max(4, Math.min(100, 100 - (daysUntilTest / 180) * 100)) : 0;
  const leaderboard = useMemo(() => homeData?.leaderboard ?? [], [homeData?.leaderboard]);
  const challenges = useMemo(() => homeData?.challenges ?? [], [homeData?.challenges]);
  const displayChallenges = challenges.length > 0 ? challenges : MOCK_CHALLENGES;
  const problemsSolvedToday: number = homeData?.dailyActivity?.problemsSolved || 0;
  const isHydrating = sessionSyncing || (!!user && isFetching && !homeData);
  const loadingProfile = isLoading || isHydrating;
  const loadingCourse = isLoading || isHydrating;
  const loadingLeaderboard = isLoading || isHydrating;
  const loadingChallenges = isLoading || isHydrating;
  const streakRequirement = 3;

  const [claiming, setClaiming] = useState(false);

  useEffect(() => {
    if (!challenges.length) return;
    const newOnes = challenges.filter((c) => c.newlyCompleted);
    if (!newOnes.length) return;

    const totalXp = newOnes.reduce((sum, c) => sum + c.xp, 0);
    showXp(totalXp, newOnes.length === 1 ? "Challenge done!" : `${newOnes.length} challenges done!`);

    queryClient.setQueryData<HomeQueryData>(["home", user?.uid ?? null], (old) => {
      if (!old) return old;
      return {
        ...old,
        challenges: old.challenges.map((c) => ({ ...c, newlyCompleted: false })),
      };
    });
  }, [challenges, queryClient, showXp]);

  const handleClaimReward = async () => {
    if (claiming || hasClaimedToday) return;
    setClaiming(true);
    try {
      const res = await fetch("/api/profile/daily", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "claim" }),
      });
      const data = await res.json();
      if (res.ok) {
        const xpGranted: number = data.xp_claimed ?? 0;
        const todayStr = new Date().toISOString().split("T")[0];
        queryClient.setQueryData<HomeQueryData>(["home", user?.uid ?? null], (old) => !old ? old : {
          ...old,
          profile: {
            ...old.profile,
            xp: (old.profile?.xp || 0) + xpGranted,
            claimedRewards: [...(old.profile?.claimedRewards || []), todayStr],
          },
        });
        if (data.freeze_granted) {
          toast.success("Streak freeze granted!");
        } else {
          showXp(xpGranted, "Daily reward!");
        }
      } else if (data.error === "Already claimed today") {
        const todayStr = new Date().toISOString().split("T")[0];
        queryClient.setQueryData<HomeQueryData>(["home", user?.uid ?? null], (old) => {
          if (!old) return old;
          const rewards = old.profile?.claimedRewards || [];
          if (rewards.includes(todayStr)) return old;
          return { ...old, profile: { ...old.profile, claimedRewards: [...rewards, todayStr] } };
        });
      } else {
        toast.error("Failed to claim reward");
      }
    } catch (e) {
      console.error(e);
      toast.error("Something went wrong");
    } finally {
      setClaiming(false);
    }
  };

  const todayStr = new Date().toISOString().split("T")[0];
  const claimedRewards = profile?.claimedRewards || [];
  const hasClaimedToday = claimedRewards.includes(todayStr);
  const currentStreak = profile?.streak || 1;
  const currentDayOfWeek = currentStreak % 7 === 0 ? 7 : currentStreak % 7;

  const dynamicLoginRewards = [
    { day: 1, reward: "+10 XP", icon: Star, color: "text-amber-500", bg: "bg-amber-500/10" },
    { day: 2, reward: "+15 XP", icon: Star, color: "text-amber-500", bg: "bg-amber-500/10" },
    { day: 3, reward: "+20 XP", icon: Star, color: "text-primary", bg: "bg-primary/10" },
    { day: 4, reward: "Freeze", icon: Shield, color: "text-blue-500", bg: "bg-blue-500/10" },
    { day: 5, reward: "+30 XP", icon: Lightning, color: "text-amber-500", bg: "bg-amber-500/10" },
    { day: 6, reward: "+40 XP", icon: Lightning, color: "text-violet-500", bg: "bg-violet-500/10" },
    { day: 7, reward: "Gift", icon: Gift, color: "text-coral", bg: "bg-coral/10", special: true },
  ].map((r) => {
    const isToday = r.day === currentDayOfWeek;
    const isPast = r.day < currentDayOfWeek;
    const isClaimed = isPast || (isToday && hasClaimedToday);
    return { ...r, claimed: isClaimed, today: isToday };
  });

  // Leaderboard: show top 3 + current user if not already in top 3
  const compactLeaderboard = useMemo(() => {
    const top3 = leaderboard.slice(0, 3);
    const you = leaderboard.find((u) => u.isYou);
    if (you && you.rank > 3) return [...top3, you];
    return top3;
  }, [leaderboard]);

  return (
    <div className="min-h-screen bg-background text-foreground">
      <Navbar />

      <main className="mx-auto relative max-w-[1200px] px-8 pt-6 pb-24 max-md:px-4 max-md:pt-4 max-md:pb-28">
        {/* Greeting + Stats */}
        <div className="mb-5 flex items-center justify-between gap-4 max-md:mb-4 max-md:flex-col max-md:items-start max-md:gap-2">
          {loadingProfile ? (
            <>
              <div className="animate-pulse">
                <div className="h-7 w-52 rounded-lg bg-surface max-md:h-6 max-md:w-40" />
                <div className="mt-2 h-4 w-44 rounded-lg bg-surface max-md:hidden" />
              </div>
              <div className="flex gap-2 max-md:w-full">
                {[1, 2, 3, 4].map((i) => (
                  <div key={i} className="h-8 w-20 animate-pulse rounded-full bg-surface max-md:h-7 max-md:flex-1" />
                ))}
              </div>
            </>
          ) : (
            <>
              <div>
                <h1 className="text-2xl font-black tracking-tight text-foreground max-md:text-lg">
                  Hello, {profile?.displayName?.split(" ")[0] || "Student"} <span className="inline-block animate-[wave_1.5s_ease-in-out_infinite]">👋</span>
                </h1>
                <p className="mt-1 text-sm text-muted max-md:hidden">
                  {daysUntilTest != null
                    ? <>{daysUntilTest} day{daysUntilTest !== 1 ? "s" : ""} to test day — make today count.</>
                    : "Let's build your IELTS band, one session at a time."}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2 max-md:w-full max-md:flex-nowrap max-md:justify-between max-md:gap-0 max-md:rounded-xl max-md:border max-md:border-border/60 max-md:bg-white/60 max-md:backdrop-blur-sm max-md:px-1 max-md:py-1">
                <StatPill icon={Star} iconClass="text-amber-500" bgClass="border-amber-200/60 bg-amber-50/80" textClass="text-amber-700">
                  <AnimatedNumber value={profile?.xp || 0} className="text-xs font-black text-amber-700 max-md:text-[11px]" suffix="" />
                </StatPill>
                <div className="hidden max-md:block max-md:h-5 max-md:w-px max-md:bg-border/60" />
                <StatPill icon={CheckCircle} iconClass="text-primary" bgClass="border-emerald-200/60 bg-emerald-50/80" textClass="text-emerald-700">
                  <span className="text-xs font-black text-emerald-700 max-md:text-[11px]">{profile?.completedLessons || 0}</span>
                  <span className="max-md:hidden"> lessons</span>
                </StatPill>
                <div className="hidden max-md:block max-md:h-5 max-md:w-px max-md:bg-border/60" />
                <StatPill icon={ChartLineUp} iconClass="text-blue-500" bgClass="border-blue-200/60 bg-blue-50/80" textClass="text-blue-700">
                  <span className="text-xs font-black text-blue-700 max-md:text-[11px]">{profile?.coins || 0}</span>
                  <span className="max-md:hidden"> pts</span>
                </StatPill>
                <div className="hidden max-md:block max-md:h-5 max-md:w-px max-md:bg-border/60" />
                <StatPill icon={Flame} iconClass="text-orange-500" bgClass="border-orange-200/60 bg-orange-50/80" textClass="text-orange-700">
                  <span className="text-xs font-black text-orange-700 max-md:text-[11px]">{profile?.streak || 0}</span>
                  <span className="max-md:hidden"> days</span>
                </StatPill>
              </div>
            </>
          )}
        </div>

        {/* Goals grid — IELTS test date + personal goals */}
        <div className="mb-6 grid grid-cols-4 gap-4 max-md:mb-4 max-md:grid-cols-2 max-md:gap-3">
          {loadingProfile ? (
            [1, 2, 3, 4].map((i) => (
              <div key={i} className="h-[136px] animate-pulse rounded-2xl bg-surface max-md:h-[116px] max-md:rounded-xl" />
            ))
          ) : (
            <>
              {/* Days to test */}
              <GoalCard icon={CalendarBlank} iconBg="bg-coral/10" iconClass="text-coral" glow="from-coral/15" label="Test day">
                {daysUntilTest != null ? (
                  <>
                    <p className="flex items-baseline gap-1.5 text-4xl font-black leading-none text-foreground max-md:text-[28px]">
                      <AnimatedNumber value={daysUntilTest} className="" suffix="" />
                      <span className="text-sm font-bold text-muted">days</span>
                    </p>
                    <div className="mt-3.5">
                      <ProgressBar pct={testProgressPct} barClass="bg-gradient-to-r from-coral to-amber-400" />
                      {testDate && (
                        <p className="mt-1.5 text-[10px] font-medium text-muted">
                          {new Date(testDate).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}
                        </p>
                      )}
                    </div>
                  </>
                ) : (
                  <>
                    <p className="text-4xl font-black leading-none text-border max-md:text-[28px]">—</p>
                    <div className="mt-3.5"><SetLink>Set test date</SetLink></div>
                  </>
                )}
              </GoalCard>

              {/* Target band */}
              <GoalCard icon={Target} iconBg="bg-primary/10" iconClass="text-primary" glow="from-primary/15" label="Target band">
                {targetBand != null ? (
                  <>
                    <p className="text-4xl font-black leading-none text-foreground max-md:text-[28px]">{targetBand.toFixed(1)}</p>
                    <p className="mt-3.5 text-[11px] font-medium leading-relaxed text-muted">Overall goal across all four skills</p>
                  </>
                ) : (
                  <>
                    <p className="text-4xl font-black leading-none text-border max-md:text-[28px]">—</p>
                    <div className="mt-3.5"><SetLink>Set target band</SetLink></div>
                  </>
                )}
              </GoalCard>

              {/* Weekly XP */}
              <GoalCard icon={Lightning} iconBg="bg-amber-500/10" iconClass="text-amber-500" glow="from-amber-400/20" label="XP this week">
                <p className="text-4xl font-black leading-none text-foreground max-md:text-[28px]">
                  <AnimatedNumber value={weeklyXp} className="" suffix="" />
                </p>
                <div className="mt-3.5">
                  <ProgressBar pct={weeklyXpPct} barClass="bg-gradient-to-r from-amber-400 to-amber-500" />
                  <p className="mt-1.5 text-[10px] font-medium text-muted">{weeklyXp.toLocaleString()} / {weeklyXpGoal.toLocaleString()} XP goal</p>
                </div>
              </GoalCard>

              {/* Daily study — last 7 days */}
              <GoalCard icon={Clock} iconBg="bg-blue-500/10" iconClass="text-blue-500" glow="from-blue-400/20" label="Studied · 7 days">
                <StudyGraph data={dailyStudy} goal={dailyMinGoal} />
                <p className="mt-2 text-[10px] font-medium text-muted">
                  <span className="font-bold text-foreground">{dailyMinutes} min</span> today · goal {dailyMinGoal} min
                </p>
              </GoalCard>
            </>
          )}
        </div>

        {/* Main Grid */}
        <div className="grid grid-cols-12 gap-5 max-md:grid-cols-1 max-md:gap-3">

          {/* ── LEFT COLUMN (8 cols) ── */}
          <div className="col-span-8 flex flex-col gap-5 max-md:col-span-1 max-md:gap-3">

            {/* Today's Route */}
            <Card>
              <div className="flex items-center justify-between border-b border-border/30 px-6 py-4 max-md:px-3.5 max-md:py-2.5">
                <div className="flex items-center gap-2.5 max-md:gap-2">
                  <div className="flex h-6 w-6 items-center justify-center rounded-md bg-primary/10 max-md:h-5 max-md:w-5">
                    <Compass size={13} weight="duotone" className="text-primary" />
                  </div>
                  <span className="text-sm font-bold text-foreground max-md:text-xs">Today&apos;s Route</span>
                </div>
                <span className="rounded-full bg-primary/10 px-3 py-0.5 text-[10px] font-bold text-primary">
                  Recommended
                </span>
              </div>

              <div className="p-6 max-md:p-3.5">
                {loadingCourse ? (
                  <div className="flex animate-pulse items-center gap-5 rounded-xl bg-surface/40 p-5 max-md:gap-3 max-md:p-3">
                    <div className="h-16 w-16 shrink-0 rounded-2xl bg-surface max-md:h-11 max-md:w-11 max-md:rounded-xl" />
                    <div className="flex-1 space-y-3 max-md:space-y-2">
                      <div className="h-3 w-24 rounded-lg bg-surface" />
                      <div className="h-5 w-44 rounded-lg bg-surface max-md:h-4 max-md:w-32" />
                      <div className="h-2.5 w-full max-w-[260px] rounded-full bg-surface" />
                    </div>
                  </div>
                ) : (
                  <>
                    <div className="mb-4 flex items-center gap-1.5 text-xs text-muted max-md:mb-2 max-md:text-[10px]">
                      <Sparkle size={12} weight="duotone" className="text-amber-500" />
                      <span>
                        {recentSessions.length > 0
                          ? <>Last session: <span className="font-bold text-foreground">{recentSessions[0].label}</span> — keep the momentum!</>
                          : "Let's find your starting band — pick a skill and dive in."}
                      </span>
                    </div>

                    <div className="flex items-center gap-5 rounded-xl bg-surface/40 p-5 max-md:gap-3 max-md:rounded-lg max-md:p-3">
                      <div className={`flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl bg-white ring-1 ring-black/[0.04] max-md:h-11 max-md:w-11 max-md:rounded-xl ${recommended.tint}`}>
                        <recommended.icon size={30} weight="duotone" className="max-md:!size-[22px]" />
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className={`text-xs font-semibold max-md:text-[10px] ${recommended.tint}`}>
                          {recommended.band === null
                            ? "Not assessed yet"
                            : `Your weakest skill · Band ${recommended.band.toFixed(1)}`}
                        </p>
                        <h3 className="mt-0.5 text-lg font-bold text-foreground max-md:text-sm max-md:truncate">
                          {recommended.verb}
                        </h3>
                        <p className="mt-1 text-xs text-muted max-md:text-[10px]">
                          {recommended.band === null
                            ? `Take a ${recommended.label} session to get your first band estimate.`
                            : targetBand
                              ? `Lift ${recommended.label} toward your Band ${targetBand.toFixed(1)} goal.`
                              : `Focus on ${recommended.label} to raise your overall band.`}
                        </p>
                      </div>
                      <Link
                        href={recommended.href}
                        className="flex items-center gap-2 rounded-xl bg-primary px-6 py-3 text-sm font-bold text-white shadow-sm transition-all hover:brightness-105 active:scale-[0.97] max-md:rounded-lg max-md:px-4 max-md:py-2.5 max-md:text-xs"
                      >
                        Start
                        <ArrowRight size={16} weight="bold" className="max-md:size-[13px]" />
                      </Link>
                    </div>
                  </>
                )}
              </div>
            </Card>

            {/* Daily Challenge */}
            <Card>
              <div className="flex items-center justify-between border-b border-border/30 px-6 py-4 max-md:px-3.5 max-md:py-2.5">
                <div className="flex items-center gap-2.5 max-md:gap-2">
                  <div className="flex h-6 w-6 items-center justify-center rounded-md bg-coral/10 max-md:h-5 max-md:w-5">
                    <Target size={12} weight="duotone" className="text-coral" />
                  </div>
                  <span className="text-sm font-bold text-foreground max-md:text-xs">Daily Challenge</span>
                </div>
                {!loadingChallenges && displayChallenges.length > 0 && (
                  <span className="rounded-full bg-coral/10 px-3 py-0.5 text-[10px] font-bold text-coral">
                    +{displayChallenges.reduce((sum, c) => sum + c.xp, 0)} XP
                  </span>
                )}
              </div>

              <div className="p-6 max-md:p-3.5">
                <div className="grid grid-cols-3 gap-3 max-md:flex max-md:gap-2.5 max-md:overflow-x-auto max-md:[scrollbar-width:none] max-md:[-ms-overflow-style:none] max-md:[&::-webkit-scrollbar]:hidden max-md:-mx-3.5 max-md:px-3.5 max-md:pb-1">
                  {loadingChallenges ? (
                    [1, 2, 3].map((i) => (
                      <div key={i} className="animate-pulse rounded-xl bg-surface/40 p-4 max-md:min-w-[200px] max-md:flex-shrink-0 max-md:p-3">
                        <div className="h-10 w-10 rounded-xl bg-surface max-md:h-8 max-md:w-8" />
                        <div className="mt-3 h-4 w-28 rounded-lg bg-surface max-md:mt-2" />
                        <div className="mt-2 h-3 w-20 rounded-lg bg-surface" />
                        <div className="mt-3 h-2 w-full rounded-full bg-surface" />
                      </div>
                    ))
                  ) : (
                    displayChallenges.map((task) => {
                      const pct = task.done ? 100 : Math.round((task.progress / task.goal) * 100);
                      return (
                        <Link
                          key={task.id}
                          href={challengeHref(task)}
                          className={`group relative flex flex-col items-start gap-3 rounded-xl p-4 transition-all hover:-translate-y-0.5 max-md:min-w-[200px] max-md:flex-shrink-0 max-md:gap-2 max-md:rounded-lg max-md:p-3 ${
                            task.done
                              ? "bg-primary/[0.05] ring-1 ring-primary/15 hover:ring-primary/25"
                              : "bg-surface/40 ring-1 ring-transparent hover:bg-surface/70 hover:ring-primary/20"
                          }`}
                        >
                          {task.done && (
                            <div className="absolute top-3 right-3 max-md:top-2 max-md:right-2">
                              <CheckCircle size={20} weight="fill" className="text-primary max-md:size-[16px]" />
                            </div>
                          )}
                          <div className={`flex h-10 w-10 items-center justify-center rounded-xl ${task.bg} max-md:h-8 max-md:w-8 max-md:rounded-lg`}>
                            {task.icon === "MathOperations" && <MathOperations size={20} weight="duotone" className={task.color} />}
                            {task.icon === "BookOpen" && <BookOpen size={20} weight="duotone" className={task.color} />}
                            {task.icon === "PencilLine" && <PencilLine size={20} weight="duotone" className={task.color} />}
                          </div>
                          <div className="w-full">
                            <p className={`text-sm font-bold max-md:text-xs ${task.done ? "text-primary" : "text-foreground"}`}>{task.title}</p>
                            <p className="mt-0.5 text-xs text-muted max-md:text-[10px]">{task.desc}</p>
                          </div>
                          <div className="w-full space-y-1.5 max-md:space-y-1">
                            <div className="relative h-1.5 w-full overflow-hidden rounded-full bg-border">
                              <div
                                className={`h-full rounded-full transition-all duration-700 ${task.done ? "bg-primary" : "bg-amber-400"}`}
                                style={{ width: `${pct}%` }}
                              />
                            </div>
                            <div className="flex items-center justify-between">
                              <span className="text-[10px] text-muted">
                                {task.done ? "Complete" : `${task.progress}/${task.goal}`}
                              </span>
                              <span className="flex items-center gap-0.5 text-[11px] font-bold text-amber-500">
                                <Star size={11} weight="fill" />
                                +{task.xp} XP
                              </span>
                            </div>
                          </div>
                        </Link>
                      );
                    })
                  )}
                </div>
              </div>
            </Card>

            {/* Band Readiness */}
            <Card>
              <div className="flex items-center justify-between border-b border-border/30 px-6 py-4 max-md:px-3.5 max-md:py-2.5">
                <div className="flex items-center gap-2.5 max-md:gap-2">
                  <div className="flex h-6 w-6 items-center justify-center rounded-md bg-blue-500/10 max-md:h-5 max-md:w-5">
                    <ChartLineUp size={13} weight="duotone" className="text-blue-500" />
                  </div>
                  <span className="text-sm font-bold text-foreground max-md:text-xs">Band Readiness</span>
                </div>
                {targetBand ? (
                  <span className="rounded-full bg-primary/10 px-3 py-0.5 text-[10px] font-bold text-primary">
                    Goal {targetBand.toFixed(1)}
                  </span>
                ) : (
                  <Link href="/profile" className="text-[11px] font-semibold text-primary transition-colors hover:text-primary-hover">
                    Set goal
                  </Link>
                )}
              </div>

              <div className="p-6 max-md:p-3.5">
                {loadingCourse ? (
                  <div className="animate-pulse space-y-4">
                    {[1, 2, 3, 4].map((i) => (
                      <div key={i} className="h-9 w-full rounded-lg bg-surface" />
                    ))}
                  </div>
                ) : (
                  <div className="flex flex-col gap-4 max-md:gap-3">
                    {SKILLS.map((s) => {
                      const band = skillBands[s.key];
                      const pct = band != null ? (band / 9) * 100 : 0;
                      const targetPct = targetBand ? (targetBand / 9) * 100 : null;
                      const Icon = s.icon;
                      return (
                        <div key={s.key} className="flex items-center gap-3 max-md:gap-2.5">
                          <div className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-surface ${s.tint} max-md:h-8 max-md:w-8`}>
                            <Icon size={18} weight="duotone" className="max-md:size-[15px]" />
                          </div>
                          <div className="min-w-0 flex-1">
                            <div className="mb-1 flex items-center justify-between">
                              <span className="text-xs font-bold text-foreground max-md:text-[11px]">{s.label}</span>
                              <span className={`text-xs font-black tabular-nums ${band != null ? "text-foreground" : "text-muted"}`}>
                                {band != null ? `Band ${band.toFixed(1)}` : "—"}
                              </span>
                            </div>
                            <div className="relative h-2 w-full overflow-hidden rounded-full bg-border">
                              <div className={`h-full rounded-full ${s.bar} transition-all duration-700`} style={{ width: `${pct}%` }} />
                              {targetPct != null && (
                                <span className="absolute top-1/2 z-10 h-3 w-0.5 -translate-y-1/2 rounded bg-foreground/50" style={{ left: `${targetPct}%` }} />
                              )}
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}

                {!loadingCourse && (
                  <p className="mt-4 text-center text-[11px] leading-relaxed text-muted max-md:mt-3">
                    {attemptedCount === 0
                      ? "Complete a Listening or Reading test to see your bands here."
                      : targetBand
                        ? <>The marker is your <span className="font-semibold text-foreground">Band {targetBand.toFixed(1)}</span> goal · Writing &amp; Speaking bands arrive with AI grading.</>
                        : "Set a target band to track your gap · Writing & Speaking bands arrive with AI grading."}
                  </p>
                )}
              </div>
            </Card>
          </div>

          {/* ── RIGHT COLUMN (4 cols) ── */}
          <div className="col-span-4 flex flex-col gap-5 max-md:col-span-1 max-md:gap-3">

            {/* Streak & Daily Rewards (merged) */}
            <Card>
              {loadingProfile ? (
                <div className="animate-pulse p-6 max-md:p-3.5">
                  <div className="flex items-center justify-between">
                    <div className="h-10 w-16 rounded-lg bg-surface max-md:h-8" />
                    <div className="h-6 w-20 rounded-full bg-surface" />
                  </div>
                  <div className="mt-3 h-4 w-48 rounded-lg bg-surface max-md:mt-2" />
                  <div className="mt-5 grid grid-cols-7 gap-2 max-md:mt-3">
                    {[1, 2, 3, 4, 5, 6, 7].map((i) => (
                      <div key={i} className="flex flex-col items-center gap-1.5">
                        <div className="h-9 w-9 rounded-full bg-surface max-md:h-8 max-md:w-8" />
                        <div className="h-2.5 w-5 rounded bg-surface" />
                      </div>
                    ))}
                  </div>
                </div>
              ) : (
                <>
                  <div className="px-6 pt-6 pb-4 max-md:px-3.5 max-md:pt-3.5 max-md:pb-3">
                    <div className="flex items-center justify-between">
                      <div className="flex items-baseline gap-1.5">
                        <span className="text-4xl font-black text-amber-500 max-md:text-3xl">{profile?.streak || 0}</span>
                        <Flame size={24} weight="fill" className="text-amber-500 max-md:size-[20px]" />
                      </div>
                      <span className="rounded-full bg-amber-100/60 px-3 py-1 text-xs font-bold text-amber-600">
                        day streak
                      </span>
                    </div>
                    <p className="mt-2 text-sm text-muted max-md:mt-1 max-md:text-xs">
                      {problemsSolvedToday >= streakRequirement ? (
                        <span className="flex items-center gap-1.5 font-bold text-primary">
                          <CheckCircle size={14} weight="fill" />
                          Streak secured for today!
                        </span>
                      ) : (
                        <>
                          Solve <span className="font-bold text-foreground">{streakRequirement - problemsSolvedToday} more problem{streakRequirement - problemsSolvedToday !== 1 ? "s" : ""}</span> to keep your streak
                        </>
                      )}
                    </p>

                    {/* Streak freezes */}
                    <div className="mt-3 flex items-center gap-2 text-xs text-muted max-md:mt-2 max-md:text-[11px]">
                      <Sparkle size={14} weight="duotone" className="text-blue" />
                      <span>
                        <span className="font-bold text-foreground">{profile?.streakFreezes || 0}</span> streak freeze{profile?.streakFreezes === 1 ? '' : 's'} available
                      </span>
                    </div>
                  </div>

                  {/* 7-day reward track */}
                  <div className="border-t border-border/30 px-6 py-4 max-md:px-3.5 max-md:py-3">
                    <div className="mb-3 flex items-center justify-between max-md:mb-2">
                      <span className="text-xs font-bold text-foreground max-md:text-[11px]">Daily Rewards</span>
                      <span className="text-[10px] font-bold text-muted">Day {currentDayOfWeek}/7</span>
                    </div>
                    <div className="grid grid-cols-7 gap-2 max-md:gap-1.5">
                      {dynamicLoginRewards.map((day) => (
                        <div key={day.day} className="flex flex-col items-center">
                          <div className={`relative flex h-10 w-10 items-center justify-center rounded-full transition-all max-md:h-8 max-md:w-8 ${
                            day.claimed
                              ? "bg-primary/10 ring-1 ring-primary/20"
                              : day.today
                                ? "bg-white ring-2 ring-primary shadow-sm"
                                : "bg-surface/60 opacity-40"
                          }`}>
                            {day.claimed ? (
                              <CheckCircle size={20} weight="fill" className="text-primary max-md:size-[16px]" />
                            ) : (
                              <day.icon size={18} weight="duotone" className={`${day.color} max-md:size-[14px]`} />
                            )}
                            {day.today && !day.claimed && (
                              <span className="absolute -top-0.5 -right-0.5 h-2.5 w-2.5 rounded-full bg-primary" />
                            )}
                          </div>
                          <span className={`mt-1 text-[9px] whitespace-nowrap font-bold max-md:text-[8px] ${
                            day.today && !day.claimed ? "text-foreground" : day.claimed ? "text-muted line-through" : "text-muted"
                          }`}>
                            {day.reward}
                          </span>
                        </div>
                      ))}
                    </div>

                    {dynamicLoginRewards.some(d => d.today && !d.claimed) && (
                      <button
                        onClick={() => handleClaimReward()}
                        disabled={claiming}
                        className="mt-3 flex w-full items-center justify-center gap-2 rounded-xl bg-primary py-2.5 text-sm font-bold text-white shadow-sm transition-all hover:brightness-105 active:scale-[0.98] disabled:opacity-50 max-md:mt-2.5 max-md:rounded-lg max-md:py-2 max-md:text-xs"
                      >
                        {claiming ? "Claiming..." : "Claim Today's Reward"}
                        <Gift size={16} weight="fill" className="max-md:size-[14px]" />
                      </button>
                    )}

                    {dynamicLoginRewards.every(d => !d.today || d.claimed) && (
                      <p className="mt-2.5 text-center text-[11px] text-muted max-md:mt-2 max-md:text-[10px]">
                        {hasClaimedToday
                          ? <>Claimed! Come back tomorrow <span className="font-bold text-primary">for more</span></>
                          : <>Log in daily to claim rewards</>}
                      </p>
                    )}
                  </div>
                </>
              )}
            </Card>

            {/* Leaderboard (compact) */}
            <Card>
              <div className="flex items-center justify-between border-b border-border/30 px-6 py-4 max-md:px-3.5 max-md:py-2.5">
                <div className="flex items-center gap-2.5 max-md:gap-2">
                  <div className="flex h-6 w-6 items-center justify-center rounded-md bg-amber-500/10 max-md:h-5 max-md:w-5">
                    <Trophy size={12} weight="duotone" className="text-amber-500" />
                  </div>
                  <span className="text-sm font-bold text-foreground max-md:text-xs">Leaderboard</span>
                </div>
              </div>

              <div className="px-3 py-2 max-md:px-1.5 max-md:py-1">
                {loadingLeaderboard ? (
                  <div className="space-y-1 py-1">
                    {[1, 2, 3].map((i) => (
                      <div key={i} className="flex animate-pulse items-center gap-3 rounded-xl px-3 py-2.5">
                        <div className="h-7 w-7 rounded-full bg-surface" />
                        <div className="h-8 w-8 rounded-full bg-surface" />
                        <div className="flex-1">
                          <div className="h-3.5 w-24 rounded-lg bg-surface" />
                        </div>
                        <div className="h-3 w-14 rounded-lg bg-surface" />
                      </div>
                    ))}
                  </div>
                ) : compactLeaderboard.length === 0 ? (
                  <div className="py-8 text-center text-sm font-medium text-muted">
                    No leaderboard data yet
                  </div>
                ) : (
                  compactLeaderboard.map((user) => (
                    <div
                      key={user.rank}
                      className={`flex items-center gap-3 rounded-xl px-3 py-2.5 transition-colors max-md:gap-2 max-md:rounded-lg max-md:px-2 max-md:py-2 ${
                        user.isYou
                          ? "bg-primary/[0.04]"
                          : ""
                      }`}
                    >
                      {user.rank === 1 ? (
                        <div className="flex h-7 w-7 items-center justify-center">
                          <Trophy size={20} weight="fill" className="text-amber-400" />
                        </div>
                      ) : user.rank === 2 ? (
                        <div className="flex h-7 w-7 items-center justify-center">
                          <Medal size={20} weight="fill" className="text-gray-400" />
                        </div>
                      ) : user.rank === 3 ? (
                        <div className="flex h-7 w-7 items-center justify-center">
                          <Medal size={20} weight="fill" className="text-amber-600" />
                        </div>
                      ) : (
                        <span className="flex h-7 w-7 items-center justify-center rounded-full bg-surface text-xs font-black text-muted">
                          {user.rank}
                        </span>
                      )}

                      <div className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full ${user.color} text-xs font-black text-white`}>
                        {user.initial}
                      </div>

                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-1.5">
                          <p className={`truncate text-sm font-bold ${user.isYou ? "text-primary" : "text-foreground"}`}>
                            {user.name}
                          </p>
                          {user.isYou && <span className="text-[10px] font-medium text-muted">(you)</span>}
                          {Number.isFinite(user.change) && user.change !== 0 && (
                            <span className={`flex items-center text-[10px] font-bold ${(user.change ?? 0) > 0 ? "text-primary" : "text-coral"}`}>
                              {(user.change ?? 0) > 0 ? <CaretUp size={10} weight="fill" /> : <CaretDown size={10} weight="fill" />}
                              {Math.abs(user.change ?? 0)}
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="flex items-center gap-1 text-xs font-bold text-amber-500">
                        <Star size={12} weight="fill" />
                        {(user.isYou ? (profile?.xp || 0) : (user.xp || 0)).toLocaleString()}
                      </div>
                    </div>
                  ))
                )}
              </div>

              <div className="border-t border-border/30 px-6 py-3 text-center max-md:px-3.5 max-md:py-2">
                <Link href="/profile" className="text-xs font-bold text-primary transition-colors hover:text-primary-hover max-md:text-[11px]">
                  View your profile
                </Link>
              </div>
            </Card>

            {/* Premium CTA */}
            <Card className="p-6 max-md:p-3.5">
              <div className="flex items-center gap-2">
                <Sparkle size={20} weight="fill" className="text-amber-500 max-md:size-[16px]" />
                <span className="text-sm font-black text-amber-700 max-md:text-xs">Premium</span>
              </div>
              <p className="mt-2 text-sm leading-relaxed text-muted max-md:mt-1 max-md:text-xs max-md:leading-snug">
                Unlock all lessons and learn faster
              </p>
              <button className="mt-4 flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-amber-500 to-orange-500 py-2.5 text-sm font-bold text-white shadow-sm transition-all hover:brightness-105 active:scale-[0.97] max-md:mt-2.5 max-md:rounded-lg max-md:py-2 max-md:text-xs">
                Go Premium
                <ArrowRight size={14} weight="bold" />
              </button>
            </Card>
          </div>
        </div>
      </main>
    </div>
  );
}

/* ── Reusable Components ── */

function StatPill({
  icon: Icon,
  iconClass,
  bgClass,
  textClass,
  children,
}: {
  icon: React.ElementType;
  iconClass: string;
  bgClass: string;
  textClass: string;
  children: React.ReactNode;
}) {
  return (
    <div className={`flex items-center gap-1.5 rounded-full border ${bgClass} px-3 py-1.5 max-md:flex-1 max-md:justify-center max-md:gap-1 max-md:border-0 max-md:bg-transparent max-md:px-2 max-md:py-1.5`}>
      <Icon size={14} weight="fill" className={`${iconClass} max-md:size-[16px]`} />
      <span className={textClass}>{children}</span>
    </div>
  );
}

function GoalCard({
  icon: Icon,
  iconBg,
  iconClass,
  glow,
  label,
  children,
}: {
  icon: React.ElementType;
  iconBg: string;
  iconClass: string;
  glow: string;
  label: string;
  children: React.ReactNode;
}) {
  return (
    <div className="group relative overflow-hidden rounded-2xl bg-white p-5 ring-1 ring-black/[0.04] shadow-[0_1px_3px_rgba(0,0,0,0.04),0_10px_30px_-14px_rgba(0,0,0,0.15)] transition-all duration-300 hover:-translate-y-1 hover:shadow-[0_1px_3px_rgba(0,0,0,0.04),0_20px_44px_-16px_rgba(0,0,0,0.22)] max-md:rounded-xl max-md:p-3.5">
      <div className={`pointer-events-none absolute -right-6 -top-8 h-24 w-24 rounded-full bg-gradient-to-b ${glow} to-transparent blur-2xl`} />
      <div className="relative">
        <div className="mb-3 flex items-center gap-2 max-md:mb-2.5">
          <div className={`flex h-7 w-7 items-center justify-center rounded-lg ${iconBg} max-md:h-6 max-md:w-6`}>
            <Icon size={15} weight="duotone" className={`${iconClass} max-md:size-[13px]`} />
          </div>
          <span className="text-[10px] font-bold uppercase tracking-wider text-muted max-md:text-[9px]">{label}</span>
        </div>
        {children}
      </div>
    </div>
  );
}

function ProgressBar({ pct, barClass }: { pct: number; barClass: string }) {
  return (
    <div className="h-2 w-full overflow-hidden rounded-full bg-border/80">
      <div className={`h-full rounded-full ${barClass} transition-all duration-700`} style={{ width: `${pct}%` }} />
    </div>
  );
}

function StudyGraph({ data, goal }: { data: { date: string; label: string; minutes: number }[]; goal: number }) {
  const max = Math.max(goal, ...data.map((d) => d.minutes), 1);
  return (
    <div className="flex h-[52px] items-end justify-between gap-1.5 max-md:h-[46px]">
      {data.map((d, i) => {
        const isToday = i === data.length - 1;
        const h = d.minutes > 0 ? Math.max(12, (d.minutes / max) * 100) : 6;
        return (
          <div key={d.date} className="flex h-full flex-1 flex-col items-center justify-end gap-1">
            <div
              className={`w-full rounded-[3px] transition-all duration-500 ${
                isToday ? "bg-blue-500" : d.minutes > 0 ? "bg-blue-300" : "bg-border"
              }`}
              style={{ height: `${h}%` }}
              title={`${d.label}: ${d.minutes} min`}
            />
            <span className={`text-[8px] font-bold leading-none ${isToday ? "text-blue-600" : "text-muted/70"}`}>
              {d.label[0]}
            </span>
          </div>
        );
      })}
    </div>
  );
}

function SetLink({ children }: { children: React.ReactNode }) {
  return (
    <Link
      href="/profile"
      className="inline-flex items-center gap-1 text-sm font-bold text-primary transition-colors hover:text-primary-hover"
    >
      {children} <ArrowRight size={13} weight="bold" />
    </Link>
  );
}

function Card({ className = "", children }: { className?: string; children: React.ReactNode }) {
  return (
    <div className={`overflow-hidden rounded-2xl bg-white shadow-[0_1px_3px_rgba(0,0,0,0.04),0_4px_12px_rgba(0,0,0,0.03)] ring-1 ring-black/[0.03] max-md:rounded-xl ${className}`}>
      {children}
    </div>
  );
}
