"use client";

import Navbar from "@/components/Navbar";
import Link from "next/link";
import { toast } from "@/lib/toast";
import {
  Lightning,
  ChartLineUp,
  ArrowRight,
  Star,
  Target,
  Clock,
  BookOpen,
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
  Polygon,
  Trophy,
} from "@phosphor-icons/react";

import { useState, useEffect, useMemo, Fragment } from "react";
import dynamic from "next/dynamic";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import type { PlanTask, TaskMap, TaskType } from "@/lib/planner/plan";
import { isRetiredPlanTaskHref } from "@/data/cambridge/retired";
import AnimatedNumber from "@/components/AnimatedNumber";
import { RoleBadge } from "@/components/RoleBadge";
import LevelUpWatcher from "@/components/LevelUpWatcher";
import type { OnboardingValues } from "@/components/OnboardingModal";
import { levelFromXp } from "@/lib/levels";
import { useXpPill } from "@/context/XpPillContext";
import { useAuth } from "@/context/AuthContext";
import { fetchWithSessionRetry } from "@/lib/session-client";
import { localDateString } from "@/lib/local-day";
import {
  rewardPhaseForStreak,
  rewardSlotsForPhase,
} from "@/lib/daily-rewards";
import { DRILL_TYPES, LISTENING_DRILL_TYPES } from "@/data/drills/constants";
// Vocabulary library summary (real deck word counts; SRS progress not tracked
// yet) — from deck-stats, not ./data, to keep word lists out of this bundle.
import {
  DECK_STATS,
  VOCAB_DECK_COUNT,
  VOCAB_MAX_DECK,
  VOCAB_TOTAL_WORDS,
} from "@/app/vocabulary/deck-stats";

// Modals are closed by default — load only when opened.
const AchievementsModal = dynamic(() => import("@/components/AchievementsModal"), {
  ssr: false,
});
const OnboardingModal = dynamic(() => import("@/components/OnboardingModal"), {
  ssr: false,
});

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
  currentBand?: number;
  focusSkills?: string[];
  weeklyXpGoal?: number;
  dailyMinGoal?: number;
  onboarded?: boolean;
  isPro?: boolean;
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

// Presentation for a planner task type (Today's Route pulls one from the plan).
const TASK_PRESENTATION: Record<TaskType, { label: string; icon: React.ElementType; tint: string }> = {
  listening: { label: "Listening", icon: Headphones, tint: "text-violet-500" },
  reading: { label: "Reading", icon: BookOpen, tint: "text-blue-500" },
  writing: { label: "Writing", icon: PencilLine, tint: "text-coral" },
  speaking: { label: "Speaking", icon: Microphone, tint: "text-emerald-500" },
  vocab: { label: "Vocabulary", icon: BookOpen, tint: "text-amber-500" },
};

// Permanent border tint per skill/task type (matches the icon color).
const SKILL_BORDER = {
  reading: "border-blue-500/15 hover:border-blue-500/30",
  listening: "border-violet-500/15 hover:border-violet-500/30",
  writing: "border-coral/15 hover:border-coral/30",
  speaking: "border-emerald-500/15 hover:border-emerald-500/30",
  vocab: "border-amber-500/15 hover:border-amber-500/30",
} as const;

const CHALLENGE_BORDER: Record<HomeChallenge["category"], string> = SKILL_BORDER;

type HomeChallenge = {
  id: string;
  category: "reading" | "listening" | "writing" | "speaking";
  title: string;
  desc: string;
  href: string;
  icon: "BookOpen" | "Headphones" | "PencilLine" | "Microphone";
  color: string;
  bg: string;
  xp: number;
  personalized?: boolean;
};

type ChallengeProgress = {
  done: number;
  total: number;
  completed: {
    id: string;
    title: string;
    category: HomeChallenge["category"];
    scoreLabel: string;
    xpEarned: number;
  }[];
};

type SkillMeta = {
  n: number;
  fullN: number;
  updatedAt: string | null;
};

// ── Practice accuracy ───────────────────────────────────────────────────────
// Two lenses, both wired to real practice_sessions via /api/home:
//   · objective question types (drill accuracy %, Listening & Reading)
//   · band criteria (averaged Writing & Speaking descriptor bands)
// When a lens has no real data yet, a clearly-labelled sample is shown instead.
type PerfUnit = "percent" | "band";
type PerfItem = {
  label: string;
  /** accuracy % (0–100) when unit="percent"; band (0–9) when unit="band". */
  value: number;
  unit: PerfUnit;
  /** Sample size — questions answered, or graded sessions for criteria. */
  attempts: number;
  /** Where to drill this question type, when one exists. */
  href?: string;
};

// QuestionType slug → { label, drill slug }. Reading labels win over listening
// where a type exists in both (they describe the same skill).
const QT_META: Record<string, { label: string; slug: string }> = (() => {
  const m: Record<string, { label: string; slug: string }> = {};
  for (const t of [...LISTENING_DRILL_TYPES, ...DRILL_TYPES]) {
    m[t.type] = { label: t.label, slug: t.slug };
  }
  return m;
})();
function prettifyType(raw: string): string {
  return raw.replace(/[_-]+/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
}

// Below this many samples a row is real but too thin to trust — flagged, not hidden.
const LOW_SAMPLE = 5;

// Normalise any item to a 0–100 bar fill + a strength tier for colour.
function perfFill(it: PerfItem): number {
  return it.unit === "band" ? Math.round((it.value / 9) * 100) : it.value;
}
function perfStrength(it: PerfItem): "strong" | "mid" | "weak" {
  if (it.unit === "band") {
    if (it.value >= 7) return "strong";
    if (it.value >= 5.5) return "mid";
    return "weak";
  }
  if (it.value >= 80) return "strong";
  if (it.value >= 60) return "mid";
  return "weak";
}
function perfColor(it: PerfItem): { bar: string; text: string } {
  const s = perfStrength(it);
  if (s === "strong") return { bar: "bg-primary", text: "text-primary" };
  if (s === "mid") return { bar: "bg-amber-500", text: "text-amber-600" };
  return { bar: "bg-coral", text: "text-coral" };
}
function perfLabelValue(it: PerfItem): string {
  return it.unit === "band" ? it.value.toFixed(1) : `${it.value}%`;
}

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
  challenges: HomeChallenge[];
  challengeProgress?: ChallengeProgress;
  dailyActivity?: { problemsSolved?: number; lessonsCompleted?: number };
  skillBands?: Record<SkillKey, number | null>;
  skillMeta?: Record<SkillKey, SkillMeta>;
  overallBand?: number | null;
  recentSessions?: RecentSession[];
  practiceAccuracy?: {
    questionTypes: { type: string; accuracy: number; attempts: number; sessions: number }[];
    criteria: { name: string; band: number; samples: number }[];
  };
  weeklyXp?: number;
  dailyMinutes?: number;
  dailyStudy?: { date: string; label: string; minutes: number }[];
  /** Server's tz-aware calendar day + zone — authoritative for streak/claim state. */
  localDate?: string;
  timezone?: string;
  /** Embedded so Today's Route doesn't wait on a second /api/planner fetch. */
  planner?: { tasks?: TaskMap; config?: unknown };
};

