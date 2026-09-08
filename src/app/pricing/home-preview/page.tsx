"use client";

// TEMPORARY design preview for the /home colour + elevation pass. Lives under
// /pricing so AuthGate lets it through without a session. Delete once the
// design is signed off.

import Link from "next/link";
import {
  ArrowRight,
  BookOpen,
  CalendarBlank,
  ChartLineUp,
  CheckCircle,
  Clock,
  Flame,
  Headphones,
  Lightning,
  PencilLine,
  Star,
  Target,
  Trophy,
} from "@phosphor-icons/react";
import { SKILL_BORDER, TILE } from "@/app/home/today-route";
import ProgressEdge from "@/components/home/progress-edge";

const PREVIEW_ICON = { BookOpen, Headphones, PencilLine } as const;

const challenges = [
  {
    id: "1",
    category: "reading" as const,
    title: "Matching Headings",
    desc: "8 questions from Cambridge 18",
    color: "text-blue-500",
    icon: "BookOpen" as const,
    xp: 25,
    personalized: true,
  },
  {
    id: "2",
    category: "listening" as const,
    title: "Note Completion",
    desc: "10 questions · Section 2",
    color: "text-violet-500",
    icon: "Headphones" as const,
    xp: 30,
  },
  {
    id: "3",
    category: "writing" as const,
    title: "Task 2 — Opinion essay",
    desc: "40 min · graded by AI",
    color: "text-coral",
    icon: "PencilLine" as const,
    xp: 50,
  },
];

