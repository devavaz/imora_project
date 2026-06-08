"use client";

import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import Navbar from "@/components/Navbar";
import { useAuth } from "@/context/AuthContext";
import {
  Headphones,
  BookOpen,
  PencilLine,
  Microphone,
  Target,
  ChartLineUp,
  Clock,
  ListChecks,
  CheckCircle,
  Flame,
  type Icon as PhIcon,
} from "@phosphor-icons/react";

type SkillKey = "listening" | "reading" | "writing" | "speaking";
type SkillStat = { latestBand: number | null; bestBand: number | null; attempts: number; correct: number; total: number; lastAt: string | null };

interface Scores {
  overallBand: number | null;
  targetBand: number | null;
  streak: number;
  skills: Record<SkillKey, SkillStat>;
  drills: { sessions: number; correct: number; total: number; accuracy: number | null; lastAt: string | null };
  totals: { sessions: number; questions: number; correct: number; accuracy: number | null; minutes: number };
  history: { date: string; module: string; band: number }[];
  recent: { module: string; label: string; band: number | null; correct: number | null; total: number | null; date: string | null }[];
}

const SKILLS: { key: SkillKey; label: string; icon: PhIcon; tint: string; bar: string; surface: string }[] = [
  { key: "listening", label: "Listening", icon: Headphones, tint: "text-violet-500", bar: "bg-violet-500", surface: "bg-violet-500/10" },
  { key: "reading", label: "Reading", icon: BookOpen, tint: "text-blue-500", bar: "bg-blue-500", surface: "bg-blue-500/10" },
  { key: "writing", label: "Writing", icon: PencilLine, tint: "text-coral", bar: "bg-coral", surface: "bg-coral/10" },
  { key: "speaking", label: "Speaking", icon: Microphone, tint: "text-emerald-500", bar: "bg-emerald-500", surface: "bg-emerald-500/10" },
];
const SKILL_COLOR: Record<string, string> = { listening: "#8b5cf6", reading: "#4a90d9", writing: "#ff6b6b", speaking: "#10b981" };

