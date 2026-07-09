"use client";

import { useState } from "react";
import Link from "next/link";
import { useQuery, keepPreviousData } from "@tanstack/react-query";
import Navbar from "@/components/Navbar";
import { useAuth } from "@/context/AuthContext";
import {
  BookOpen,
  Headphones,
  PencilLine,
  Microphone,
  CaretLeft,
  CaretRight,
  ChartBar,
  CheckCircle,
  Clock,
  Target,
  ArrowClockwise,
  type Icon as PhIcon,
} from "@phosphor-icons/react";
import { DRILL_TYPES, LISTENING_DRILL_TYPES } from "@/data/drills/constants";

type ModuleKey = "reading" | "listening" | "writing" | "speaking";

const TABS: { key: ModuleKey; label: string; icon: PhIcon; tint: string; surface: string }[] = [
  { key: "reading", label: "Reading", icon: BookOpen, tint: "text-blue-500", surface: "bg-blue-500/10" },
  { key: "listening", label: "Listening", icon: Headphones, tint: "text-violet-500", surface: "bg-violet-500/10" },
  { key: "writing", label: "Writing", icon: PencilLine, tint: "text-coral", surface: "bg-coral/10" },
  { key: "speaking", label: "Speaking", icon: Microphone, tint: "text-emerald-500", surface: "bg-emerald-500/10" },
];

interface Attempt {
  id: string;
  module: ModuleKey;
  label: string;
  correct: number;
  total: number;
  pct: number | null;
  band: number | null;
  source: string | null;
  activityType: string | null;
  isDrill: boolean;
  incomplete: boolean;
  timeSpent: number;
  completedAt: string | null;
}
interface AttemptsResponse {
  attempts: Attempt[];
  pageSize: number;
  firstCursor: string | null;
  lastCursor: string | null;
}
interface AttemptCountsResponse {
  counts: Record<string, number>;
  pageSize: number;
}

function pctTone(pct: number | null): string {
  if (pct == null) return "bg-secondary text-muted-foreground";
  if (pct >= 75) return "bg-emerald-500/10 text-emerald-600";
  if (pct >= 50) return "bg-amber-500/10 text-amber-600";
  return "bg-coral/10 text-coral";
}

function partLabel(activityType: string | null): string | null {
  if (!activityType || activityType === "full") return null;
  const m = activityType.match(/^(passage|section|part|academic-task|task)-(\d+)$/);
  if (!m) return null;
  const kind = m[1].includes("task") ? "Task" : m[1] === "section" ? "Section" : m[1] === "passage" ? "Part" : "Part";
  return `${kind} ${m[2]}`;
}

function reviewHref(a: Attempt): string {
  if (a.isDrill) {
    const defs = a.module === "listening" ? LISTENING_DRILL_TYPES : DRILL_TYPES;
    const slug = defs.find((d) => d.type === a.activityType)?.slug ?? a.activityType;
    if (!slug) return "/drills";
    return a.module === "listening" ? `/drills/${slug}?skill=listening` : `/drills/${slug}`;
  }
  if (a.module === "speaking") return "/tests/speaking";
  const m = a.source?.match(/^([\w-]+)\/test-(\d+)$/);
  if (!m) return "/tests";
  return `/tests/${a.module}?book=${m[1]}&test=${m[2]}`;
}