export default function HomePreviewPage() {
  return (
    <div className="min-h-screen bg-background px-8 py-10 text-foreground">
      <div className="mx-auto max-w-[1200px] space-y-10">
        <p className="text-[11px] font-black uppercase tracking-[0.16em] text-muted">
          /home — colour + elevation pass
        </p>

        {/* ── Header: greeting + stat rail ── */}
        <section className="flex items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-black tracking-tight">Hello, Avazbek</h1>
            <p className="mt-1 text-sm text-muted">
              42 days to test day — one drill at a time.
            </p>
          </div>
          <div className="pane flex flex-wrap items-center rounded-full px-1 py-0.5">
            <Stat icon={Star} tint="text-amber-500">2,480</Stat>
            <Divider />
            <Stat icon={Trophy} tint="text-violet-500">Lv 7</Stat>
            <Divider />
            <Stat icon={CheckCircle} tint="text-primary">
              12<span className="font-medium text-muted"> lessons</span>
            </Stat>
            <Divider />
            <Stat icon={ChartLineUp} tint="text-blue-500">
              340<span className="font-medium text-muted"> pts</span>
            </Stat>
            <Divider />
            <Stat icon={Flame} tint="text-orange-500">
              9<span className="font-medium text-muted"> days</span>
            </Stat>
          </div>
        </section>

        {/* ── Goal cards ── */}
        <section className="grid grid-cols-4 gap-4">
          <Goal icon={CalendarBlank} tint="text-coral" label="Test day">
            <p className="flex items-baseline gap-1.5 text-4xl font-black leading-none">
              42<span className="text-sm font-bold text-muted">days</span>
            </p>
            <div className="mt-3.5">
              <Bar pct={38} barClass="bg-coral" />
              <p className="mt-1.5 text-[10px] font-medium text-muted">14 September 2026</p>
            </div>
          </Goal>
          <Goal icon={Target} tint="text-primary" label="Target band">
            <p className="text-4xl font-black leading-none">8.0</p>
            <p className="mt-3.5 text-[11px] font-medium leading-relaxed text-muted">
              Overall goal across all four skills
            </p>
          </Goal>
          <Goal icon={Lightning} tint="text-amber-500" label="XP this week">
            <p className="text-4xl font-black leading-none">640</p>
            <div className="mt-3.5">
              <Bar pct={64} barClass="bg-amber-500" />
              <p className="mt-1.5 text-[10px] font-medium text-muted">640 / 1,000 XP goal</p>
            </div>
          </Goal>
          <Goal icon={Clock} tint="text-blue-500" label="Studied · 7 days">
            <div className="flex h-[52px] items-end justify-between gap-1.5">
              {[40, 65, 20, 80, 55, 30, 90].map((h, i) => (
                <div key={i} className="flex h-full flex-1 flex-col items-center justify-end gap-1">
                  <div
                    className={`w-full rounded-[3px] ${i === 6 ? "bg-blue-500" : "bg-blue-300"}`}
                    style={{ height: `${h}%` }}
                  />
                  <span className="text-[8px] font-bold leading-none text-muted/70">
                    {"MTWTFSS"[i]}
                  </span>
                </div>
              ))}
            </div>
            <p className="mt-2 text-[10px] font-medium text-muted">
              <span className="font-bold text-foreground">35 min</span> today · goal 30 min
            </p>
          </Goal>
        </section>

        {/* ── Daily challenge tiles ── */}
        <section className="pane relative overflow-hidden">
          <ProgressEdge pct={25} barClass="bg-coral" />
          <div className="px-5 pb-4 pt-5">
            <div className="mb-3 flex items-start justify-between gap-3">
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <Target size={16} weight="duotone" className="shrink-0 text-coral" />
                  <h2 className="text-sm font-bold tracking-tight">Daily Challenge</h2>
                </div>
              </div>
              <span className="tag shrink-0 tabular-nums">
                <span className="text-sm font-bold text-foreground">1</span>
                <span className="text-border">/</span>4
              </span>
            </div>
            <div className="grid grid-cols-3 gap-3">
              {challenges.map((task) => {
                const Icon = PREVIEW_ICON[task.icon];
                return (
                  <Link
                    key={task.id}
                    href="#"
                    className={`group flex flex-col rounded-xl p-3.5 ${TILE} ${SKILL_BORDER[task.category]}`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <Icon size={18} weight="duotone" className={`shrink-0 ${task.color}`} />
                      {task.personalized && (
                        <span className="tag shrink-0 text-[10px] uppercase tracking-wide text-coral">
                          For you
                        </span>
                      )}
                    </div>
                    <p className="mt-2 text-[13px] font-bold leading-snug">{task.title}</p>
                    <p className="mt-1 line-clamp-2 text-[11px] leading-relaxed text-muted">
                      {task.desc}
                    </p>
                    <div className="mt-auto flex items-center justify-between gap-2 pt-3">
                      <span className="tabular-nums text-[11px] font-bold text-coral">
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

            <ul className="mt-3 border-t border-border/60 pt-1.5">
              <li className="flex items-center gap-2.5 rounded-lg px-2 py-1.5">
                <CheckCircle size={18} weight="fill" className="shrink-0 text-primary" />
                <Headphones size={15} weight="duotone" className="shrink-0 text-muted/40" />
                <span className="min-w-0 flex-1 truncate text-[13px] font-semibold text-muted">
                  Sentence Completion
                </span>
                <span className="shrink-0 tabular-nums text-[11px] font-bold text-foreground">
                  8/10
                </span>
              </li>
            </ul>

            {/* Sharpen-next banner */}
            <Link
              href="#"
              className={`group mt-7 flex items-center justify-between gap-3 rounded-lg px-4 py-3 ${TILE} border-l-coral/70`}
            >
              <span className="flex min-w-0 items-center gap-2.5">
                <Target size={18} weight="duotone" className="shrink-0 text-coral" />
                <span className="min-w-0">
                  <span className="block text-[13px] font-bold">
                    Sharpen next: Matching Headings
                  </span>
                  <span className="block text-[11px] text-muted">
                    Your weakest type at 52% · drill it now
                  </span>
                </span>
              </span>
              <ArrowRight
                size={16}
                weight="bold"
                className="shrink-0 text-coral transition-transform group-hover:translate-x-0.5"
              />
            </Link>
          </div>
        </section>

        {/* ── Right-column cards ── */}
        <section className="grid grid-cols-3 gap-5">
          <div className="pane overflow-hidden">
            <div className="flex items-center justify-between border-b border-border/30 px-6 py-4">
              <div className="flex items-center gap-2">
                <Trophy size={16} weight="duotone" className="text-amber-500" />
                <span className="text-sm font-bold">Leaderboard</span>
              </div>
              <span className="tag uppercase tracking-wide">Soon</span>
            </div>
            <div className="flex flex-col items-center gap-3 px-6 py-10 text-center">
              <Trophy size={28} weight="duotone" className="text-amber-500" />
              <div className="space-y-1">
                <p className="text-sm font-bold">Coming Soon</p>
                <p className="max-w-[180px] text-xs leading-relaxed text-muted">
                  Compete with other learners and climb the weekly rankings.
                </p>
              </div>
            </div>
          </div>

          <div className="pane pane-interactive p-6">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <BookOpen size={20} weight="duotone" className="text-emerald-500" />
                <span className="text-sm font-black">Vocabulary</span>
              </div>
              <span className="tag">6 decks</span>
            </div>
            <div className="mt-3 flex items-baseline gap-1">
              <span className="text-2xl font-black">2,140</span>
              <span className="text-xs font-semibold text-muted">words ready to learn</span>
            </div>
            <div className="mt-3 flex h-[44px] items-end gap-1.5">
              {[100, 74, 60, 45, 38, 22].map((h, i) => (
                <div
                  key={i}
                  className="flex-1 rounded-[3px] bg-emerald-500/25 transition-all hover:bg-emerald-500/45"
                  style={{ height: `${h}%` }}
                />
              ))}
            </div>
            <div className="mt-3 inline-flex items-center gap-1 text-xs font-bold">
              Browse decks <ArrowRight size={12} weight="bold" />
            </div>
          </div>

          <div className="pane overflow-hidden">
            <div className="px-6 pt-6 pb-4">
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-1.5 text-4xl font-black text-amber-500">
                  <Flame size={24} weight="fill" />9
                </span>
                <span className="tag">day streak</span>
              </div>
              <p className="mt-2 flex items-center gap-1.5 text-sm font-bold text-primary">
                <CheckCircle size={14} weight="fill" />
                Streak secured for today!
              </p>
            </div>
            <div className="border-t border-border/30 px-6 py-4">
              <div className="mb-3 flex items-center justify-between">
                <span className="text-xs font-bold">Daily Rewards</span>
                <span className="text-[10px] font-bold text-muted">Day 4/7</span>
              </div>
              <div className="grid grid-cols-7 gap-2">
                {[0, 1, 2, 3, 4, 5, 6].map((i) => (
                  <div key={i} className="flex flex-col items-center">
                    <div
                      className={`relative flex h-10 w-10 items-center justify-center rounded-full ${
                        i < 3
                          ? "bg-surface ring-1 ring-black/[0.06]"
                          : i === 3
                            ? "bg-white ring-2 ring-primary"
                            : "bg-surface/60 opacity-40"
                      }`}
                    >
                      {i < 3 ? (
                        <CheckCircle size={20} weight="fill" className="text-primary" />
                      ) : (
                        <Star size={18} weight="duotone" className="text-amber-500" />
                      )}
                      {i === 3 && (
                        <span className="absolute -right-0.5 -top-0.5 h-2.5 w-2.5 rounded-full bg-primary" />
                      )}
                    </div>
                    <span
                      className={`mt-1 whitespace-nowrap text-[9px] font-bold ${
                        i < 3 ? "text-muted line-through" : "text-muted"
                      }`}
                    >
                      +{(i + 1) * 10}
                    </span>
                  </div>
                ))}
              </div>
              <button className="btn-solid mt-3 flex w-full items-center justify-center gap-2 text-sm font-bold">
                Claim Today&apos;s Reward
              </button>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}

function Stat({
  icon: Icon,
  tint,
  children,
}: {
  icon: React.ElementType;
  tint: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex items-center gap-1.5 px-3 py-1.5">
      <Icon size={14} weight="fill" className={tint} />
      <span className="text-xs font-bold text-foreground">{children}</span>
    </div>
  );
}

function Divider() {
  return <div className="h-5 w-px shrink-0 bg-border" />;
}

function Goal({
  icon: Icon,
  tint,
  label,
  children,
}: {
  icon: React.ElementType;
  tint: string;
  label: string;
  children: React.ReactNode;
}) {
  return (
    <div className="pane p-5">
      <div className="mb-3 flex items-center gap-2">
        <Icon size={15} weight="duotone" className={tint} />
        <span className="text-[10px] font-bold uppercase tracking-wider text-muted">{label}</span>
      </div>
      {children}
    </div>
  );
}

function Bar({ pct, barClass }: { pct: number; barClass: string }) {
  return (
    <div className="h-2 w-full overflow-hidden rounded-full bg-border/80">
      <div className={`h-full rounded-full ${barClass}`} style={{ width: `${pct}%` }} />
    </div>
  );
}