type HomeClientProps = {
  /** Server-loaded payload from session cookie — paints before client auth. */
  initialData?: HomeQueryData | null;
  initialUid?: string | null;
};

function seedRelatedCaches(
  queryClient: ReturnType<typeof useQueryClient>,
  data: HomeQueryData | null | undefined,
) {
  if (!data) return;
  if (data.profile) {
    queryClient.setQueryData(["profile"], {
      ...data.profile,
      dailyActivity: data.dailyActivity ?? { problemsSolved: 0, lessonsCompleted: 0 },
    });
  }
  if (data.planner) {
    // Full PlannerData shape — CalendarPlanner crashes if `profile` is missing
    // (data?.profile.examDate does not short-circuit when profile is undefined).
    queryClient.setQueryData(["planner"], {
      tasks: data.planner.tasks ?? {},
      config: data.planner.config ?? null,
      weakSkills: [],
      profile: {
        targetBand:
          typeof data.profile?.targetBand === "number" ? data.profile.targetBand : null,
        examDate:
          typeof data.profile?.satTestDate === "string" ? data.profile.satTestDate : null,
      },
    });
  }
}

// Short motivational tails — one is picked at random on every visit so the
// greeting feels fresh. Written to read naturally after "… to test day —".
const MOTIVATION_QUOTES = [
  "make today count.",
  "small steps every day add up.",
  "consistency beats intensity.",
  "progress, not perfection.",
  "one session closer to your goal.",
  "show up — future you is watching.",
  "the band you want is built one day at a time.",
  "discipline today, freedom tomorrow.",
  "every question you practise pays off.",
  "keep going — you're closer than you think.",
] as const;

