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
  type Icon as PhIcon,
} from "@phosphor-icons/react";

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
  timeSpent: number;
  completedAt: string | null;
}
interface AttemptsResponse {
  attempts: Attempt[];
  page: number;
  totalPages: number;
  total: number;
  counts: Record<string, number>;
}

const H = 3600000;
const MOCK: Record<ModuleKey, Attempt[]> = {
  reading: [
    { id: "rd114876", module: "reading", label: "Day 1: Reef Fish Study", correct: 9, total: 13, pct: 69, band: null, source: "cambridge-18/test-1", activityType: "passage-1", timeSpent: 1180, completedAt: new Date(Date.now() - 4 * H).toISOString() },
    { id: "rd109233", module: "reading", label: "The History of Tea", correct: 11, total: 13, pct: 85, band: null, source: "cambridge-18/test-2", activityType: "passage-2", timeSpent: 1240, completedAt: new Date(Date.now() - 27 * H).toISOString() },
    { id: "rd098771", module: "reading", label: "Reading test", correct: 30, total: 40, pct: 75, band: 7.0, source: "cambridge-19/test-1", activityType: "full", timeSpent: 3540, completedAt: new Date(Date.now() - 50 * H).toISOString() },
    { id: "rd087120", module: "reading", label: "Urban Farming", correct: 6, total: 13, pct: 46, band: null, source: "cambridge-19/test-2", activityType: "passage-3", timeSpent: 990, completedAt: new Date(Date.now() - 73 * H).toISOString() },
  ],
  listening: [
    { id: "ls221045", module: "listening", label: "Section 1: Rental Inquiry", correct: 8, total: 10, pct: 80, band: null, source: "cambridge-18/test-1", activityType: "section-1", timeSpent: 540, completedAt: new Date(Date.now() - 6 * H).toISOString() },
    { id: "ls214888", module: "listening", label: "Listening test", correct: 32, total: 40, pct: 80, band: 7.5, source: "cambridge-18/test-3", activityType: "full", timeSpent: 1980, completedAt: new Date(Date.now() - 30 * H).toISOString() },
    { id: "ls203117", module: "listening", label: "Section 3: Research Tutorial", correct: 5, total: 10, pct: 50, band: null, source: "cambridge-19/test-1", activityType: "section-3", timeSpent: 610, completedAt: new Date(Date.now() - 54 * H).toISOString() },
  ],
  writing: [
    { id: "wr330912", module: "writing", label: "Writing · Task 1", correct: 0, total: 0, pct: null, band: 6.5, source: "cambridge-18/test-1", activityType: "academic-task-1", timeSpent: 1200, completedAt: new Date(Date.now() - 9 * H).toISOString() },
    { id: "wr325604", module: "writing", label: "Writing · Task 2", correct: 0, total: 0, pct: null, band: 7.0, source: "cambridge-18/test-2", activityType: "academic-task-2", timeSpent: 2400, completedAt: new Date(Date.now() - 52 * H).toISOString() },
  ],
  speaking: [
    { id: "sp440233", module: "speaking", label: "Speaking · Part 2", correct: 0, total: 0, pct: null, band: 7.0, source: null, activityType: "part-2", timeSpent: 180, completedAt: new Date(Date.now() - 12 * H).toISOString() },
    { id: "sp431900", module: "speaking", label: "Speaking · Part 2", correct: 0, total: 0, pct: null, band: 6.5, source: null, activityType: "part-2", timeSpent: 165, completedAt: new Date(Date.now() - 78 * H).toISOString() },
  ],
};
const MOCK_COUNTS = { reading: MOCK.reading.length, listening: MOCK.listening.length, writing: MOCK.writing.length, speaking: MOCK.speaking.length };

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

export default function AttemptsPage() {
  const { user, sessionSyncing } = useAuth();
  const [tab, setTab] = useState<ModuleKey>("reading");
  const [page, setPage] = useState(1);

  const { data } = useQuery({
    queryKey: ["progressAttempts", user?.uid ?? null, tab, page],
    queryFn: async () => {
      const res = await fetch(`/api/progress/attempts?module=${tab}&page=${page}`);
      if (!res.ok) return null;
      return (await res.json()) as AttemptsResponse;
    },
    enabled: !!user && !sessionSyncing,
    placeholderData: keepPreviousData,
    staleTime: 30_000,
  });

  const active = TABS.find((t) => t.key === tab)!;
  const ActiveIcon = active.icon;

  // Fall back to sample data when the user has no recorded attempts yet, so the
  // page always previews with realistic content.
  const useMock = !data || data.total === 0;
  const counts = useMock ? MOCK_COUNTS : data.counts;
  const attempts = useMock ? MOCK[tab] : data.attempts;
  const totalPages = useMock ? 1 : data.totalPages;
  const total = useMock ? MOCK[tab].length : data.total;
  const currentPage = useMock ? 1 : data.page;

  function switchTab(key: ModuleKey) {
    setTab(key);
    setPage(1);
  }

  return (
    <div className="min-h-screen bg-background text-foreground">
      <Navbar />
      <main className="mx-auto w-full max-w-5xl space-y-5 p-6 pb-24 md:p-8 max-md:p-4 max-md:pb-28">
        {/* Header */}
        <div>
          <div className="mb-1 flex items-center gap-2 text-primary">
            <ChartBar size={15} weight="duotone" />
            <span className="text-[10px] font-semibold uppercase tracking-widest">Progress</span>
          </div>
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
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              disabled={currentPage <= 1}
              className="flex h-8 w-8 items-center justify-center rounded-lg border border-border bg-card text-muted-foreground transition-colors hover:bg-secondary disabled:opacity-40 disabled:hover:bg-card"
            >
              <CaretLeft size={15} weight="bold" />
            </button>
            <button
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              disabled={currentPage >= totalPages}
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
                      className="flex shrink-0 items-center gap-1.5 rounded-lg bg-foreground px-3.5 py-2 text-xs font-semibold text-background transition-opacity hover:opacity-90"
                    >
                      <ChartBar size={15} weight="bold" />
                      Review attempt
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
