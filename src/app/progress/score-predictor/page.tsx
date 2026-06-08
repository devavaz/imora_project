"use client";

import { useMemo } from "react";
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
  Flame,
  ArrowRight,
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

  const hasData = !!data && data.totals.sessions > 0;

  return (
    <div className="min-h-screen bg-background text-foreground">
      <Navbar />
      <main className="mx-auto w-full max-w-5xl space-y-6 p-6 pb-24 md:p-8 max-md:p-4 max-md:pb-28">
        <div>
          <div className="mb-1 flex items-center gap-2 text-blue-500">
            <ChartLineUp size={15} weight="duotone" />
            <span className="text-[10px] font-semibold uppercase tracking-widest text-blue-500/90">Progress</span>
          </div>
          <h1 className="text-2xl font-semibold tracking-tight text-foreground">Your Scores</h1>
          <p className="mt-0.5 text-xs text-muted-foreground">Bands and accuracy across everything you practise — tests and drills.</p>
        </div>

        {isLoading ? (
          <div className="grid grid-cols-4 gap-4 max-md:grid-cols-2">
            {[1, 2, 3, 4].map((i) => <div key={i} className="h-32 animate-pulse rounded-2xl bg-surface" />)}
          </div>
        ) : !hasData ? (
          <div className="rounded-2xl border border-dashed border-border bg-card p-10 text-center">
            <p className="text-sm font-semibold text-foreground">No scores yet</p>
            <p className="mx-auto mt-1 max-w-sm text-xs text-muted-foreground">Take a full test or run some drills and your bands, accuracy, and history will appear here.</p>
            <div className="mt-4 flex items-center justify-center gap-2">
              <Link href="/tests" className="rounded-lg bg-primary px-4 py-2 text-xs font-bold text-white">Take a test</Link>
              <Link href="/drills" className="rounded-lg border border-border px-4 py-2 text-xs font-bold text-foreground">Run drills</Link>
            </div>
          </div>
        ) : (
          <>
            <div className="grid grid-cols-3 gap-4 max-md:grid-cols-1">
              <div className="rounded-2xl border border-border bg-card p-5">
                <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">Overall band</p>
                <p className="mt-1 text-4xl font-black tabular-nums text-foreground">{data!.overallBand?.toFixed(1) ?? "—"}</p>
                <p className="mt-1 text-[11px] text-muted-foreground">average of your section bands</p>
              </div>
              <div className="rounded-2xl border border-border bg-card p-5">
                <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">Target</p>
                {data!.targetBand != null ? (
                  <>
                    <p className="mt-1 text-4xl font-black tabular-nums text-primary">{data!.targetBand.toFixed(1)}</p>
                    <p className="mt-1 text-[11px] text-muted-foreground">
                      {data!.overallBand != null
                        ? data!.overallBand >= data!.targetBand
                          ? "on target 🎯"
                          : `${(data!.targetBand - data!.overallBand).toFixed(1)} band to go`
                        : "—"}
                    </p>
                  </>
                ) : (
                  <Link href="/profile" className="mt-2 inline-block text-sm font-semibold text-primary hover:underline">Set a target →</Link>
                )}
              </div>
              <div className="rounded-2xl border border-border bg-card p-5">
                <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">Streak</p>
                <p className="mt-1 flex items-baseline gap-1 text-4xl font-black tabular-nums text-amber-500">
                  {data!.streak}<Flame size={22} weight="fill" className="text-amber-500" />
                </p>
                <p className="mt-1 text-[11px] text-muted-foreground">day{data!.streak === 1 ? "" : "s"} in a row</p>
              </div>
            </div>

            <div className="grid grid-cols-4 gap-4 max-md:grid-cols-2">
              {SKILLS.map((s) => {
                const st = data!.skills[s.key];
                const Icon = s.icon;
                const acc = st.total > 0 ? Math.round((st.correct / st.total) * 100) : null;
                return (
                  <div key={s.key} className="rounded-2xl border border-border bg-card p-4">
                    <div className={`mb-2 flex h-8 w-8 items-center justify-center rounded-lg ${s.surface}`}>
                      <Icon size={16} weight="duotone" className={s.tint} />
                    </div>
                    <p className="text-xs font-bold text-foreground">{s.label}</p>
                    <p className={`mt-1 text-2xl font-black tabular-nums ${st.latestBand != null ? s.tint : "text-muted-foreground/50"}`}>
                      {st.latestBand?.toFixed(1) ?? "—"}
                    </p>
                    <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-secondary">
                      <div className={`h-full rounded-full ${s.bar}`} style={{ width: `${((st.latestBand ?? 0) / 9) * 100}%` }} />
                    </div>
                    <p className="mt-2 text-[10px] text-muted-foreground">
                      {st.attempts > 0
                        ? <>{st.attempts} attempt{st.attempts === 1 ? "" : "s"}{st.bestBand != null && st.bestBand !== st.latestBand ? ` · best ${st.bestBand.toFixed(1)}` : ""}{acc != null ? ` · ${acc}%` : ""}</>
                        : "not attempted"}
                    </p>
                  </div>
                );
              })}
            </div>

            {data!.history.length > 1 && (
              <div className="rounded-2xl border border-border bg-card p-5">
                <p className="mb-3 text-sm font-bold text-foreground">Band history</p>
                <BandChart points={data!.history} />
              </div>
            )}

            <div className="grid grid-cols-2 gap-4 max-md:grid-cols-1">
              <div className="rounded-2xl border border-border bg-card p-5">
                <div className="mb-2 flex items-center gap-2">
                  <ListChecks size={16} weight="duotone" className="text-primary" />
                  <span className="text-sm font-bold text-foreground">Drills</span>
                </div>
                <div className="flex items-end gap-6">
                  <div><p className="text-2xl font-black tabular-nums text-foreground">{data!.drills.sessions}</p><p className="text-[10px] text-muted-foreground">sessions</p></div>
                  <div><p className="text-2xl font-black tabular-nums text-primary">{data!.drills.accuracy != null ? `${data!.drills.accuracy}%` : "—"}</p><p className="text-[10px] text-muted-foreground">accuracy</p></div>
                  <div><p className="text-2xl font-black tabular-nums text-foreground">{data!.drills.total}</p><p className="text-[10px] text-muted-foreground">questions</p></div>
                </div>
                <Link href="/drills" className="mt-3 inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline">Practise drills <ArrowRight size={12} weight="bold" /></Link>
              </div>
              <div className="grid grid-cols-3 gap-3">
                <Totals icon={ListChecks} tint="text-blue-500" value={data!.totals.sessions} label="sessions" />
                <Totals icon={Target} tint="text-coral" value={data!.totals.accuracy != null ? `${data!.totals.accuracy}%` : "—"} label="accuracy" />
                <Totals icon={Clock} tint="text-violet-500" value={`${data!.totals.minutes}m`} label="studied" />
              </div>
            </div>

            <div className="rounded-2xl border border-border bg-card">
              <div className="border-b border-border/50 px-5 py-3"><span className="text-sm font-bold text-foreground">Recent activity</span></div>
              <div className="divide-y divide-border/50">
                {data!.recent.map((r, i) => (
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

function Totals({ icon: Icon, tint, value, label }: { icon: PhIcon; tint: string; value: string | number; label: string }) {
  return (
    <div className="rounded-2xl border border-border bg-card p-3 text-center">
      <Icon size={16} weight="duotone" className={`mx-auto ${tint}`} />
      <p className="mt-1 text-lg font-black tabular-nums text-foreground">{value}</p>
      <p className="text-[10px] text-muted-foreground">{label}</p>
    </div>
  );
}

function BandChart({ points }: { points: { date: string; module: string; band: number }[] }) {
  const W = 600, H = 120, P = 16;
  const xs = (i: number) => (points.length <= 1 ? P : P + (i * (W - 2 * P)) / (points.length - 1));
  const ys = (b: number) => H - P - ((b - 4) / 5) * (H - 2 * P);
  const path = useMemo(
    () => points.map((p, i) => `${i === 0 ? "M" : "L"} ${xs(i).toFixed(1)} ${ys(p.band).toFixed(1)}`).join(" "),
    [points], // eslint-disable-line react-hooks/exhaustive-deps
  );
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="h-32 w-full" preserveAspectRatio="none">
      {[5, 6, 7, 8].map((b) => (
        <line key={b} x1={P} x2={W - P} y1={ys(b)} y2={ys(b)} stroke="currentColor" className="text-border" strokeWidth="1" />
      ))}
      <path d={path} fill="none" stroke="#4a90d9" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />
      {points.map((p, i) => (
        <circle key={i} cx={xs(i)} cy={ys(p.band)} r="3" fill={SKILL_COLOR[p.module] ?? "#4a90d9"} />
      ))}
    </svg>
  );
}