export default function HomeClient({
  initialData = null,
  initialUid = null,
}: HomeClientProps) {
  const queryClient = useQueryClient();
  const { showXp } = useXpPill();
  const { user, sessionSyncing, loading: authLoading } = useAuth();

  // Seed React Query once from RSC so first client paint already has data.
  useEffect(() => {
    if (!initialData || !initialUid) return;
    queryClient.setQueryData(["home", initialUid], initialData);
    seedRelatedCaches(queryClient, initialData);
  }, [initialData, initialUid, queryClient]);

  const homeUid = user?.uid ?? initialUid ?? null;

  const { data: homeData, isLoading, isFetching } = useQuery({
    queryKey: ["home", homeUid],
    queryFn: async () => {
      // Session-retrying fetch: if the localStorage mint stamp is fresh but
      // the cookie is gone (cleared cookies, early expiry), one 401 triggers a
      // re-mint + retry instead of stranding the dashboard.
      const res = await fetchWithSessionRetry("/api/home", {
        cache: "no-store",
        headers: { "Cache-Control": "no-cache" },
      });
      if (!res.ok) return null;
      const data = (await res.json()) as HomeQueryData;
      seedRelatedCaches(queryClient, data);
      return data;
    },
    // Use SSR payload immediately; still allow fetch after client auth settles.
    initialData: initialData && homeUid === initialUid ? initialData : undefined,
    initialDataUpdatedAt: initialData && homeUid === initialUid ? Date.now() : undefined,
    enabled: !!homeUid && (!!user ? !sessionSyncing : !!initialData),
    staleTime: 5 * 60 * 1000,
    // Instant paint when revisiting home with cached data (stale is fine).
    placeholderData: (prev) => prev,
    refetchOnWindowFocus: false,
  });

  // Keep Skill balance / Daily Challenge / accuracy live after every practice
  // write (exams, drills, speaking cue card). Fired from recordPracticeSession.
  useEffect(() => {
    if (!user) return;
    const onSession = () => {
      void queryClient.invalidateQueries({
        queryKey: ["home", user.uid],
        refetchType: "active",
      });
      void queryClient.invalidateQueries({ queryKey: ["profile"] });
      void queryClient.invalidateQueries({ queryKey: ["planner"] });
    };
    window.addEventListener("get9:session-recorded", onSession);
    return () => window.removeEventListener("get9:session-recorded", onSession);
  }, [user, queryClient]);

  // Prefer planner embedded in /api/home; fall back to /api/planner only if the
  // home payload is old/cached without `planner` (transition / partial cache).
  const { data: plannerData } = useQuery<{ tasks?: TaskMap }>({
    queryKey: ["planner"],
    queryFn: async () => {
      const res = await fetchWithSessionRetry("/api/planner");
      if (!res.ok) return { tasks: {} as TaskMap };
      return res.json();
    },
    enabled: !!user && !sessionSyncing && homeData != null && homeData.planner == null,
    staleTime: 5 * 60 * 1000,
    refetchOnWindowFocus: false,
  });
  const plannerTasks = useMemo<TaskMap>(() => {
    return (
      homeData?.planner?.tasks ??
      plannerData?.tasks ??
      ({} as TaskMap)
    );
  }, [homeData?.planner?.tasks, plannerData?.tasks]);

  const profile = homeData?.profile ?? null;
  // Server's tz-aware calendar day (Asia/Tashkent by default) — must match how
  // the API stores claimedRewards / lastLoginDate, or claim state desyncs near
  // local midnight. Never derive "today" from UTC here.
  const todayStr = homeData?.localDate ?? localDateString(homeData?.timezone);
  const skillBands = useMemo<Record<SkillKey, number | null>>(() => {
    return (
      homeData?.skillBands ?? {
        listening: null,
        reading: null,
        writing: null,
        speaking: null,
      }
    );
  }, [homeData?.skillBands]);
  const skillMeta = useMemo(
    () => homeData?.skillMeta ?? null,
    [homeData?.skillMeta],
  );
  const overallBand = homeData?.overallBand ?? null;
  const recentSessions = useMemo(() => homeData?.recentSessions ?? [], [homeData?.recentSessions]);
  const challengeProgress = homeData?.challengeProgress;

  // ── Practice accuracy — real sessions only (no sample placeholders) ──
  const perf = useMemo(() => {
    const pa = homeData?.practiceAccuracy;
    const realLR: PerfItem[] = (pa?.questionTypes ?? []).map((q) => {
      const meta = QT_META[q.type];
      return {
        label: meta?.label ?? prettifyType(q.type),
        value: q.accuracy,
        unit: "percent" as const,
        attempts: q.attempts,
        href: meta ? `/drills/${meta.slug}` : undefined,
      };
    });
    const realWS: PerfItem[] = (pa?.criteria ?? []).map((c) => ({
      label: c.name,
      value: c.band,
      unit: "band" as const,
      attempts: c.samples,
    }));
    const focus = realLR.length > 0
      ? [...realLR].sort((a, b) => a.value - b.value).find((i) => i.href && i.attempts >= LOW_SAMPLE)
        ?? [...realLR].sort((a, b) => a.value - b.value).find((i) => i.href)
      : undefined;
    return {
      lrItems: realLR,
      wsItems: realWS,
      anyReal: realLR.length > 0 || realWS.length > 0,
      focus,
    };
  }, [homeData?.practiceAccuracy]);

  // ── First-run onboarding ──
  // Shown once to a new user to personalise their plan (target band, current
  // level, exam date, focus skills, study commitment). `onboardDismissed` hides
  // it instantly on finish/skip while the profile refetch lands.
  const [onboardDismissed, setOnboardDismissed] = useState(false);

  // Rotate the motivational tail once per visit. Start from a stable index for
  // SSR/first paint (no hydration mismatch), then randomise on the client.
  const [quoteIdx, setQuoteIdx] = useState(0);
  useEffect(() => {
    setQuoteIdx(Math.floor(Math.random() * MOTIVATION_QUOTES.length));
  }, []);
  const motivation = MOTIVATION_QUOTES[quoteIdx];
  const needsOnboarding =
    !!user &&
    !sessionSyncing &&
    !!profile &&
    profile.onboarded !== true &&
    !onboardDismissed;

  const persistOnboarding = async (patch: Record<string, unknown>) => {
    setOnboardDismissed(true);
    // Patch the cached profile locally instead of invalidating ["home"], which
    // would refetch the heaviest endpoint just to reflect a few profile fields.
    queryClient.setQueryData<HomeQueryData>(["home", user?.uid ?? null], (old) =>
      old ? { ...old, profile: { ...old.profile, ...patch } } : old,
    );
    try {
      await fetch("/api/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify(patch),
      });
    } catch {
      /* fire-and-forget: a failed write must not trap the user behind the modal */
    }
  };

  const handleOnboardComplete = async (v: OnboardingValues) => {
    await persistOnboarding({
      targetBand: v.targetBand,
      currentBand: v.currentBand,
      ...(v.satTestDate ? { satTestDate: v.satTestDate } : {}),
      focusSkills: v.focusSkills,
      weeklyXpGoal: v.weeklyXpGoal,
      dailyMinGoal: v.dailyMinGoal,
      onboarded: true,
    });
  };

  const handleOnboardSkip = async () => {
    await persistOnboarding({ onboarded: true });
  };

  const targetBand = typeof profile?.targetBand === "number" ? profile.targetBand : 8.0;
  const testDate = profile?.satTestDate || null;
  const daysUntilTest = useMemo<number | null>(() => {
    if (testDate) {
      return Math.max(0, Math.ceil((new Date(testDate).getTime() - Date.now()) / 86_400_000));
    }
    return null; // No test date set yet — render the "Set test date" empty state.
  }, [testDate]);

  const formattedTestDate = useMemo<string | null>(() => {
    if (testDate) {
      return new Date(testDate).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
    }
    return null;
  }, [testDate]);

  // Today's Route — first usable task from the study plan for today.
  // Skip retired catalog links (e.g. removed "101" books still in old plans).
  const todayTask = useMemo<PlanTask | null>(() => {
    const tasks = plannerTasks ?? {};
    const now = new Date();
    const todayISO = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
    const day = tasks[todayISO] ?? [];
    return day.find((t) => !isRetiredPlanTaskHref(t.href)) ?? null;
  }, [plannerTasks]);

  // Fallback when there's no plan for today — nudge the weakest / unassessed skill.
  const recommended = useMemo(() => {
    const withBand = SKILLS.map((s) => ({ ...s, band: skillBands[s.key] ?? null }));
    const untried = withBand.find((s) => s.band === null);
    if (untried) return untried;
    return withBand.reduce((min, s) => ((s.band as number) < (min.band as number) ? s : min));
  }, [skillBands]);
  const attemptedCount = SKILLS.filter((s) => skillBands[s.key] !== null).length;

  // ── Goals grid data ──
  const weeklyXp = homeData?.weeklyXp ?? 0;

  // Always render a 7-day axis; fill each day from real study data (0 if none).
  const dailyStudy = useMemo(() => {
    const byDate = new Map((homeData?.dailyStudy ?? []).map((d) => [d.date, d.minutes]));
    const DOW = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
    const base = new Date();
    return Array.from({ length: 7 }, (_, idx) => {
      const d = new Date();
      d.setDate(base.getDate() - (6 - idx));
      const date = d.toISOString().slice(0, 10);
      return { date, label: DOW[d.getDay()], minutes: byDate.get(date) ?? 0 };
    });
  }, [homeData?.dailyStudy]);

  const dailyMinutes = homeData?.dailyMinutes ?? 0;

  const weeklyXpGoal = profile?.weeklyXpGoal || 500;
  const dailyMinGoal = profile?.dailyMinGoal || 30;
  const weeklyXpPct = Math.min(100, Math.round((weeklyXp / weeklyXpGoal) * 100));

  // Progress toward test day across a 180-day prep window.
  const testProgressPct = useMemo(() => {
    if (daysUntilTest == null) return 0;
    return Math.max(4, Math.min(100, 100 - (daysUntilTest / 180) * 100));
  }, [daysUntilTest]);
  const displayChallenges = useMemo(() => homeData?.challenges ?? [], [homeData?.challenges]);
  const problemsSolvedToday: number = homeData?.dailyActivity?.problemsSolved || 0;
  // Skeleton only when we have nothing to show. SSR initialData and client
  // cache both paint immediately; session mint / refetch stay invisible.
  const isHydrating =
    !homeData &&
    (authLoading || sessionSyncing || (!!user && (isLoading || isFetching)));
  const loadingProfile = isHydrating;
  const loadingCourse = isHydrating;
  const loadingChallenges = isHydrating;
  const streakRequirement = 3;

  const [claiming, setClaiming] = useState(false);
  const [achievementsOpen, setAchievementsOpen] = useState(false);

  // Level derived from XP on the client — placeholder until backend owns it.
  const levelInfo = levelFromXp(profile?.xp || 0);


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
        queryClient.setQueryData<HomeQueryData>(["home", user?.uid ?? null], (old) => !old ? old : {
          ...old,
          profile: {
            ...old.profile,
            xp: (old.profile?.xp || 0) + xpGranted,
            // Claiming now also advances the streak server-side — reflect it.
            streak: typeof data.streak === "number" ? data.streak : old.profile?.streak,
            streakFreezes: data.freeze_granted
              ? (old.profile?.streakFreezes || 0) + 1
              : old.profile?.streakFreezes,
            claimedRewards: [...(old.profile?.claimedRewards || []), todayStr],
          },
        });
        if (data.freeze_granted) {
          toast.success("Streak freeze granted!");
        } else {
          showXp(xpGranted, "Daily reward!");
        }
      } else if (data.error === "Already claimed today") {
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

  const claimedRewards = profile?.claimedRewards || [];
  // claimedRewards are local YYYY-MM-DD; tolerate legacy ISO entries.
  const hasClaimedToday = claimedRewards.some(
    (d) => d === todayStr || (typeof d === "string" && d.startsWith(todayStr)),
  );
  const currentStreak = profile?.streak || 1;
  // Progressive track: 1–7 → /7, 8–14 → /14, 15–28 → /28 (then cycles on 28).
  const rewardPhase = rewardPhaseForStreak(currentStreak);
  const currentDayOfWeek = rewardPhase.day;

  const dynamicLoginRewards = rewardSlotsForPhase(rewardPhase.length).map((slot) => {
    const isToday = slot.day === currentDayOfWeek;
    const isPast = slot.day < currentDayOfWeek;
    const isClaimed = isPast || (isToday && hasClaimedToday);
    const special = slot.def.special === true;
    const isFreeze = slot.def.freeze === true;
    const icon = isFreeze ? Shield : special ? Gift : slot.day >= 5 ? Lightning : Star;
    const color = isFreeze
      ? "text-blue-500"
      : special
        ? "text-coral"
        : slot.day >= 6
          ? "text-violet-500"
          : slot.day >= 3
            ? "text-primary"
            : "text-amber-500";
    const bg = isFreeze
      ? "bg-blue-500/10"
      : special
        ? "bg-coral/10"
        : "bg-amber-500/10";
    return {
      day: slot.day,
      reward: slot.label,
      icon,
      color,
      bg,
      special,
      claimed: isClaimed,
      today: isToday,
    };
  });

  return (
    <div className="min-h-screen bg-background text-foreground">
      <Navbar />

      <main className="mx-auto relative max-w-[1200px] px-8 pt-6 pb-24 max-md:px-4 max-md:pt-4 max-md:pb-28">
        {/* Greeting + Stats */}
        <div className="mb-5 flex items-center justify-between gap-4 max-md:mb-4 max-md:flex-col max-md:items-start max-md:gap-2">
          {loadingProfile ? (
            <>
              <div>
                <div className="h-7 w-52 rounded-lg skeleton max-md:h-6 max-md:w-40" />
                <div className="mt-2 h-4 w-44 rounded-lg skeleton max-md:hidden" />
              </div>
              <div className="flex gap-2 max-md:w-full">
                {[1, 2, 3, 4, 5].map((i) => (
                  <div key={i} className="h-8 w-20 rounded-full skeleton max-md:h-7 max-md:flex-1" />
                ))}
              </div>
            </>
          ) : (
            <>
              <div>
                <div className="flex items-center gap-2.5">
                  <h1 className="text-2xl font-black tracking-tight text-foreground max-md:text-lg">
                    Hello, {profile?.displayName?.split(" ")[0] || "Student"}
                  </h1>
                  <RoleBadge isPro={!!profile?.isPro} />
                </div>
                <p className="mt-1 text-sm text-muted max-md:hidden">
                  {daysUntilTest != null
                    ? <>{daysUntilTest} day{daysUntilTest !== 1 ? "s" : ""} to test day — {motivation}</>
                    : `Let's build your IELTS band — ${motivation}`}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2 max-md:w-full max-md:flex-nowrap max-md:justify-between max-md:gap-0 max-md:rounded-xl max-md:border max-md:border-border/60 max-md:bg-white/60 max-md:backdrop-blur-sm max-md:px-1 max-md:py-1">
                <StatPill icon={Star} iconClass="text-amber-500" bgClass="border-amber-200/60 bg-amber-50/80" textClass="text-amber-700">
                  <AnimatedNumber value={profile?.xp || 0} className="text-xs font-black text-amber-700 max-md:text-[11px]" suffix="" />
                </StatPill>
                <div className="hidden max-md:block max-md:h-5 max-md:w-px max-md:bg-border/60" />
                <button
                  onClick={() => setAchievementsOpen(true)}
                  aria-label="View levels and achievements"
                  className="flex cursor-pointer items-center gap-1.5 rounded-full border border-violet-200/60 bg-violet-50/80 px-3 py-1.5 transition-all hover:ring-2 hover:ring-violet-200/70 active:scale-[0.96] max-md:flex-1 max-md:justify-center max-md:gap-1 max-md:border-0 max-md:bg-transparent max-md:px-2 max-md:py-1.5"
                >
                  <Trophy size={14} weight="fill" className="text-violet-500 max-md:size-[16px]" />
                  <span className="text-xs font-black text-violet-700 max-md:text-[11px]">Lv {levelInfo.level}</span>
                </button>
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
              <div key={i} className="h-[136px] rounded-2xl skeleton max-md:h-[116px] max-md:rounded-xl" />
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
                      <p className="mt-1.5 text-[10px] font-medium text-muted">
                        {formattedTestDate}
                      </p>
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
                  <div className="flex items-center gap-5 rounded-xl bg-surface/40 p-5 max-md:gap-3 max-md:p-3">
                    <div className="h-16 w-16 shrink-0 rounded-2xl skeleton max-md:h-11 max-md:w-11 max-md:rounded-xl" />
                    <div className="flex-1 space-y-3 max-md:space-y-2">
                      <div className="h-3 w-24 rounded-lg skeleton" />
                      <div className="h-5 w-44 rounded-lg skeleton max-md:h-4 max-md:w-32" />
                      <div className="h-2.5 w-full max-w-[260px] rounded-full skeleton" />
                    </div>
                  </div>
                ) : (
                  <>
                    <div className="mb-4 flex items-center gap-1.5 text-xs text-muted max-md:mb-2 max-md:text-[10px]">
                      <Sparkle size={12} weight="duotone" className="text-amber-500" />
                      <span>
                        {todayTask
                          ? <>From your study plan for <span className="font-bold text-foreground">today</span> — let&apos;s knock it out.</>
                          : recentSessions.length > 0
                            ? <>Last session: <span className="font-bold text-foreground">{recentSessions[0].label}</span> — keep the momentum!</>
                            : "Let's find your starting band — pick a skill and dive in."}
                      </span>
                    </div>

                    {todayTask ? (
                      (() => {
                        const pres = TASK_PRESENTATION[todayTask.type];
                        const Icon = pres.icon;
                        return (
                          <div className={`flex items-center gap-5 rounded-xl border bg-surface/40 p-5 transition-colors max-md:gap-3 max-md:rounded-lg max-md:p-3 ${SKILL_BORDER[todayTask.type]}`}>
                            <div className={`flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl bg-white ring-1 ring-black/[0.04] max-md:h-11 max-md:w-11 max-md:rounded-xl ${pres.tint}`}>
                              <Icon size={30} weight="duotone" className="max-md:!size-[22px]" />
                            </div>
                            <div className="flex-1 min-w-0">
                              <p className={`flex items-center gap-2 text-xs font-semibold max-md:text-[10px] ${pres.tint}`}>
                                <span>{pres.label}</span>
                                <span className="inline-flex items-center gap-1 text-muted">
                                  <Clock size={11} weight="duotone" />{todayTask.timeEstimate}
                                </span>
                              </p>
                              <h3 className="mt-0.5 text-lg font-bold text-foreground max-md:text-sm max-md:truncate">
                                {todayTask.title}
                              </h3>
                              {todayTask.count != null && (
                                <p className="mt-1 text-xs text-muted max-md:text-[10px]">
                                  {todayTask.count} {todayTask.unit ?? "questions"}
                                </p>
                              )}
                            </div>
                            <Link
                              href={todayTask.href}
                              className="flex items-center gap-2 rounded-xl bg-primary px-6 py-3 text-sm font-bold text-white shadow-sm transition-all hover:brightness-105 active:scale-[0.97] max-md:rounded-lg max-md:px-4 max-md:py-2.5 max-md:text-xs"
                            >
                              Start
                              <ArrowRight size={16} weight="bold" className="max-md:size-[13px]" />
                            </Link>
                          </div>
                        );
                      })()
                    ) : (
                      <div className={`flex items-center gap-5 rounded-xl border bg-surface/40 p-5 transition-colors max-md:gap-3 max-md:rounded-lg max-md:p-3 ${SKILL_BORDER[recommended.key]}`}>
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
                    )}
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
                {!loadingChallenges && challengeProgress && challengeProgress.total > 0 && (
                  <span className="rounded-full bg-coral/10 px-3 py-0.5 text-[10px] font-bold text-coral">
                    {challengeProgress.done}/{challengeProgress.total} done
                  </span>
                )}
              </div>

              <div className="p-6 max-md:p-3.5">
                {/* Progress from real session scores */}
                {!loadingChallenges && challengeProgress && challengeProgress.total > 0 && (
                  <div className="mb-4">
                    <div className="mb-1.5 flex items-center justify-between text-[10px] font-bold text-muted">
                      <span>Today&apos;s progress</span>
                      <span className="text-foreground">
                        {challengeProgress.done}/{challengeProgress.total}
                      </span>
                    </div>
                    <div className="h-1.5 overflow-hidden rounded-full bg-surface">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-coral to-amber-400 transition-all duration-500"
                        style={{
                          width: `${Math.round((challengeProgress.done / Math.max(1, challengeProgress.total)) * 100)}%`,
                        }}
                      />
                    </div>
                    {challengeProgress.completed.length > 0 && (
                      <ul className="mt-2.5 space-y-1">
                        {challengeProgress.completed.map((c) => (
                          <li
                            key={c.id}
                            className="flex items-center justify-between gap-2 rounded-lg bg-primary/[0.06] px-2.5 py-1.5 text-[11px]"
                          >
                            <span className="flex min-w-0 items-center gap-1.5 font-semibold text-foreground">
                              <CheckCircle size={13} weight="fill" className="shrink-0 text-primary" />
                              <span className="truncate">{c.title}</span>
                            </span>
                            <span className="shrink-0 font-bold text-primary">{c.scoreLabel}</span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                )}

                <div className="grid grid-cols-3 gap-3 max-md:flex max-md:gap-2.5 max-md:overflow-x-auto max-md:[scrollbar-width:none] max-md:[-ms-overflow-style:none] max-md:[&::-webkit-scrollbar]:hidden max-md:-mx-3.5 max-md:px-3.5 max-md:pb-1">
                  {loadingChallenges ? (
                    [1, 2, 3].map((i) => (
                      <div key={i} className="rounded-xl bg-surface/40 p-4 max-md:min-w-[200px] max-md:flex-shrink-0 max-md:p-3">
                        <div className="h-10 w-10 rounded-xl skeleton max-md:h-8 max-md:w-8" />
                        <div className="mt-3 h-4 w-28 rounded-lg skeleton max-md:mt-2" />
                        <div className="mt-2 h-3 w-20 rounded-lg skeleton" />
                        <div className="mt-3 h-2 w-full rounded-full skeleton" />
                      </div>
                    ))
                  ) : displayChallenges.length === 0 ? (
                    <div className="col-span-3 flex flex-col items-center gap-2 py-6 text-center">
                      <CheckCircle size={28} weight="fill" className="text-primary" />
                      <p className="text-sm font-bold text-foreground">All done for today</p>
                      <p className="text-xs text-muted">
                        Scores are saved — fresh tasks arrive tomorrow as content updates.
                      </p>
                    </div>
                  ) : (
                    displayChallenges.map((task) => (
                      <Link
                        key={task.id}
                        href={task.href}
                        className={`group relative flex flex-col items-start gap-3 rounded-xl border bg-surface/40 p-4 transition-all hover:-translate-y-0.5 hover:bg-surface/70 max-md:min-w-[200px] max-md:flex-shrink-0 max-md:gap-2 max-md:rounded-lg max-md:p-3 ${CHALLENGE_BORDER[task.category]}`}
                      >
                        {task.personalized && (
                          <span className="absolute right-2 top-2 rounded-full bg-coral/15 px-1.5 py-0.5 text-[9px] font-black uppercase tracking-wide text-coral">
                            For you
                          </span>
                        )}
                        <div className={`flex h-10 w-10 items-center justify-center rounded-xl ${task.bg} max-md:h-8 max-md:w-8 max-md:rounded-lg`}>
                          {task.icon === "BookOpen" && <BookOpen size={20} weight="duotone" className={task.color} />}
                          {task.icon === "Headphones" && <Headphones size={20} weight="duotone" className={task.color} />}
                          {task.icon === "PencilLine" && <PencilLine size={20} weight="duotone" className={task.color} />}
                          {task.icon === "Microphone" && <Microphone size={20} weight="duotone" className={task.color} />}
                        </div>
                        <div className="w-full flex-1">
                          <p className="text-sm font-bold text-foreground max-md:text-xs">{task.title}</p>
                          <p className="mt-0.5 text-xs text-muted max-md:text-[10px]">{task.desc}</p>
                        </div>
                        <div className="flex w-full items-center justify-between">
                          <span className="flex items-center gap-1 text-[11px] font-bold text-foreground transition-colors group-hover:text-primary">
                            Start
                            <ArrowRight size={12} weight="bold" className="transition-transform group-hover:translate-x-0.5" />
                          </span>
                          <span className="flex items-center gap-0.5 text-[11px] font-bold text-amber-500">
                            <Star size={11} weight="fill" />
                            +{task.xp} XP
                          </span>
                        </div>
                      </Link>
                    ))
                  )}
                </div>
              </div>
            </Card>

            {/* Practice accuracy — what to sharpen next */}
            <Card>
              <div className="flex items-start justify-between gap-4 border-b border-border/30 px-6 py-5 max-md:px-3.5 max-md:py-4">
                <div>
                  <p className="text-[11px] font-black uppercase tracking-[0.16em] text-muted">Practice accuracy</p>
                  <h2 className="mt-1 text-lg font-black tracking-tight text-foreground max-md:text-base">
                    What to sharpen next
                  </h2>
                </div>
                {perf.anyReal ? (
                  <span className="flex shrink-0 items-center gap-1.5 rounded-full bg-primary/10 px-3 py-1 text-[10px] font-bold text-primary">
                    <span className="h-1.5 w-1.5 rounded-full bg-primary" />
                    Live from your sessions
                  </span>
                ) : (
                  <span className="flex shrink-0 items-center gap-1.5 rounded-full bg-surface px-3 py-1 text-[10px] font-bold text-muted">
                    No data yet
                  </span>
                )}
              </div>

              <div className="p-6 max-md:p-3.5">
                {loadingCourse ? (
                  <div className="grid gap-x-10 gap-y-8 md:grid-cols-2 max-md:gap-y-6">
                    {[0, 1].map((p) => (
                      <div key={p}>
                        <div className="mb-5 h-4 w-44 rounded skeleton" />
                        <div className="grid grid-cols-[6rem_1fr] items-center gap-x-3 gap-y-4">
                          {[1, 2, 3, 4, 5, 6].map((i) => (
                            <Fragment key={i}>
                              <div className="h-3 w-full rounded skeleton" />
                              <div className="h-2.5 w-full rounded-full skeleton" />
                            </Fragment>
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>
                ) : !perf.anyReal ? (
                  <div className="flex flex-col items-center gap-2 py-10 text-center">
                    <ChartLineUp size={28} weight="duotone" className="text-muted" />
                    <p className="text-sm font-bold text-foreground">Scores will appear here</p>
                    <p className="max-w-sm text-xs text-muted leading-relaxed">
                      Finish drills and full tests — accuracy by question type and Writing/Speaking
                      criteria update automatically from every session.
                    </p>
                    <Link
                      href="/drills"
                      className="mt-2 inline-flex items-center gap-1.5 text-xs font-bold text-primary hover:underline"
                    >
                      Start a drill <ArrowRight size={12} weight="bold" />
                    </Link>
                  </div>
                ) : (
                  <>
                    <div className="grid gap-x-10 gap-y-9 md:grid-cols-2 max-md:gap-y-7">
                      <PerfPanel
                        title="Listening & Reading"
                        caption="by question type"
                        items={perf.lrItems}
                      />
                      <PerfPanel
                        title="Writing & Speaking"
                        caption="by band criterion"
                        items={perf.wsItems}
                      />
                    </div>

                    {perf.focus && (
                      <Link
                        href={perf.focus.href!}
                        className="group mt-7 flex items-center justify-between gap-3 rounded-xl border border-coral/20 bg-coral/[0.04] px-4 py-3 transition-colors hover:border-coral/40 hover:bg-coral/[0.07] max-md:mt-5 max-md:px-3"
                      >
                        <span className="flex items-center gap-2.5 min-w-0">
                          <Target size={18} weight="duotone" className="shrink-0 text-coral" />
                          <span className="min-w-0">
                            <span className="block text-[13px] font-bold text-foreground max-md:text-xs">
                              Sharpen next: {perf.focus.label}
                            </span>
                            <span className="block text-[11px] text-muted">
                              Your weakest type at {perfLabelValue(perf.focus)} · drill it now
                            </span>
                          </span>
                        </span>
                        <ArrowRight size={16} weight="bold" className="shrink-0 text-coral transition-transform group-hover:translate-x-0.5" />
                      </Link>
                    )}
                  </>
                )}
              </div>
            </Card>
          </div>

          {/* ── RIGHT COLUMN (4 cols) ── */}
          <div className="col-span-4 flex flex-col gap-5 max-md:col-span-1 max-md:gap-3">

            {/* Streak & Daily Rewards (merged) */}
            <Card>
              {loadingProfile ? (
                <div className="p-6 max-md:p-3.5">
                  <div className="flex items-center justify-between">
                    <div className="h-10 w-16 rounded-lg skeleton max-md:h-8" />
                    <div className="h-6 w-20 rounded-full skeleton" />
                  </div>
                  <div className="mt-3 h-4 w-48 rounded-lg skeleton max-md:mt-2" />
                  <div className="mt-5 grid grid-cols-7 gap-2 max-md:mt-3">
                    {[1, 2, 3, 4, 5, 6, 7].map((i) => (
                      <div key={i} className="flex flex-col items-center gap-1.5">
                        <div className="h-9 w-9 rounded-full skeleton max-md:h-8 max-md:w-8" />
                        <div className="h-2.5 w-5 rounded skeleton" />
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
                          Complete <span className="font-bold text-foreground">{streakRequirement - problemsSolvedToday} more activit{streakRequirement - problemsSolvedToday !== 1 ? "ies" : "y"}</span> to keep your streak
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

                  {/* Progressive reward track: 7 → 14 → 28 days */}
                  <div className="border-t border-border/30 px-6 py-4 max-md:px-3.5 max-md:py-3">
                    <div className="mb-3 flex items-center justify-between max-md:mb-2">
                      <span className="text-xs font-bold text-foreground max-md:text-[11px]">Daily Rewards</span>
                      <span className="text-[10px] font-bold text-muted">
                        Day {currentDayOfWeek}/{rewardPhase.length}
                      </span>
                    </div>
                    <div
                      className={`grid grid-cols-7 gap-2 max-md:gap-1.5 ${
                        rewardPhase.length > 7 ? "max-h-[220px] overflow-y-auto pr-0.5" : ""
                      }`}
                    >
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

            {/* Skill balance — progress radar */}
            <Card>
              <div className="flex items-center justify-between border-b border-border/30 px-6 py-4 max-md:px-3.5 max-md:py-2.5">
                <div className="flex items-center gap-2.5 max-md:gap-2">
                  <div className="flex h-6 w-6 items-center justify-center rounded-md bg-primary/10 max-md:h-5 max-md:w-5">
                    <Polygon size={13} weight="duotone" className="text-primary" />
                  </div>
                  <span className="text-sm font-bold text-foreground max-md:text-xs">Skill balance</span>
                </div>
                <span className="rounded-full bg-primary/10 px-3 py-0.5 text-[10px] font-bold text-primary">
                  {overallBand != null
                    ? `Est. ${overallBand.toFixed(1)} · goal ${targetBand.toFixed(1)}`
                    : `Goal ${targetBand.toFixed(1)}`}
                </span>
              </div>

              <div className="px-5 pb-4 pt-2 max-md:px-3.5">
                {loadingCourse ? (
                  <div className="mx-auto my-4 aspect-square w-[78%] max-w-[220px] rounded-full skeleton" />
                ) : (
                  <SkillRadar
                    bands={skillBands}
                    meta={skillMeta}
                    target={targetBand}
                    attempted={attemptedCount}
                  />
                )}
              </div>
            </Card>

            {/* Vocabulary progress */}
            {loadingProfile ? (
              <Card className="p-6 max-md:p-3.5">
                <div className="flex items-center gap-2">
                  <div className="h-5 w-5 rounded-md skeleton max-md:h-4 max-md:w-4" />
                  <div className="h-4 w-24 rounded skeleton" />
                </div>
                <div className="mt-4 h-[52px] w-full rounded skeleton max-md:mt-2.5 max-md:h-[46px]" />
                <div className="mt-3 h-3.5 w-40 rounded skeleton" />
              </Card>
            ) : (
              <Link href="/vocabulary" className="block">
                <Card className="p-6 max-md:p-3.5 transition-colors hover:border-emerald-500/30">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <BookOpen size={20} weight="duotone" className="text-emerald-500 max-md:size-[16px]" />
                      <span className="text-sm font-black text-foreground max-md:text-xs">Vocabulary</span>
                    </div>
                    <span className="rounded-full bg-emerald-500/10 px-2.5 py-0.5 text-[10px] font-bold text-emerald-600">
                      {VOCAB_DECK_COUNT} decks
                    </span>
                  </div>

                  <div className="mt-3 flex items-baseline gap-1">
                    <span className="text-2xl font-black text-foreground max-md:text-xl">{VOCAB_TOTAL_WORDS}</span>
                    <span className="text-xs font-semibold text-muted">words ready to learn</span>
                  </div>

                  {/* Library composition — one bar per deck, sized by word count */}
                  <div className="mt-3 flex h-[44px] items-end gap-1.5 max-md:h-[38px]">
                    {DECK_STATS.map((d) => (
                      <div
                        key={d.id}
                        className="flex-1 rounded-[3px] bg-emerald-500/25 transition-all duration-500 hover:bg-emerald-500/45"
                        style={{ height: `${Math.max(16, (d.total / VOCAB_MAX_DECK) * 100)}%` }}
                        title={`${d.title} · ${d.total} words`}
                      />
                    ))}
                  </div>

                  <div className="mt-3 inline-flex items-center gap-1 text-xs font-bold text-emerald-600">
                    Browse decks <ArrowRight size={12} weight="bold" />
                  </div>
                </Card>
              </Link>
            )}
            {/* Leaderboard — coming soon */}
            <Card>
              <div className="flex items-center justify-between border-b border-border/30 px-6 py-4 max-md:px-3.5 max-md:py-2.5">
                <div className="flex items-center gap-2.5 max-md:gap-2">
                  <div className="flex h-6 w-6 items-center justify-center rounded-md bg-amber-500/10 max-md:h-5 max-md:w-5">
                    <Trophy size={13} weight="duotone" className="text-amber-500" />
                  </div>
                  <span className="text-sm font-bold text-foreground max-md:text-xs">Leaderboard</span>
                </div>
                <span className="rounded-full bg-amber-500/10 px-3 py-0.5 text-[10px] font-bold text-amber-600 uppercase tracking-wide">
                  Soon
                </span>
              </div>

              <div className="flex flex-col items-center gap-3 px-6 py-10 text-center max-md:px-3.5 max-md:py-8">
                <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-amber-500/10">
                  <Trophy size={24} weight="duotone" className="text-amber-500" />
                </div>
                <div className="space-y-1">
                  <p className="text-sm font-bold text-foreground">Coming Soon</p>
                  <p className="text-xs text-muted leading-relaxed max-w-[180px]">
                    Compete with other learners and climb the weekly rankings.
                  </p>
                </div>
              </div>
            </Card>
          </div>
        </div>
      </main>

      <AchievementsModal
        open={achievementsOpen}
        onOpenChange={setAchievementsOpen}
        xp={profile?.xp || 0}
        streak={profile?.streak || 0}
        lessons={profile?.completedLessons || 0}
      />
      <LevelUpWatcher xp={profile?.xp} uid={user?.uid ?? null} />

      {needsOnboarding && (
        <OnboardingModal
          firstName={profile?.displayName?.split(" ")[0]}
          initial={{
            targetBand: profile?.targetBand,
            currentBand: profile?.currentBand,
            satTestDate: profile?.satTestDate,
            focusSkills: profile?.focusSkills as OnboardingValues["focusSkills"] | undefined,
            weeklyXpGoal: profile?.weeklyXpGoal,
            dailyMinGoal: profile?.dailyMinGoal,
          }}
          onComplete={handleOnboardComplete}
          onSkip={handleOnboardSkip}
        />
      )}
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

// ── Skill balance radar — four-axis band radar with a dashed target ring ──
function SkillRadar({
  bands,
  meta,
  target,
  attempted,
}: {
  bands: Record<SkillKey, number | null>;
  meta: Record<SkillKey, SkillMeta> | null;
  target: number;
  attempted: number;
}) {
  const [drawn, setDrawn] = useState(false);
  const [hoverKey, setHoverKey] = useState<SkillKey | null>(null);
  useEffect(() => {
    const t = setTimeout(() => setDrawn(true), 90);
    return () => clearTimeout(t);
  }, [bands]);

  const AXES: { key: SkillKey; label: string; angle: number; color: string }[] = [
    { key: "listening", label: "Listening", angle: -90, color: "#8b5cf6" },
    { key: "reading", label: "Reading", angle: 0, color: "#4a90d9" },
    { key: "writing", label: "Writing", angle: 90, color: "#ff6b6b" },
    { key: "speaking", label: "Speaking", angle: 180, color: "#10b981" },
  ];
  const CX = 150;
  const CY = 116;
  const R = 78;
  const pt = (angle: number, r: number): [number, number] => {
    const a = (angle * Math.PI) / 180;
    return [CX + Math.cos(a) * r, CY + Math.sin(a) * r];
  };
  const poly = (r: (ax: (typeof AXES)[number]) => number) =>
    AXES.map((ax) => pt(ax.angle, r(ax)).join(",")).join(" ");

  const dataPts = AXES.map((ax) => {
    const b = bands[ax.key];
    return pt(ax.angle, b != null ? (b / 9) * R : 0);
  });

  const hoverAx = hoverKey ? AXES.find((a) => a.key === hoverKey) ?? null : null;
  const hoverBand = hoverKey ? bands[hoverKey] : null;
  const hoverN = hoverKey ? (meta?.[hoverKey]?.n ?? 0) : 0;
  const hoverPt = hoverKey
    ? dataPts[AXES.findIndex((a) => a.key === hoverKey)]
    : null;

  return (
    <div className="relative">
      <svg
        viewBox="0 0 300 232"
        className="w-full"
        role="img"
        aria-label="Skill balance radar: Listening, Reading, Writing, Speaking"
      >
        <defs>
          <linearGradient id="radarFill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#38d97f" stopOpacity="0.34" />
            <stop offset="100%" stopColor="#2ecc71" stopOpacity="0.10" />
          </linearGradient>
        </defs>

        {[0.25, 0.5, 0.75, 1].map((f) => (
          <polygon
            key={f}
            points={poly(() => R * f)}
            fill="none"
            className="stroke-border"
            strokeWidth="1"
            strokeDasharray={f === 1 ? undefined : "2 4"}
            opacity={f === 1 ? 0.9 : 0.45}
          />
        ))}

        {AXES.map((ax) => {
          const [x, y] = pt(ax.angle, R);
          return <line key={ax.key} x1={CX} y1={CY} x2={x} y2={y} className="stroke-border" strokeWidth="1" opacity="0.55" />;
        })}

        <polygon
          points={poly(() => (target / 9) * R)}
          fill="none"
          className="stroke-foreground"
          strokeOpacity="0.35"
          strokeWidth="1.5"
          strokeDasharray="4 4"
          strokeLinejoin="round"
        />

        <g
          style={{
            transformBox: "fill-box",
            transformOrigin: "center",
            transform: drawn ? "scale(1)" : "scale(0.02)",
            opacity: drawn ? 1 : 0,
            transition: "transform 0.9s cubic-bezier(0.16,1,0.3,1), opacity 0.5s ease",
          }}
        >
          <polygon points={dataPts.map((p) => p.join(",")).join(" ")} fill="url(#radarFill)" className="stroke-primary" strokeWidth="2.5" strokeLinejoin="round" />
          {AXES.map((ax, i) => {
            const [x, y] = dataPts[i];
            const b = bands[ax.key];
            const n = meta?.[ax.key]?.n ?? 0;
            const active = hoverKey === ax.key;
            const tip =
              b != null
                ? `${ax.label}: band ${b.toFixed(1)}${n > 0 ? ` · ${n} session${n === 1 ? "" : "s"}` : ""}`
                : `${ax.label}: no score yet`;
            return (
              <g
                key={ax.key}
                onMouseEnter={() => setHoverKey(ax.key)}
                onMouseLeave={() => setHoverKey(null)}
                onFocus={() => setHoverKey(ax.key)}
                onBlur={() => setHoverKey(null)}
                className="cursor-pointer outline-none"
                tabIndex={0}
                role="img"
                aria-label={tip}
              >
                {/* Larger invisible hit target for hover */}
                <circle cx={x} cy={y} r="14" fill="transparent" />
                <circle
                  cx={x}
                  cy={y}
                  r={active ? 5.5 : 3.5}
                  fill="#fff"
                  stroke={ax.color}
                  strokeWidth={active ? 3 : 2.5}
                  className="transition-[r,stroke-width] duration-150"
                />
                <title>{tip}</title>
              </g>
            );
          })}
        </g>

        {AXES.map((ax) => {
          const [lx, ly] = pt(ax.angle, R + 15);
          const anchor = ax.angle === 0 ? "start" : ax.angle === 180 ? "end" : "middle";
          const dy = ax.angle === -90 ? -3 : ax.angle === 90 ? 11 : -3;
          const b = bands[ax.key];
          const n = meta?.[ax.key]?.n ?? 0;
          const active = hoverKey === ax.key;
          const tip =
            b != null
              ? `${ax.label}: band ${b.toFixed(1)}${n > 0 ? ` · ${n} session${n === 1 ? "" : "s"}` : ""}`
              : `${ax.label}: no score yet`;
          return (
            <text
              key={ax.key}
              x={lx}
              y={ly + dy}
              textAnchor={anchor}
              className={active ? "fill-foreground" : "fill-foreground"}
              fontSize="11"
              fontWeight="700"
              opacity={hoverKey && !active ? 0.45 : 1}
              style={{ cursor: "pointer", transition: "opacity 0.15s ease" }}
              onMouseEnter={() => setHoverKey(ax.key)}
              onMouseLeave={() => setHoverKey(null)}
            >
              <title>{tip}</title>
              {ax.label}
              <tspan x={lx} dy="13" className="fill-muted" fontSize="11" fontWeight="800">
                {b != null ? b.toFixed(1) : "—"}
                {n > 0 ? ` ·${n}` : ""}
              </tspan>
            </text>
          );
        })}
      </svg>

      {/* Floating hover chip — skill name + band */}
      {hoverAx && hoverPt && (
        <div
          className="pointer-events-none absolute z-10 -translate-x-1/2 -translate-y-[calc(100%+10px)] rounded-lg border border-border/80 bg-white px-2.5 py-1.5 shadow-md dark:bg-slate-900"
          style={{
            left: `${(hoverPt[0] / 300) * 100}%`,
            top: `${(hoverPt[1] / 232) * 100}%`,
          }}
        >
          <p className="text-[11px] font-bold leading-none" style={{ color: hoverAx.color }}>
            {hoverAx.label}
          </p>
          <p className="mt-1 text-[10px] font-semibold tabular-nums text-muted">
            {hoverBand != null ? `Band ${hoverBand.toFixed(1)}` : "No score yet"}
            {hoverN > 0 ? ` · ${hoverN} session${hoverN === 1 ? "" : "s"}` : ""}
          </p>
        </div>
      )}

      {attempted === 0 && (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
          <p className="max-w-[180px] rounded-xl bg-white/85 px-3 py-2 text-center text-[11px] font-semibold leading-snug text-muted backdrop-blur-sm">
            Finish a full Listening or Reading test — skill balance updates live from every session.
          </p>
        </div>
      )}
    </div>
  );
}

// ── Horizontal-bar accuracy panel (weakest first) ──
function PerfPanel({
  title,
  caption,
  items,
}: {
  title: string;
  caption: string;
  items: PerfItem[];
}) {
  // Weakest first, by normalised fill so band and percent panels both order right.
  const sorted = [...items].sort((a, b) => perfFill(a) - perfFill(b));
  const isBand = items[0]?.unit === "band";
  const axis = isBand ? ["0", "3", "4.5", "6", "9"] : ["0%", "25%", "50%", "75%", "100%"];

  return (
    <div>
      <div className="mb-5 flex items-baseline justify-between gap-2">
        <h3 className="text-sm font-black tracking-tight text-foreground">
          {title} <span className="text-[11px] font-semibold text-muted">· {caption}</span>
        </h3>
        {items.length > 0 && (
          <span className="shrink-0 text-[11px] font-semibold text-muted">weakest first</span>
        )}
      </div>

      {sorted.length === 0 ? (
        <p className="rounded-xl border border-dashed border-border/70 px-4 py-6 text-center text-[12px] text-muted">
          No data yet — complete a few sessions to unlock this lens.
        </p>
      ) : (
        <div className="relative">
          <div className="pointer-events-none absolute inset-0 left-[6.75rem] flex justify-between">
            {[0, 1, 2, 3, 4].map((i) => (
              <span key={i} className="border-l border-dashed border-border/70" />
            ))}
          </div>

          <div className="relative grid grid-cols-[6rem_1fr] items-center gap-x-3 gap-y-4">
            {sorted.map((it) => {
              const c = perfColor(it);
              const fill = perfFill(it);
              const lowData = it.attempts < LOW_SAMPLE;
              return (
                <Fragment key={it.label}>
                  <span
                    className="text-right text-[11px] font-bold leading-tight text-foreground"
                    title={`${perfLabelValue(it)} · ${it.attempts} ${isBand ? "graded" : "questions"}`}
                  >
                    {it.label}
                    {lowData && (
                      <span className="ml-1 align-middle text-[9px] font-semibold text-muted/70" title="Low sample — keep practising for a reliable read">
                        ·{it.attempts}
                      </span>
                    )}
                  </span>
                  <div className="group/bar relative h-2.5 rounded-full bg-border/35">
                    <div
                      className={`h-full rounded-full ${c.bar} transition-all duration-700 ${lowData ? "opacity-55" : ""}`}
                      style={{ width: `${fill}%` }}
                    />
                    <span
                      className={`absolute -top-4 text-[10px] font-black tabular-nums opacity-0 transition-opacity group-hover/bar:opacity-100 ${c.text}`}
                      style={{ left: `calc(${fill}% - 12px)` }}
                    >
                      {perfLabelValue(it)}
                    </span>
                  </div>
                </Fragment>
              );
            })}
          </div>

          <div className="mt-2.5 grid grid-cols-[6rem_1fr] gap-x-3">
            <span />
            <div className="flex justify-between text-[10px] font-semibold text-muted">
              {axis.map((x, i) => (
                <span key={`${x}-${i}`}>{x}</span>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function Card({ className = "", children }: { className?: string; children: React.ReactNode }) {
  return (
    <div className={`overflow-hidden rounded-2xl bg-white shadow-[0_1px_3px_rgba(0,0,0,0.04),0_4px_12px_rgba(0,0,0,0.03)] ring-1 ring-black/[0.03] max-md:rounded-xl ${className}`}>
      {children}
    </div>
  );
}