function fmtDate(iso: string | null): string {
  if (!iso) return "—";
  return new Date(iso).toLocaleString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

function fmtTime(seconds: number): string {
  if (!seconds || seconds < 60) return "< 1 min";
  const m = Math.round(seconds / 60);
  return `${m} min`;
}

const MODULE_BTN: Record<ModuleKey, string> = {
  reading: "bg-blue-500/10 text-blue-600 border border-blue-500/20 hover:bg-blue-500/15 dark:text-blue-400 dark:border-blue-500/30",
  listening: "bg-violet-500/10 text-violet-600 border border-violet-500/20 hover:bg-violet-500/15 dark:text-violet-400 dark:border-violet-500/30",
  writing: "bg-coral/10 text-coral border border-coral/20 hover:bg-coral/15 dark:border-coral/30",
  speaking: "bg-emerald-500/10 text-emerald-600 border border-emerald-500/20 hover:bg-emerald-500/15 dark:text-emerald-400 dark:border-emerald-500/30",
};

// Cursor pagination state: the boundary `completed_at` to seek from, the
// direction, and a local page index purely for the "Page X of Y" display.
type Nav = { cursor: string | null; dir: "next" | "prev"; pageIndex: number };
const FIRST_PAGE: Nav = { cursor: null, dir: "next", pageIndex: 0 };

export default function AttemptsPage() {
  const { user, sessionSyncing } = useAuth();
  const [tab, setTab] = useState<ModuleKey>("reading");
  const [nav, setNav] = useState<Nav>(FIRST_PAGE);

  const { data, isFetching } = useQuery({
    queryKey: ["progressAttempts", user?.uid ?? null, tab, nav.cursor, nav.dir],
    queryFn: async () => {
      const params = new URLSearchParams({ module: tab, dir: nav.dir });
      if (nav.cursor) params.set("cursor", nav.cursor);
      const res = await fetch(`/api/progress/attempts?${params.toString()}`);
      if (!res.ok) return null;
      return (await res.json()) as AttemptsResponse;
    },
    enabled: !!user && !sessionSyncing,
    placeholderData: keepPreviousData,
    staleTime: 30_000,
  });

  // Tab badge counts, cached separately from the page rows so pagination and
  // tab switches don't re-run the four count() aggregations on the server.
  const { data: countsData } = useQuery({
    queryKey: ["progressAttemptCounts", user?.uid ?? null],
    queryFn: async () => {
      const res = await fetch("/api/progress/attempts?counts=1");
      if (!res.ok) return null;
      return (await res.json()) as AttemptCountsResponse;
    },
    enabled: !!user && !sessionSyncing,
    staleTime: 2 * 60 * 1000,
  });

  const active = TABS.find((t) => t.key === tab)!;
  const ActiveIcon = active.icon;

  const counts = countsData?.counts ?? {};
  const attempts = data?.attempts ?? [];
  const pageSize = data?.pageSize ?? 8;
  const total = counts[tab] ?? 0;
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const currentPage = nav.pageIndex + 1;

  function switchTab(key: ModuleKey) {
    setTab(key);
    setNav(FIRST_PAGE);
  }

  function goNext() {
    if (!data?.lastCursor || isFetching || currentPage >= totalPages) return;
    setNav({ cursor: data.lastCursor, dir: "next", pageIndex: nav.pageIndex + 1 });
  }

  function goPrev() {
    if (nav.pageIndex === 0 || isFetching) return;
    // Going back to the very first page is a clean unanchored query.
    if (nav.pageIndex === 1 || !data?.firstCursor) {
      setNav(FIRST_PAGE);
      return;
    }
    setNav({ cursor: data.firstCursor, dir: "prev", pageIndex: nav.pageIndex - 1 });
  }

  return (
    <div className="min-h-screen bg-background text-foreground">
      <Navbar />
      <main className="mx-auto w-full max-w-5xl space-y-5 p-6 pb-24 md:p-8 max-md:p-4 max-md:pb-28">
        {/* Header */}
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-foreground">Your attempts</h1>
          <p className="mt-0.5 text-xs text-muted-foreground">Review your completed tests, skill by skill.</p>
        </div>

        {/* Skill tabs */}
        <div className="flex items-center gap-1 overflow-x-auto border-b border-border">
          {TABS.map((t) => {
            const Icon = t.icon;
            const on = t.key === tab;
            const count = counts?.[t.key];
            return (
              <button
                key={t.key}
                onClick={() => switchTab(t.key)}
                className={`-mb-px flex items-center gap-1.5 whitespace-nowrap border-b-2 px-3 py-2.5 text-sm font-semibold transition-colors ${
                  on
                    ? `${t.tint} border-current`
                    : "border-transparent text-muted-foreground hover:text-foreground"
                }`}
              >
                <Icon size={16} weight={on ? "fill" : "regular"} />
                {t.label}
                {count ? (
                  <span className={`rounded-full px-1.5 py-px text-[10px] font-bold ${on ? t.surface : "bg-secondary text-muted-foreground"}`}>
                    {count}
                  </span>
                ) : null}
              </button>
            );
          })}
        </div>

        {/* Section header + pagination */}
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <span className={`flex h-7 w-7 items-center justify-center rounded-lg ${active.surface}`}>
              <ActiveIcon size={15} weight="duotone" className={active.tint} />
            </span>
            <div>
              <p className="text-sm font-semibold text-foreground leading-tight">{active.label} attempts</p>
              <p className="text-[11px] text-muted-foreground">
                {total === 0 ? "No attempts yet" : `${total} completed in total`}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <span className="text-[11px] text-muted-foreground">
              Page <span className="font-semibold text-foreground">{currentPage}</span> of{" "}
              <span className="font-semibold text-foreground">{totalPages}</span>
            </span>
            <button
              onClick={goPrev}
              disabled={currentPage <= 1 || isFetching}
              className="flex h-8 w-8 items-center justify-center rounded-lg border border-border bg-card text-muted-foreground transition-colors hover:bg-secondary disabled:opacity-40 disabled:hover:bg-card"
            >
              <CaretLeft size={15} weight="bold" />
            </button>
            <button
              onClick={goNext}
              disabled={currentPage >= totalPages || isFetching}
              className="flex h-8 w-8 items-center justify-center rounded-lg border border-border bg-card text-muted-foreground transition-colors hover:bg-secondary disabled:opacity-40 disabled:hover:bg-card"
            >
              <CaretRight size={15} weight="bold" />
            </button>
          </div>
        </div>

        {/* Attempts list */}
        {attempts.length === 0 ? (
          <div className="rounded-xl border border-dashed border-border bg-card px-6 py-14 text-center">
            <ActiveIcon size={28} weight="duotone" className={`mx-auto ${active.tint}`} />
            <p className="mt-3 text-sm font-semibold text-foreground">No {active.label.toLowerCase()} attempts yet</p>
            <p className="mt-0.5 text-xs text-muted-foreground">Finish a {active.label.toLowerCase()} test to see it here.</p>
            <Link
              href="/tests"
              className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-primary px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-primary-hover"
            >
              Start practising
            </Link>
          </div>
        ) : (
          <div className="space-y-3">
            {attempts.map((a) => {
              const part = partLabel(a.activityType);
              return (
                <div key={a.id} className="rounded-xl border border-border bg-card p-4 sm:p-5">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="text-sm font-bold text-foreground">{a.label}</h3>
                        {a.isDrill ? (
                          <span className="flex items-center gap-1 rounded-full bg-amber-500/10 px-2 py-0.5 text-[10px] font-bold text-amber-600">
                            <Target size={11} weight="fill" />
                            Drill
                          </span>
                        ) : null}
                        {a.incomplete ? (
                          <span className="rounded-full border border-border bg-secondary px-2 py-0.5 text-[10px] font-bold text-muted-foreground">
                            Incomplete
                          </span>
                        ) : null}
                        {part ? (
                          <span className="rounded-full border border-border px-2 py-0.5 text-[10px] font-semibold text-muted-foreground">
                            {part}
                          </span>
                        ) : null}
                        {a.band != null ? (
                          <span className="rounded-full bg-primary/10 px-2 py-0.5 text-[10px] font-bold text-primary">
                            Band {a.band.toFixed(1)}
                          </span>
                        ) : a.pct != null ? (
                          <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${pctTone(a.pct)}`}>
                            {a.pct}%
                          </span>
                        ) : null}
                      </div>
                      <p className="mt-0.5 text-[11px] text-muted-foreground">Attempt ID: #{a.id.slice(-6)}</p>
                      <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-muted-foreground">
                        {a.total > 0 ? (
                          <span className="flex items-center gap-1">
                            <CheckCircle size={13} weight="duotone" />
                            {a.correct}/{a.total} correct
                          </span>
                        ) : null}
                        <span className="flex items-center gap-1">
                          <Clock size={13} weight="duotone" />
                          {fmtDate(a.completedAt)}
                        </span>
                        <span className="flex items-center gap-1">
                          <Clock size={13} weight="duotone" />
                          Time spent: {fmtTime(a.timeSpent)}
                        </span>
                      </div>
                    </div>
                    <Link
                      href={reviewHref(a)}
                      className={`flex shrink-0 items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-bold transition-all active:scale-[0.98] ${MODULE_BTN[a.module]}`}
                    >
                      {a.isDrill ? <ArrowClockwise size={15} weight="bold" /> : <ChartBar size={15} weight="bold" />}
                      {a.isDrill ? "Practise again" : "Review attempt"}
                    </Link>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </main>
    </div>
  );
}
