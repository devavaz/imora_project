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
  Flame,
  Shield,
  Gift,
  Headphones,
  Microphone,
  CalendarBlank,
  Polygon,
  Trophy,
  WarningCircle,
} from "@phosphor-icons/react";

import { useState, useEffect, useMemo, useRef, useCallback, Fragment } from "react";
import dynamic from "next/dynamic";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { intensityFromWeeklyXp, type PlanTask, type TaskMap } from "@/lib/planner/plan";
import { isUnavailablePlanTaskHref } from "@/data/cambridge/retired";
import TodayRoute, { SKILL_BORDER, TILE } from "./today-route";
import ProgressEdge from "@/components/home/progress-edge";
import { SKILL } from "@/components/ui/skill";
import { homeQueryKey, usePlanSync, usePlanTaskToggle } from "./plan-sync";
import AnimatedNumber from "@/components/AnimatedNumber";
import StatHoverCard, { type StatCardMode } from "@/components/home/StatHoverCard";
import {
  XpCard,
  LevelCard,
  LessonsCard,
  StreakCard,
} from "@/components/home/stat-cards";
import ShortlistCard from "@/components/home/ShortlistCard";
import StreakCounter from "@/components/StreakCounter";
import { flyXp } from "@/components/XpFlyIn";
import { playStreakUp } from "@/lib/sound";
import { RoleBadge } from "@/components/RoleBadge";
import LevelUpWatcher from "@/components/LevelUpWatcher";
import type { OnboardingValues } from "@/components/OnboardingModal";
import { levelFromXp } from "@/lib/levels";
import { useXpPill } from "@/context/XpPillContext";
import { useAuth } from "@/context/AuthContext";
import { fetchWithSessionRetry } from "@/lib/session-client";
import { DEFAULT_TZ, localDateString } from "@/lib/local-day";
import {
  REWARD_CYCLE_LENGTH,
  resolveReward,
  rewardForDay,
  rewardWindowForStreak,
} from "@/lib/daily-rewards";
import { dailyRewardState } from "@/lib/streak";
import { DRILL_TYPES, LISTENING_DRILL_TYPES } from "@/data/drills/constants";
// Vocabulary library summary — deck sizes read from the corpus by the server
// page and passed down, so this bundle carries no word list and no counts.
import type { VocabStats } from "@/lib/content/vocabulary";

// Modals are closed by default — load only when opened.
const OnboardingModal = dynamic(() => import("@/components/OnboardingModal"), {
  ssr: false,
});

type HomeProfile = {
  displayName?: string;
  xp?: number;
  coins?: number;
  streak?: number;
  longest_streak?: number;
  completedLessons?: number;
  claimedRewards?: string[];
  /** Local day of the last claim — authoritative over `claimedRewards`. */
  lastClaimDate?: string | null;
  /** Local day the streak last counted; decides whether today is already earned. */
  lastLoginDate?: string | null;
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
  { key: "listening", label: "Listening", icon: Headphones, tint: "text-violet-500", bar: "bg-violet-500", href: "/drills/listening", verb: "Run Listening drills" },
  { key: "reading", label: "Reading", icon: BookOpen, tint: "text-blue-500", bar: "bg-blue-500", href: "/drills/reading", verb: "Run Reading drills" },
  { key: "writing", label: "Writing", icon: PencilLine, tint: "text-coral", bar: "bg-coral", href: "/tests?skill=Writing", verb: "Practise a Writing task" },
  { key: "speaking", label: "Speaking", icon: Microphone, tint: "text-emerald-500", bar: "bg-emerald-500", href: "/tests?skill=Speaking", verb: "Practise Speaking Part 2" },
];

const CHALLENGE_BORDER: Record<HomeChallenge["category"], string> = SKILL_BORDER;

/** The API names its icon as a string; this is where that name becomes a glyph. */
const CHALLENGE_ICON: Record<HomeChallenge["icon"], React.ElementType> = {
  BookOpen,
  Headphones,
  PencilLine,
  Microphone,
};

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
  /** Embedded so Today's Route doesn't wait on a second /api/planner fetch.
   *  `updatedAt` is the plan's revision — the baseline `usePlanSync`
   *  compares against to tell "another device ticked" from "this is my copy". */
  planner?: { tasks?: TaskMap; config?: unknown; updatedAt?: string | null };
};

type HomeClientProps = {
  /** Server-loaded payload from session cookie — paints before client auth. */
  initialData?: HomeQueryData | null;
  initialUid?: string | null;
  /** Deck sizes for the vocabulary card, read from the corpus on the server. */
  vocab: VocabStats;
};

/** `/api/home` answered, but not with a payload. Carries the status so the
 *  query can tell "retry is worth it" (5xx, network) from "it will say the
 *  same thing again" (401, after the session re-mint already ran). */