function timeAgo(iso: string | null): string {
  if (!iso) return "";
  const mins = Math.floor((Date.now() - new Date(iso).getTime()) / 60000);
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins}m ago`;
  const h = Math.floor(mins / 60);
  if (h < 24) return `${h}h ago`;
  return `${Math.floor(h / 24)}d ago`;
}

const MOCK_DATA: Scores = {
  overallBand: 7.0,
  targetBand: 7.5,
  streak: 5,
  skills: {
    listening: { latestBand: 7.5, bestBand: 8.0, attempts: 12, correct: 324, total: 400, lastAt: new Date(Date.now() - 4 * 3600000).toISOString() },
    reading: { latestBand: 7.0, bestBand: 7.5, attempts: 10, correct: 280, total: 380, lastAt: new Date(Date.now() - 26 * 3600000).toISOString() },
    writing: { latestBand: 6.5, bestBand: 6.5, attempts: 5, correct: 18, total: 30, lastAt: new Date(Date.now() - 53 * 3600000).toISOString() },
    speaking: { latestBand: 7.0, bestBand: 7.5, attempts: 8, correct: 24, total: 36, lastAt: new Date(Date.now() - 73 * 3600000).toISOString() },
  },
  drills: { sessions: 15, correct: 180, total: 220, lastAt: new Date(Date.now() - 3 * 3600000).toISOString(), accuracy: 82 },
  totals: { sessions: 50, questions: 1036, correct: 826, accuracy: 80, minutes: 360 },
  history: [],
  recent: [
    { module: "listening", label: "Section 1: Rental Inquiry", band: 7.5, correct: 8, total: 10, date: new Date(Date.now() - 4 * 3600000).toISOString() },
    { module: "drill", label: "Matching Paragraph Headings", band: null, correct: 4, total: 5, date: new Date(Date.now() - 3 * 3600000).toISOString() },
    { module: "reading", label: "The History of Tea", band: 7.0, correct: 28, total: 40, date: new Date(Date.now() - 26 * 3600000).toISOString() },
    { module: "writing", label: "Line Graph: Global Energy Consumption", band: 6.5, correct: 6, total: 10, date: new Date(Date.now() - 53 * 3600000).toISOString() },
    { module: "speaking", label: "Part 2: Describe a book you read", band: 7.0, correct: 7, total: 10, date: new Date(Date.now() - 73 * 3600000).toISOString() },
  ],
};

export default function ScoresPage() {
  const { user, sessionSyncing } = useAuth();
  const { data, isLoading } = useQuery({
    queryKey: ["progressScores", user?.uid ?? null],
    queryFn: async () => {
      const res = await fetch("/api/progress/scores");
      if (!res.ok) return null;
      return (await res.json()) as Scores;
    },
    enabled: !!user && !sessionSyncing,
    staleTime: 60_000,
  });

  const d = data && data.totals.sessions > 0 ? data : MOCK_DATA;

  const stats: { icon: PhIcon; tint: string; value: string; label: string }[] = [
    { icon: ChartLineUp, tint: "text-blue-500", value: d.overallBand?.toFixed(1) ?? "—", label: "Overall band" },
    { icon: Target, tint: "text-primary", value: d.targetBand?.toFixed(1) ?? "—", label: "Target" },
    { icon: Flame, tint: "text-amber-500", value: String(d.streak), label: "Day streak" },
    { icon: ListChecks, tint: "text-violet-500", value: String(d.totals.sessions), label: "Sessions" },
    { icon: CheckCircle, tint: "text-emerald-500", value: d.totals.accuracy != null ? `${d.totals.accuracy}%` : "—", label: "Accuracy" },
    { icon: Clock, tint: "text-coral", value: `${d.totals.minutes}m`, label: "Studied" },
  ];

  return (
    <div className="min-h-screen bg-background text-foreground">
      <Navbar />
      <main className="mx-auto w-full max-w-5xl space-y-6 p-6 pb-24 md:p-8 max-md:p-4 max-md:pb-28">
        {/* Header */}
        <div>
          <div className="mb-1 flex items-center gap-2 text-blue-500">
            <ChartLineUp size={15} weight="duotone" />
            <span className="text-[10px] font-semibold uppercase tracking-widest text-blue-500/90">Progress</span>
          </div>
          <h1 className="text-2xl font-semibold tracking-tight text-foreground">Scores</h1>
          <p className="mt-0.5 text-xs text-muted-foreground">Your bands and accuracy across tests and drills.</p>
        </div>

        {isLoading ? (
          <div className="grid grid-cols-3 gap-3 sm:grid-cols-6">
            {Array.from({ length: 6 }).map((_, i) => <div key={i} className="h-20 animate-pulse rounded-xl bg-surface" />)}
          </div>
        ) : (
          <>
            {/* Stat strip */}
            <div className="grid grid-cols-3 gap-3 sm:grid-cols-6">
              {stats.map((s) => {
                const Icon = s.icon;
                return (
                  <div key={s.label} className="rounded-xl border border-border bg-card p-3 text-center">
                    <Icon size={16} weight="duotone" className={`mx-auto ${s.tint}`} />
                    <p className="mt-1 text-xl font-bold tabular-nums text-foreground">{s.value}</p>
                    <p className="text-[10px] text-muted-foreground">{s.label}</p>
                  </div>
                );
              })}
            </div>

            {/* Section bands */}
            <div>
              <div className="mb-3 flex items-center justify-between">
                <h2 className="text-base font-semibold tracking-tight text-foreground">By section</h2>
                <span className="text-[11px] text-muted-foreground">latest band</span>
              </div>
              <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
                {SKILLS.map((s) => {
                  const st = d.skills[s.key];
                  const Icon = s.icon;
                  const acc = st.total > 0 ? Math.round((st.correct / st.total) * 100) : null;
                  return (
                    <div key={s.key} className="rounded-xl border border-border bg-card p-4">
                      <div className="flex items-center gap-2">
                        <div className={`flex h-8 w-8 items-center justify-center rounded-lg ${s.surface}`}>
                          <Icon size={16} weight="duotone" className={s.tint} />
                        </div>
                        <span className="text-xs font-bold text-foreground">{s.label}</span>
                      </div>
                      <p className={`mt-2 text-2xl font-bold tabular-nums ${st.latestBand != null ? s.tint : "text-muted-foreground/50"}`}>
                        {st.latestBand?.toFixed(1) ?? "—"}
                      </p>
                      <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-secondary">
                        <div className={`h-full rounded-full ${s.bar}`} style={{ width: `${((st.latestBand ?? 0) / 9) * 100}%` }} />
                      </div>
                      <p className="mt-2 text-[10px] text-muted-foreground">
                        {st.attempts > 0
                          ? <>{st.attempts} attempt{st.attempts === 1 ? "" : "s"}{acc != null ? ` · ${acc}%` : ""}</>
                          : "not attempted"}
                      </p>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Recent activity */}
            <div className="overflow-hidden rounded-xl border border-border bg-card">
              <div className="flex items-center justify-between border-b border-border/50 px-5 py-3">
                <span className="text-sm font-semibold text-foreground">Recent activity</span>
                <Link href="/tests" className="text-[11px] font-semibold text-primary hover:underline">Practise</Link>
              </div>
              <div className="divide-y divide-border/50">
                {d.recent.map((r, i) => (
                  <div key={i} className="flex items-center gap-3 px-5 py-3">
                    <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: SKILL_COLOR[r.module] ?? "#9ca3af" }} />
                    <span className="min-w-0 flex-1 truncate text-sm text-foreground">{r.label}</span>
                    <span className="font-mono text-xs font-bold text-foreground">
                      {r.band != null ? `Band ${r.band.toFixed(1)}` : r.total ? `${r.correct}/${r.total}` : "done"}
                    </span>
                    <span className="w-14 shrink-0 text-right font-mono text-[10px] text-muted-foreground">{timeAgo(r.date)}</span>
                  </div>
                ))}
              </div>
            </div>
          </>
        )}
      </main>
    </div>
  );
}