class HomeLoadError extends Error {
  constructor(readonly status: number) {
    super(`/api/home failed: ${status}`);
    this.name = "HomeLoadError";
  }
}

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
      updatedAt: data.planner.updatedAt ?? null,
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
  vocab,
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

  const {
    data: homeData,
    isLoading,
    isFetching,
    isError: homeFailed,
    refetch: refetchHome,
  } = useQuery({
    queryKey: ["home", homeUid],
    queryFn: async () => {
      // Session-retrying fetch: if the localStorage mint stamp is fresh but
      // the cookie is gone (cleared cookies, early expiry), one 401 triggers a
      // re-mint + retry instead of stranding the dashboard.
      const res = await fetchWithSessionRetry("/api/home", {
        cache: "no-store",
        headers: { "Cache-Control": "no-cache" },
      });
      // Throw, never `return null`. A resolved `null` is recorded as a
      // *success*, so the query stops retrying, `isError` stays false, and the
      // page paints its every-field-missing fallbacks — target band 7.0, streak
      // 0, an empty plan — as though the server had said so. It also silently
      // switches off the first-run onboarding modal, which is gated on the
      // profile being present: a brand-new account whose dashboard failed to
      // load never gets asked for a target band, and then reads the 7.0
      // fallback back as if it were data it had entered.
      if (!res.ok) throw new HomeLoadError(res.status);
      const data = (await res.json()) as HomeQueryData;
      seedRelatedCaches(queryClient, data);
      return data;
    },
    // Use SSR payload immediately; still allow fetch after client auth settles.
    initialData: initialData && homeUid === initialUid ? initialData : undefined,
    initialDataUpdatedAt: initialData && homeUid === initialUid ? Date.now() : undefined,
    enabled: !!homeUid && (!!user ? !sessionSyncing : !!initialData),
    staleTime: 5 * 60 * 1000,
    // A 401 here already survived `fetchWithSessionRetry`'s re-mint, so the
    // cookie is not the problem and retrying only burns the route's limiter.
    retry: (count, error) =>
      !(error instanceof HomeLoadError && error.status === 401) && count < 2,
    // Instant paint when revisiting home with cached data (stale is fine).
    placeholderData: (prev) => prev,
    refetchOnWindowFocus: false,
  });

  // Skill balance / Daily Challenge / accuracy / plan ticks stay live after a
  // practice write through `SessionRefresh` in `QueryProvider` — above the
  // router, so it also hears the sessions finished on a drill or exam page,
  // which is every one of them.

  // Prefer planner embedded in /api/home; fall back to /api/planner only if the
  // home payload is old/cached without `planner` (transition / partial cache).
  const { data: plannerData } = useQuery<{ tasks?: TaskMap; updatedAt?: string | null }>({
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

  // A tick is written straight into both plan caches; the PATCH follows and a
  // failure puts it back. No refetch — the old path invalidated all of
  // /api/home for a boolean it had already painted.
  const toggleTask = usePlanTaskToggle(homeUid);

  // The other half: while this tab is visible, and again whenever the reader
  // comes back to it, ask which revision the plan is on and refetch only if
  // their phone moved it. One ~40-byte request per check, and nothing at all
  // while the tab sits in the background. See `plan-sync.ts` for why this is
  // not a socket.
  usePlanSync({
    uid: homeUid,
    updatedAt: homeData?.planner?.updatedAt ?? plannerData?.updatedAt ?? null,
    enabled: !!user && !sessionSyncing,
  });

  // Which calendar day is "today" depends on `profile.timezone`, and an unset
  // one falls back to Asia/Tashkent — so a reader whose device lives in
  // another zone watches yesterday's route here while their phone (which keys
  // days by the device clock) ticks today's. Report the device zone when the
  // profile disagrees, then refetch so localDate and the plan day move
  // together. A `telegramTimezone` set by reminder prefs still outranks this
  // server-side, deliberately — hence the extra profileTz check, which stops
  // an overridden account from re-reporting on every load. Once per mount;
  // the PATCH is idempotent and a failure is retried by the next visit.
  const tzReported = useRef(false);
  useEffect(() => {
    if (!user || sessionSyncing || !homeData || tzReported.current) return;
    let deviceTz: string | null = null;
    try {
      deviceTz = Intl.DateTimeFormat().resolvedOptions().timeZone || null;
    } catch {
      /* no zone to report */
    }
    if (!deviceTz) return;
    const profileTz = (homeData.profile as { timezone?: unknown } | undefined)?.timezone;
    if (homeData.timezone === deviceTz || profileTz === deviceTz) return;
    tzReported.current = true;
    void fetchWithSessionRetry("/api/profile", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ timezone: deviceTz }),
    })
      .then((res) => {
        if (res.ok) void queryClient.invalidateQueries({ queryKey: homeQueryKey(homeUid) });
      })
      .catch(() => {
        /* offline — the next load retries */
      });
  }, [user, sessionSyncing, homeData, homeUid, queryClient]);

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
  // Shown once. Finish and "Use defaults" both write goals then generate a
  // plan so Today's Route has a tappable task when the modal closes.
  const [onboardDismissed, setOnboardDismissed] = useState(false);

  // Rotate the motivational tail once per visit. Start from a stable index for
  // SSR/first paint (no hydration mismatch), then randomise on the client.
  const [quoteIdx, setQuoteIdx] = useState(0);
  useEffect(() => {
    setQuoteIdx(Math.floor(Math.random() * MOTIVATION_QUOTES.length));
  }, []);
  const motivation = MOTIVATION_QUOTES[quoteIdx];
  // `profile` is genuinely required — without the payload we do not know
  // whether this account has onboarded, and guessing either way is worse than
  // waiting. What must never happen again is that gap being *silent*: the
  // query used to resolve `null` on a failed fetch, so a first-run account
  // whose dashboard 401'd simply never saw the modal, and read the page's
  // fallbacks back as data it had entered. `homeUnavailable` now renders in
  // its place, with a retry.
  const needsOnboarding =
    !!user &&
    !sessionSyncing &&
    !!profile &&
    profile.onboarded !== true &&
    !onboardDismissed;

  const persistOnboarding = async (v: OnboardingValues) => {
    const patch: Record<string, unknown> = {
      targetBand: v.targetBand,
      currentBand: v.currentBand,
      ...(v.satTestDate ? { satTestDate: v.satTestDate } : {}),
      focusSkills: v.focusSkills,
      weeklyXpGoal: v.weeklyXpGoal,
      dailyMinGoal: v.dailyMinGoal,
      // Only when they reported a real sitting. Omitted rather than nulled:
      // the route's allowlist copies what is present, so sending nothing
      // leaves any existing record alone.
      ...(v.lastTest ? { lastTest: v.lastTest } : {}),
      onboarded: true,
    };

    let saved = false;
    try {
      const res = await fetchWithSessionRetry("/api/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify(patch),
      });
      saved = res.ok;
    } catch {
      saved = false;
    }
    if (!saved) {
      toast.error("Couldn't save your goals. Try again.");
      return;
    }

    const homeKey = ["home", user?.uid ?? null] as const;
    queryClient.setQueryData<HomeQueryData>(homeKey, (old) =>
      old ? { ...old, profile: { ...old.profile, ...patch } } : old,
    );

    let planApplied = false;
    try {
      const res = await fetchWithSessionRetry("/api/planner/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({
          intensity: intensityFromWeeklyXp(v.weeklyXpGoal),
          startDate: todayStr,
        }),
      });
      if (res.ok) {
        const generated = (await res.json()) as {
          tasks?: TaskMap;
          config?: unknown;
          path?: { headline?: string | null };
          profile?: { targetBand?: number | null; examDate?: string | null };
        };
        const tasks = generated.tasks ?? {};
        const config = generated.config ?? null;
        queryClient.setQueryData<HomeQueryData>(homeKey, (old) =>
          old ? { ...old, planner: { tasks, config } } : old,
        );
        queryClient.setQueryData(["planner"], {
          tasks,
          config,
          weakSkills: [],
          profile: {
            targetBand: generated.profile?.targetBand ?? v.targetBand,
            examDate: generated.profile?.examDate ?? (v.satTestDate || null),
          },
        });
        planApplied = true;
        toast.success(generated.path?.headline ?? "Today's route is ready — tap Start.");
      }
    } catch {
      /* goals are saved; they can still generate from /planner */
    }

    if (!planApplied) {
      toast.error("Goals saved. Open Study Plan if today's route is empty.");
    }
    setOnboardDismissed(true);
  };

  const handleOnboardComplete = (v: OnboardingValues) => persistOnboarding(v);

  const targetBand = typeof profile?.targetBand === "number" ? profile.targetBand : 7.0;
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

  // Today's Route — every usable task from the study plan for today.
  // Skip retired catalog links (e.g. removed "101" books still in old plans).
  const todayTasks = useMemo<PlanTask[]>(() => {
    const tasks = plannerTasks ?? {};
    return (tasks[todayStr] ?? []).filter((t) => !isUnavailablePlanTaskHref(t.href));
  }, [plannerTasks, todayStr]);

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
  // Prefer the server's 7-day axis (profile TZ). Only rebuild if the payload
  // is missing it — never rebuild with UTC, or "today" can land on the wrong bar.
  const dailyStudy = useMemo(() => {
    if (homeData?.dailyStudy && homeData.dailyStudy.length === 7) {
      return homeData.dailyStudy;
    }
    const byDate = new Map((homeData?.dailyStudy ?? []).map((d) => [d.date, d.minutes]));
    const DOW = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
    const tz = homeData?.timezone;
    return Array.from({ length: 7 }, (_, idx) => {
      const d = new Date();
      d.setDate(d.getDate() - (6 - idx));
      const date = localDateString(tz, d);
      return { date, label: DOW[d.getDay()], minutes: byDate.get(date) ?? 0 };
    });
  }, [homeData?.dailyStudy, homeData?.timezone]);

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
  // The dashboard asked and was refused, and there is no cached copy to fall
  // back on. Every readout below has a fallback for a missing field — target
  // band 7.0, streak 0, an empty plan — and rendering them here would report
  // a failed request as a description of the account. Hold the skeletons and
  // say so instead; the banner is what stops that reading as a hang.
  const homeUnavailable = !homeData && homeFailed;
  const loadingProfile = isHydrating || homeUnavailable;
  const loadingCourse = isHydrating;
  const loadingChallenges = isHydrating;

  // Reward state comes from the same pure function the API grants against, so
  // the chip the card highlights is always the chip the claim pays out. Deriving
  // it from `profile.streak` alone was off by one every morning: before today's
  // practice bar is met the stored streak is still yesterday's number, so the
  // card re-offered the reward the user had already collected.
  const rewardState = useMemo(
    () =>
      dailyRewardState(
        {
          streak: profile?.streak,
          longest_streak: profile?.longest_streak,
          streakFreezes: profile?.streakFreezes,
          lastLoginDate: profile?.lastLoginDate,
          lastClaimDate: profile?.lastClaimDate,
          claimedRewards: profile?.claimedRewards,
        },
        homeData?.timezone || DEFAULT_TZ,
        todayStr,
        problemsSolvedToday,
      ),
    [
      profile?.streak,
      profile?.longest_streak,
      profile?.streakFreezes,
      profile?.lastLoginDate,
      profile?.lastClaimDate,
      profile?.claimedRewards,
      homeData?.timezone,
      todayStr,
      problemsSolvedToday,
    ],
  );
  const hasClaimedToday = rewardState.claimedToday;
  const currentRewardDay = rewardState.rewardDay;
  const freezesHeld = profile?.streakFreezes || 0;
  // What today's claim actually pays, freeze ceiling applied — mirrors the
  // server so a full bank shows "+XP" rather than a freeze it cannot grant.
  const todayPayout = resolveReward(rewardState.reward, freezesHeld);
  // Tomorrow's payout, so the "come back" line names a concrete prize. Day 29
  // wraps to day 1 inside `rewardForDay`, so no bounds check is needed here.
  const nextPayout = resolveReward(
    rewardForDay(currentRewardDay + 1),
    freezesHeld + (todayPayout.freeze ? 1 : 0),
  );

  // One week of chips at a time: days 1–7, then 8–14, … so the card never grows.
  const dynamicLoginRewards = useMemo(() => {
    const slots = rewardWindowForStreak(rewardState.claimableStreak).slots;
    return slots.map((slot) => {
      const isToday = slot.day === currentRewardDay;
      const isPast = slot.day < currentRewardDay;
      const isClaimed = isPast || (isToday && hasClaimedToday);
      const special = slot.def.special === true;
      const isFreeze = slot.def.freeze === true;
      const icon = isFreeze ? Shield : special ? Gift : slot.position >= 5 ? Lightning : Star;
      const color = isFreeze
        ? "text-blue-500"
        : special
          ? "text-coral"
          : slot.position >= 6
            ? "text-violet-500"
            : slot.position >= 3
              ? "text-primary"
              : "text-amber-500";
      return {
        day: slot.day,
        reward: slot.label,
        icon,
        color,
        special,
        claimed: isClaimed,
        today: isToday,
      };
    });
  }, [rewardState.claimableStreak, currentRewardDay, hasClaimedToday]);

  const [claiming, setClaiming] = useState(false);
  /* Which stat card is open, and whether a click pinned it. Held here rather
     than in each card so hovering from one stat to the next swaps cards
     instead of stacking them, and so a card cannot stay pinned after a
     sibling took over. */
  const [openStat, setOpenStat] = useState<{ id: string; mode: StatCardMode } | null>(null);
  const handleStatOpen = useCallback((id: string, mode: StatCardMode) => {
    setOpenStat({ id, mode });
  }, []);
  /* Resolved against current state, not against what the closing card
     believed when it armed its timer — see StatHoverCard's `onClose`. */
  const handleStatClose = useCallback((id: string) => {
    setOpenStat((prev) => (prev?.id === id ? null : prev));
  }, []);
  const [claimBurst, setClaimBurst] = useState(0);
  const streakRef = useRef<HTMLDivElement>(null);

  const celebrateClaim = (xpAmount = 0) => {
    setClaimBurst((n) => n + 1);
    playStreakUp();
    const rect = streakRef.current?.getBoundingClientRect();
    const origin = rect
      ? {
          x: (rect.left + rect.width / 2) / window.innerWidth,
          y: (rect.top + rect.height / 2) / window.innerHeight,
        }
      : { x: 0.8, y: 0.4 };
    import("canvas-confetti")
      .then(({ default: confetti }) => {
        confetti({
          particleCount: 55,
          spread: 70,
          startVelocity: 26,
          scalar: 0.85,
          origin,
          colors: ["#F59E0B", "#FB923C", "#FBBF24", "#6DB802", "#FFFFFF"],
          zIndex: 9999,
          disableForReducedMotion: true,
        });
      })
      .catch(() => {});

    if (xpAmount > 0) {
      const sourceEl = document.getElementById("claim-btn");
      const targetEl = document.getElementById("xp-pill");
      if (sourceEl && targetEl) {
        flyXp({
          amount: xpAmount,
          sourceRect: sourceEl.getBoundingClientRect(),
          targetRect: targetEl.getBoundingClientRect(),
          onArrive: () => {
            targetEl.animate(
              [
                { transform: "scale(1)" },
                { transform: "scale(1.18)" },
                { transform: "scale(0.96)" },
                { transform: "scale(1)" },
              ],
              { duration: 400, easing: "ease-out" },
            );
          },
        });
      }
    }
  };

  // Level derived from XP on the client — placeholder until backend owns it.
  const levelInfo = levelFromXp(profile?.xp || 0);


  /** Mark today claimed in the cache — shared by the success and 409 paths. */
  const markClaimedLocally = (patch: Partial<HomeProfile> = {}) => {
    queryClient.setQueryData<HomeQueryData>(["home", user?.uid ?? null], (old) => {
      if (!old) return old;
      const history = old.profile?.claimedRewards || [];
      return {
        ...old,
        profile: {
          ...old.profile,
          ...patch,
          lastClaimDate: todayStr,
          claimedRewards: history.includes(todayStr) ? history : [...history, todayStr],
        },
      };
    });
  };

  const handleClaimReward = async () => {
    if (claiming || !rewardState.canClaim) {
      if (!claiming && rewardState.problemsRemaining > 0) {
        toast.error(
          `Complete ${rewardState.problemsRemaining} more ${rewardState.problemsRemaining === 1 ? "activity" : "activities"} first`,
        );
      }
      return;
    }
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
        markClaimedLocally({
          xp: (profile?.xp || 0) + xpGranted,
          // Claiming also advances the streak server-side — reflect both it and
          // the authoritative freeze balance rather than guessing +1 locally.
          streak: typeof data.streak === "number" ? data.streak : profile?.streak,
          lastLoginDate: todayStr,
          streakFreezes:
            typeof data.streakFreezes === "number"
              ? data.streakFreezes
              : profile?.streakFreezes,
        });
        celebrateClaim(xpGranted);
        if (data.freeze_granted) {
          toast.success(
            xpGranted ? `Streak freeze +${xpGranted} XP!` : "Streak freeze granted!",
          );
        } else if (data.freeze_converted) {
          toast.success(`Freeze bank full — took +${xpGranted} XP instead`);
        } else {
          showXp(xpGranted, "Daily reward!");
        }
      } else if (data.error === "Already claimed today") {
        // Another tab (or a retried request) got there first — reconcile quietly.
        markClaimedLocally();
      } else {
        toast.error(
          data.error === "Practice first"
            ? "Do a few activities first, then claim"
            : "Failed to claim reward",
        );
      }
    } catch (e) {
      console.error(e);
      toast.error("Something went wrong");
    } finally {
      setClaiming(false);
    }
  };

  return (
    <div className="min-h-screen bg-background text-foreground">
      <Navbar />

      <main className="mx-auto relative max-w-[1200px] px-8 pt-6 pb-24 max-md:px-4 max-md:pt-4 max-md:pb-28">
        {homeUnavailable && (
          <div
            role="alert"
            className="mb-5 flex items-center gap-3 rounded-2xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 max-md:mb-4 max-md:px-3.5"
          >
            <WarningCircle size={20} weight="duotone" className="shrink-0 text-amber-500" />
            <p className="flex-1 text-sm text-foreground max-md:text-xs">
              We couldn&rsquo;t load your dashboard. Nothing below is your data yet.
            </p>
            <button
              type="button"
              onClick={() => void refetchHome()}
              className="shrink-0 rounded-lg border border-amber-500/40 px-3 py-1.5 text-xs font-bold text-amber-600 transition hover:bg-amber-500/15 dark:text-amber-400"
            >
              Try again
            </button>
          </div>
        )}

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
                  <h1 className="text-2xl font-semibold tracking-tight text-foreground max-md:text-lg">
                    Hello, {profile?.displayName?.split(" ")[0] || "Student"}
                  </h1>
                  <RoleBadge isPro={!!profile?.isPro} />
                </div>
                <p className="mt-1 text-sm text-muted max-md:truncate max-md:text-xs">
                  {daysUntilTest != null
                    ? <>{daysUntilTest} day{daysUntilTest !== 1 ? "s" : ""} to test day — {motivation}</>
                    : `Let's build your IELTS band — ${motivation}`}
                </p>
              </div>

              {/* Stat rail — one surface, hairline-separated, colour in the
                  glyphs only. Each stat opens its own card on hover; see
                  StatHoverCard for why that replaced a click-to-open modal. */}
              <div className="pane flex flex-wrap items-center rounded-full px-1 py-0.5 max-md:w-full max-md:flex-nowrap max-md:justify-between max-md:rounded-lg max-md:py-1">
                <StatHoverCard
                  id="xp"
                  pillId="xp-pill"
                  label="Total XP"
                  openId={openStat?.id ?? null}
                  openMode={openStat?.mode ?? "closed"}
                  onOpen={handleStatOpen}
                  onClose={handleStatClose}
                  card={
                    <XpCard
                      xp={profile?.xp || 0}
                      weeklyXp={weeklyXp}
                      weeklyXpGoal={weeklyXpGoal}
                    />
                  }
                >
                  <Star size={14} weight="fill" className="text-amber-500 max-md:size-[16px]" />
                  <AnimatedNumber
                    value={profile?.xp || 0}
                    className="text-xs font-bold text-foreground max-md:text-[11px]"
                    suffix=""
                  />
                </StatHoverCard>
                <StatDivider />
                <StatHoverCard
                  id="level"
                  label={`Level ${levelInfo.level} — ${levelInfo.title}`}
                  openId={openStat?.id ?? null}
                  openMode={openStat?.mode ?? "closed"}
                  onOpen={handleStatOpen}
                  onClose={handleStatClose}
                  card={<LevelCard level={levelInfo} />}
                >
                  <Trophy size={14} weight="fill" className="text-violet-500 max-md:size-[16px]" />
                  <span className="text-xs font-bold text-foreground max-md:text-[11px]">
                    Lv {levelInfo.level}
                  </span>
                </StatHoverCard>
                <StatDivider />
                <StatHoverCard
                  id="lessons"
                  label="Lessons finished"
                  openId={openStat?.id ?? null}
                  openMode={openStat?.mode ?? "closed"}
                  onOpen={handleStatOpen}
                  onClose={handleStatClose}
                  card={
                    <LessonsCard
                      lessons={profile?.completedLessons || 0}
                      today={homeData?.dailyActivity?.lessonsCompleted || 0}
                    />
                  }
                >
                  <CheckCircle size={14} weight="fill" className="text-primary max-md:size-[16px]" />
                  <span className="text-xs font-bold text-foreground max-md:text-[11px]">
                    {profile?.completedLessons || 0}
                    <span className="font-medium text-muted max-md:hidden">
                      {" "}
                      {(profile?.completedLessons || 0) === 1 ? "lesson" : "lessons"}
                    </span>
                  </span>
                </StatHoverCard>
                <StatDivider />
                <StatHoverCard
                  id="streak"
                  label="Day streak"
                  openId={openStat?.id ?? null}
                  openMode={openStat?.mode ?? "closed"}
                  onOpen={handleStatOpen}
                  onClose={handleStatClose}
                  card={
                    <StreakCard
                      streak={profile?.streak || 0}
                      longest={profile?.longest_streak || profile?.streak || 0}
                      freezes={freezesHeld}
                      days={dailyStudy}
                    />
                  }
                >
                  <Flame size={14} weight="fill" className="text-orange-500 max-md:size-[16px]" />
                  <span className="text-xs font-bold text-foreground max-md:text-[11px]">
                    {profile?.streak || 0}
                    <span className="font-medium text-muted max-md:hidden">
                      {" "}
                      {(profile?.streak || 0) === 1 ? "day" : "days"}
                    </span>
                  </span>
                </StatHoverCard>
              </div>
            </>
          )}
        </div>

        {/* Goals grid — IELTS test date + personal goals */}
        <div className="mb-6 grid grid-cols-4 gap-4 max-md:mb-4 max-md:grid-cols-2 max-md:gap-3">
          {loadingProfile ? (
            [1, 2, 3, 4].map((i) => (
              <div key={i} className="h-[136px] rounded-2xl skeleton max-md:h-[116px]" />
            ))
          ) : (
            <>
              {/* Days to test */}
              <GoalCard
                icon={CalendarBlank}
                iconClass="text-coral"
                wash="bg-gradient-to-br from-coral/10 to-transparent"
                label="Test day"
              >
                {daysUntilTest != null ? (
                  <>
                    <p className="flex items-baseline gap-1.5 text-4xl font-black leading-none text-foreground max-md:text-[28px]">
                      <AnimatedNumber value={daysUntilTest} className="" suffix="" />
                      <span className="text-sm font-bold text-muted">days</span>
                    </p>
                    <div className="mt-3.5">
                      <ProgressBar pct={testProgressPct} barClass="bg-coral" />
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
              <GoalCard
                icon={Target}
                iconClass="text-primary"
                wash="bg-gradient-to-br from-primary/10 to-transparent"
                label="Target band"
              >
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
              <GoalCard
                icon={Lightning}
                iconClass="text-amber-500"
                wash="bg-gradient-to-br from-amber-50 to-transparent"
                label="XP this week"
              >
                <p className="text-4xl font-black leading-none text-foreground max-md:text-[28px]">
                  <AnimatedNumber value={weeklyXp} className="" suffix="" />
                </p>
                <div className="mt-3.5">
                  <ProgressBar pct={weeklyXpPct} barClass="bg-amber-500" />
                  <p className="mt-1.5 text-[10px] font-medium text-muted">{weeklyXp.toLocaleString()} / {weeklyXpGoal.toLocaleString()} XP goal</p>
                </div>
              </GoalCard>

              {/* Daily study — last 7 days */}
              <GoalCard
                icon={Clock}
                iconClass="text-blue-500"
                wash="bg-gradient-to-br from-blue-50 to-transparent"
                label="Studied · 7 days"
              >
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
            <TodayRoute
              loading={loadingCourse}
              tasks={todayTasks}
              fallback={recommended}
              targetBand={targetBand}
              onToggle={toggleTask}
            />

            {/* Daily Challenge — sibling of Today's Plan above: same header
                grammar, same top-edge meter, coral instead of green. The three
                readouts of one number (header tag, labelled bar, body count)
                collapsed into the edge rule plus a single count. Open tasks
                come first and the cleared ones sink beneath them; it used to be
                the other way round, which ranked what you had finished above
                what you were meant to do next. */}
            <Card
              progress={
                challengeProgress && challengeProgress.total > 0
                  ? Math.round((challengeProgress.done / challengeProgress.total) * 100)
                  : null
              }
              progressClass="bg-coral"
            >
              <div className="px-5 pb-4 pt-5 max-md:px-3.5 max-md:pb-3.5 max-md:pt-4">
                <div className="mb-3 flex items-start justify-between gap-3 max-md:mb-2.5">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <Target size={16} weight="duotone" className="shrink-0 text-coral" />
                      <h2 className="text-sm font-bold tracking-tight text-foreground max-md:text-[13px]">
                        Daily Challenge
                      </h2>
                    </div>
                  </div>
                  {!loadingChallenges && challengeProgress && challengeProgress.total > 0 && (
                    <span className="tag shrink-0 tabular-nums">
                      <span className="text-sm font-bold text-foreground">{challengeProgress.done}</span>
                      <span className="text-border">/</span>
                      {challengeProgress.total}
                    </span>
                  )}
                </div>

                {loadingChallenges ? (
                  <div className="grid grid-cols-3 gap-3 max-md:flex max-md:gap-2.5 max-md:-mx-3.5 max-md:overflow-hidden max-md:px-3.5">
                    {[1, 2, 3].map((i) => (
                      <div key={i} className="rounded-xl bg-surface/40 p-3 max-md:min-w-[172px] max-md:flex-shrink-0 max-md:p-2.5">
                        <div className="h-4 w-4 rounded skeleton" />
                        <div className="mt-1.5 h-3 w-24 rounded-lg skeleton" />
                        <div className="mt-1.5 h-2.5 w-full rounded-full skeleton" />
                        <div className="mt-1.5 h-2.5 w-2/3 rounded-full skeleton" />
                        <div className="mt-2.5 h-3 w-14 rounded-full skeleton" />
                      </div>
                    ))}
                  </div>
                ) : displayChallenges.length === 0 ? (
                  <div className={`flex items-center gap-3 rounded-xl px-4 py-3.5 max-md:gap-2.5 max-md:px-3.5 max-md:py-3 ${TILE} border-l-primary/70`}>
                    <CheckCircle size={22} weight="fill" className="shrink-0 text-primary" />
                    <div className="min-w-0">
                      <p className="text-[13px] font-bold text-foreground max-md:text-xs">
                        All done for today
                      </p>
                      <p className="mt-0.5 text-[11px] leading-relaxed text-muted max-md:text-[10px]">
                        Scores are saved — fresh tasks arrive tomorrow as content updates.
                      </p>
                    </div>
                  </div>
                ) : (
                  <div className="grid grid-cols-3 gap-3 max-md:flex max-md:gap-2.5 max-md:overflow-x-auto max-md:[scrollbar-width:none] max-md:[-ms-overflow-style:none] max-md:[&::-webkit-scrollbar]:hidden max-md:-mx-3.5 max-md:px-3.5 max-md:pb-1">
                    {displayChallenges.map((task, i) => {
                      const Icon = CHALLENGE_ICON[task.icon];
                      return (
                        <Link
                          key={task.id}
                          href={task.href}
                          style={{ animationDelay: `${60 + i * 45}ms` }}
                          className={`stagger-row group flex flex-col rounded-xl p-3 max-md:min-w-[172px] max-md:flex-shrink-0 max-md:p-2.5 ${TILE} ${CHALLENGE_BORDER[task.category]}`}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <Icon size={16} weight="duotone" className={`shrink-0 ${task.color}`} />
                            {task.personalized && (
                              <span className="tag shrink-0 text-[10px] uppercase tracking-wide text-coral">
                                For you
                              </span>
                            )}
                          </div>
                          <p className="mt-1.5 text-xs font-bold leading-snug text-foreground max-md:text-[11px]">
                            {task.title}
                          </p>
                          <p className="mt-1 line-clamp-2 text-[10.5px] leading-relaxed text-muted max-md:text-[10px]">
                            {task.desc}
                          </p>
                          {/* The tile is the link, so the old per-tile "Start"
                              label was three identical calls to action in a
                              row. XP is what actually differs between them. */}
                          <div className="mt-auto flex items-center justify-between gap-2 pt-2.5">
                            <span className="tabular-nums text-[10.5px] font-bold text-coral">
                              +{task.xp} XP
                            </span>
                            <ArrowRight
                              size={13}
                              weight="bold"
                              className="text-border transition-all duration-200 group-hover:translate-x-0.5 group-hover:text-coral"
                            />
                          </div>
                        </Link>
                      );
                    })}
                  </div>
                )}

                {/* Cleared today, with the score that cleared it. Flat rows —
                    the tiles above are the only bordered objects in the card. */}
                {!loadingChallenges && challengeProgress && challengeProgress.completed.length > 0 && (
                  <ul
                    className={
                      displayChallenges.length > 0
                        ? "mt-3 border-t border-border/60 pt-1.5 max-md:mt-2.5"
                        : "mt-2"
                    }
                  >
                    {challengeProgress.completed.map((c, i) => {
                      const Icon = SKILL[c.category].icon;
                      return (
                        <li
                          key={c.id}
                          style={{ animationDelay: `${60 + i * 45}ms` }}
                          className="stagger-row flex items-center gap-2.5 rounded-lg px-2 py-1.5 max-md:gap-2 max-md:px-1.5"
                        >
                          <CheckCircle size={18} weight="fill" className="shrink-0 text-primary" />
                          <Icon size={15} weight="duotone" className="shrink-0 text-muted/40" />
                          <span className="min-w-0 flex-1 truncate text-[13px] font-semibold text-muted max-md:text-xs">
                            {c.title}
                          </span>
                          <span className="shrink-0 tabular-nums text-[11px] font-bold text-foreground">
                            {c.scoreLabel}
                          </span>
                        </li>
                      );
                    })}
                  </ul>
                )}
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
                  <span className="tag shrink-0">
                    <span className="tag-dot text-primary" />
                    Live from your sessions
                  </span>
                ) : (
                  <span className="tag shrink-0">No data yet</span>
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
                        className={`group mt-7 flex items-center justify-between gap-3 rounded-lg px-4 py-3 max-md:mt-5 max-md:px-3 ${TILE} border-l-coral/70`}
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
                      <div ref={streakRef}>
                        <StreakCounter
                          value={profile?.streak || 0}
                          celebrate={claimBurst}
                          className="text-4xl font-black text-amber-500 max-md:text-3xl"
                          iconSize={24}
                          iconClassName="text-amber-500 max-md:size-[20px]"
                        />
                      </div>
                      <span className="tag">day streak</span>
                    </div>
                    <p className="mt-2 text-sm text-muted max-md:mt-1 max-md:text-xs">
                      {rewardState.problemsRemaining === 0 ? (
                        <span className="flex items-center gap-1.5 font-bold text-primary">
                          <CheckCircle size={14} weight="fill" />
                          Streak secured for today!
                        </span>
                      ) : (
                        <>
                          Complete <span className="font-bold text-foreground">{rewardState.problemsRemaining} more activit{rewardState.problemsRemaining !== 1 ? "ies" : "y"}</span> to keep your streak
                        </>
                      )}
                    </p>
                  </div>

                  {/* Progressive reward track: 7 → 14 → 28 days */}
                  <div className="border-t border-border/30 px-6 py-4 max-md:px-3.5 max-md:py-3">
                    <div className="mb-3 flex items-center justify-between max-md:mb-2">
                      <span className="text-xs font-bold text-foreground max-md:text-[11px]">Daily Rewards</span>
                      <span className="text-[10px] font-bold text-muted">
                        Day {currentRewardDay}/{REWARD_CYCLE_LENGTH}
                      </span>
                    </div>
                    <div className="grid grid-cols-7 gap-2 max-md:gap-1.5">
                      {dynamicLoginRewards.map((day) => (
                        <div key={day.day} className="flex flex-col items-center">
                          <div className={`relative flex h-10 w-10 items-center justify-center rounded-full transition-all max-md:h-8 max-md:w-8 ${
                            day.claimed
                              ? "bg-surface ring-1 ring-black/[0.06]"
                              : day.today
                                ? "bg-white ring-2 ring-primary"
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

                    {!hasClaimedToday ? (
                      <button
                        id="claim-btn"
                        onClick={() => handleClaimReward()}
                        disabled={claiming || !rewardState.canClaim}
                        title={
                          rewardState.problemsRemaining > 0
                            ? `Complete ${rewardState.problemsRemaining} more ${rewardState.problemsRemaining === 1 ? "activity" : "activities"} first`
                            : undefined
                        }
                        className="btn-solid mt-3 flex w-full items-center justify-center gap-2 text-sm font-bold max-md:mt-2.5 max-md:text-xs"
                      >
                        {claiming
                          ? "Claiming..."
                          : rewardState.problemsRemaining > 0
                            ? `Practice ${rewardState.problemsRemaining} more to claim`
                            : todayPayout.freeze
                              ? `Claim freeze${todayPayout.xp ? ` +${todayPayout.xp} XP` : ""}`
                              : `Claim +${todayPayout.xp} XP`}
                        <Gift size={16} weight="fill" className="max-md:size-[14px]" />
                      </button>
                    ) : (
                      <p className="mt-2.5 text-center text-[11px] text-muted max-md:mt-2 max-md:text-[10px]">
                        Claimed! Come back tomorrow{" "}
                        <span className="font-bold text-primary">
                          {nextPayout.freeze
                            ? "for a streak freeze"
                            : `for +${nextPayout.xp} XP`}
                        </span>
                      </p>
                    )}
                  </div>
                </>
              )}
            </Card>

            {/* Skill balance — progress radar */}
            <Card>
              <div className="flex items-center justify-between border-b border-border/30 px-6 py-4 max-md:px-3.5 max-md:py-2.5">
                <div className="flex items-center gap-2 max-md:gap-1.5">
                  <Polygon size={16} weight="duotone" className="text-primary" />
                  <span className="text-sm font-bold text-foreground max-md:text-xs">Skill balance</span>
                </div>
                <span className="tag">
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
                  <div className="h-5 w-5 rounded-lg skeleton max-md:h-4 max-md:w-4" />
                  <div className="h-4 w-24 rounded skeleton" />
                </div>
                <div className="mt-4 h-[52px] w-full rounded skeleton max-md:mt-2.5 max-md:h-[46px]" />
                <div className="mt-3 h-3.5 w-40 rounded skeleton" />
              </Card>
            ) : (
              <Link href="/vocabulary" className="block">
                <Card interactive className="p-6 max-md:p-3.5">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <BookOpen size={20} weight="duotone" className="text-emerald-500 max-md:size-[16px]" />
                      <span className="text-sm font-black text-foreground max-md:text-xs">Vocabulary</span>
                    </div>
                    <span className="tag">{vocab.deckCount} decks</span>
                  </div>

                  <div className="mt-3 flex items-baseline gap-1">
                    <span className="text-2xl font-black text-foreground max-md:text-xl">{vocab.distinctWords}</span>
                    <span className="text-xs font-semibold text-muted">words ready to learn</span>
                  </div>

                  {/* Library composition — one bar per deck, sized by word count */}
                  <div className="mt-3 flex h-[44px] items-end gap-1.5 max-md:h-[38px]">
                    {vocab.decks.map((d) => (
                      <div
                        key={d.id}
                        className="flex-1 rounded-[3px] bg-emerald-500/25 transition-all duration-500 hover:bg-emerald-500/45"
                        style={{ height: `${Math.max(16, (d.total / vocab.maxDeck) * 100)}%` }}
                        title={`${d.title} · ${d.total} words`}
                      />
                    ))}
                  </div>

                  <div className="mt-3 inline-flex items-center gap-1 text-xs font-bold text-foreground">
                    Browse decks <ArrowRight size={12} weight="bold" />
                  </div>
                </Card>
              </Link>
            )}

            {/* Career-map shortlist. Renders nothing until the reader has
                marked a job, so a dashboard that has never met /kasb is
                unchanged. */}
            <ShortlistCard signedIn={Boolean(user)} />
          </div>
        </div>
      </main>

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
          onSkip={handleOnboardComplete}
        />
      )}
    </div>
  );
}

/* ── Reusable Components ── */

/** Hairline divider between stats in the header rail. */
function StatDivider() {
  return <div className="h-5 w-px shrink-0 bg-border" />;
}

function GoalCard({
  icon: Icon,
  iconClass,
  wash,
  label,
  children,
}: {
  icon: React.ElementType;
  /** The stat's identity hue — carried by the glyph alone, never a fill. */
  iconClass: string;
  /**
   * The same top-of-card tint the stat hover cards carry (`Head`'s `wash` in
   * `components/home/stat-cards.tsx`), and carried the same way: on the label
   * row alone, full-bleed to the card's edges, so the tint sits *above* the
   * number rather than behind it. Washing the whole card makes a coloured
   * card; washing the head makes a white card with a coloured head, which is
   * what the hover cards do.
   */
  wash: string;
  label: string;
  children: React.ReactNode;
}) {
  return (
    <div className="pane overflow-hidden">
      <div
        className={`flex items-center gap-2 px-5 pb-3 pt-5 max-md:px-3.5 max-md:pb-2.5 max-md:pt-3.5 ${wash}`}
      >
        <Icon size={15} weight="duotone" className={`${iconClass} max-md:size-[13px]`} />
        <span className="text-[10px] font-bold uppercase tracking-wider text-muted max-md:text-[9px]">
          {label}
        </span>
      </div>
      <div className="px-5 pb-5 max-md:px-3.5 max-md:pb-3.5">{children}</div>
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
      href="/profile#goals"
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
            <stop offset="0%" stopColor="#8fce07" stopOpacity="0.34" />
            <stop offset="100%" stopColor="#6db802" stopOpacity="0.10" />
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
          className="pane pane-overlay pointer-events-none absolute z-10 -translate-x-1/2 -translate-y-[calc(100%+10px)] rounded-lg px-2.5 py-1.5"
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
          <p className="max-w-[180px] rounded-lg bg-white/85 px-3 py-2 text-center text-[11px] font-semibold leading-snug text-muted backdrop-blur-sm">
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
        <p className="rounded-lg border border-dashed border-border/70 px-4 py-6 text-center text-[12px] text-muted">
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

function Card({
  className = "",
  interactive = false,
  progress = null,
  progressClass,
  children,
}: {
  className?: string;
  /** Set when the whole card is a link or button — adds hover ring + press. */
  interactive?: boolean;
  /** 0–100 to fuse a progress rule to the card's top edge; null for none. */
  progress?: number | null;
  /** Fill colour of that rule — the card's own identity hue. */
  progressClass?: string;
  children: React.ReactNode;
}) {
  return (
    <div
      className={`pane relative overflow-hidden ${interactive ? "pane-interactive" : ""} ${className}`}
    >
      {progress !== null && <ProgressEdge pct={progress} barClass={progressClass} />}
      {children}
    </div>
  );
}
