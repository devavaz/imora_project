"use client";

// Levels & achievements modal — FRONTEND PLACEHOLDER.
// Tiered achievement categories (Bronze → Diamond) with hexagonal metallic
// medals, styled to match the home dashboard: white cards, subtle rings,
// sans `font-black` headers, icon chips and StatPills. Thresholds are
// hardcoded; only level/streak/lessons read real profile stats — the rest
// stay at 0 until backend tracking ships.

import { useMemo } from "react";
import { Dialog } from "@base-ui/react/dialog";
import {
  Trophy,
  GraduationCap,
  Flame,
  Lightning,
  BookOpen,
  Headphones,
  Target,
  Sparkle,
  SealCheck,
  Medal,
  Lock,
  X,
  type Icon,
} from "@phosphor-icons/react";
import { cn } from "@/lib/utils";
import { levelFromXp, levelTitle } from "@/lib/levels";
import { previewLevelUp } from "@/components/LevelUpWatcher";
import AnimatedNumber from "@/components/AnimatedNumber";

type Stats = { xp: number; streak: number; lessons: number; level: number };

// Five universal tiers. `metal` drives the earned medal's metallic gradient,
// `tintBg`/`tint` style the next-tier state, `dot` the legend + progress bar.
type Tier = { name: string; metal: string; tintBg: string; tint: string; dot: string };
const TIERS: Tier[] = [
  { name: "Bronze", metal: "linear-gradient(150deg,#e0a86b 8%,#b4702f 92%)", tintBg: "bg-amber-700/10", tint: "text-amber-700", dot: "bg-amber-700" },
  { name: "Silver", metal: "linear-gradient(150deg,#e8edf3 8%,#9aa6b8 92%)", tintBg: "bg-slate-400/15", tint: "text-slate-500", dot: "bg-slate-400" },
  { name: "Gold", metal: "linear-gradient(150deg,#ffe08a 8%,#e0a31c 92%)", tintBg: "bg-amber-400/15", tint: "text-amber-500", dot: "bg-amber-400" },
  { name: "Platinum", metal: "linear-gradient(150deg,#bdf0f7 8%,#3fb6cf 92%)", tintBg: "bg-sky-400/15", tint: "text-sky-500", dot: "bg-sky-400" },
  { name: "Diamond", metal: "linear-gradient(150deg,#d9ccff 8%,#8b6ef0 92%)", tintBg: "bg-violet-400/15", tint: "text-violet-500", dot: "bg-violet-400" },
];

type Category = {
  id: string;
  name: string;
  icon: Icon;
  tint: string; // icon-chip colour (category identity)
  chip: string; // icon-chip bg
  ring: string; // tinted card border (active cards)
  wash: string; // faint gradient wash from the category hue
  bar: string; // in-progress bar fill in the category hue
  thresholds: [number, number, number, number, number];
  value: (s: Stats) => number;
  desc: (next: number, tier: string) => string;
  /** True until backend tracking for this category ships — rendered as locked. */
  comingSoon?: boolean;
};

// Category tints follow the home dashboard's per-skill hues. Each card carries a
// matching tinted border + wash + progress bar so the grid reads as colour-coded
// identity (same language as the dashboard) rather than a sheet of grey. The
// first four are wired to real profile stats; the rest are flagged `comingSoon`
// until their backend tracking ships, so they render as locked rather than 0.
const CATEGORIES: Category[] = [
  { id: "scholar", name: "Scholar", icon: GraduationCap, tint: "text-amber-500", chip: "bg-amber-500/10", ring: "ring-amber-500/20", wash: "from-amber-500/[0.05]", bar: "bg-amber-400", thresholds: [2, 4, 6, 8, 10], value: (s) => s.level, desc: (n, t) => `Reach level ${n} to earn ${t}` },
  { id: "streak", name: "Streak", icon: Flame, tint: "text-orange-500", chip: "bg-orange-500/10", ring: "ring-orange-500/20", wash: "from-orange-500/[0.05]", bar: "bg-orange-400", thresholds: [3, 7, 14, 30, 60], value: (s) => s.streak, desc: (n, t) => `Study ${n} days in a row to reach ${t}` },
  { id: "milestone", name: "Milestone", icon: SealCheck, tint: "text-primary", chip: "bg-primary/10", ring: "ring-primary/20", wash: "from-primary/[0.05]", bar: "bg-primary", thresholds: [1, 10, 25, 50, 100], value: (s) => s.lessons, desc: (n, t) => `Complete ${n} lessons to reach ${t}` },
  { id: "xp", name: "XP Hunter", icon: Lightning, tint: "text-violet-500", chip: "bg-violet-500/10", ring: "ring-violet-500/20", wash: "from-violet-500/[0.05]", bar: "bg-violet-400", thresholds: [100, 500, 1000, 5000, 10000], value: (s) => s.xp, desc: (n, t) => `Bank ${n.toLocaleString()} XP to reach ${t}` },
  { id: "sharpshooter", name: "Sharpshooter", icon: Target, tint: "text-coral", chip: "bg-coral/10", ring: "ring-coral/20", wash: "from-coral/[0.05]", bar: "bg-coral", thresholds: [1, 5, 15, 30, 50], value: () => 0, desc: (n, t) => `Ace ${n} drills at 100% to reach ${t}`, comingSoon: true },
  { id: "vocab", name: "Word Wizard", icon: Sparkle, tint: "text-emerald-500", chip: "bg-emerald-500/10", ring: "ring-emerald-500/20", wash: "from-emerald-500/[0.05]", bar: "bg-emerald-400", thresholds: [25, 100, 250, 500, 1000], value: () => 0, desc: (n, t) => `Master ${n} vocab words to reach ${t}`, comingSoon: true },
  { id: "bookworm", name: "Bookworm", icon: BookOpen, tint: "text-blue-500", chip: "bg-blue-500/10", ring: "ring-blue-500/20", wash: "from-blue-500/[0.05]", bar: "bg-blue-400", thresholds: [1, 10, 25, 50, 100], value: () => 0, desc: (n, t) => `Finish ${n} reading sessions to reach ${t}`, comingSoon: true },
  { id: "keen-ear", name: "Keen Ear", icon: Headphones, tint: "text-violet-500", chip: "bg-violet-500/10", ring: "ring-violet-500/20", wash: "from-violet-500/[0.05]", bar: "bg-violet-400", thresholds: [1, 10, 25, 50, 100], value: () => 0, desc: (n, t) => `Finish ${n} listening sessions to reach ${t}`, comingSoon: true },
];

type Derived = {
  cat: Category;
  value: number;
  unlocked: number;
  allDone: boolean;
  nextThreshold: number | null;
  pct: number;
};

export default function AchievementsModal({
  open,
  onOpenChange,
  xp = 0,
  streak = 0,
  lessons = 0,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  xp?: number;
  streak?: number;
  lessons?: number;
}) {
  const info = levelFromXp(xp);
  const stats: Stats = { xp, streak, lessons, level: info.level };

  const derived = useMemo<Derived[]>(
    () =>
      CATEGORIES.map((cat) => {
        if (cat.comingSoon) {
          return { cat, value: 0, unlocked: 0, allDone: false, nextThreshold: null, pct: 0 };
        }
        const value = cat.value(stats);
        const unlocked = cat.thresholds.filter((t) => value >= t).length;
        const allDone = unlocked >= cat.thresholds.length;
        const nextThreshold = allDone ? null : cat.thresholds[unlocked];
        const prev = unlocked > 0 ? cat.thresholds[unlocked - 1] : 0;
        const pct = allDone ? 100 : Math.min(100, Math.round(((value - prev) / (nextThreshold! - prev)) * 100));
        return { cat, value, unlocked, allDone, nextThreshold, pct };
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [xp, streak, lessons, info.level],
  );

  // Totals count only categories that are actually trackable today.
  const totalTiers = CATEGORIES.filter((c) => !c.comingSoon).length * TIERS.length;
  const earnedTiers = derived.reduce((s, d) => s + d.unlocked, 0);
  // Prestige rewards higher tiers more (Bronze=10 … Diamond=50).
  const prestige = derived.reduce((s, d) => s + Array.from({ length: d.unlocked }, (_, i) => (i + 1) * 10).reduce((a, b) => a + b, 0), 0);

  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Backdrop className="fixed inset-0 z-[100] bg-black/45 backdrop-blur-md duration-300 animate-in fade-in" />
        <Dialog.Popup className="fixed left-1/2 top-1/2 z-[110] flex max-h-[92vh] w-[calc(100%-2rem)] max-w-6xl -translate-x-1/2 -translate-y-1/2 flex-col overflow-hidden rounded-3xl bg-background shadow-2xl outline-none duration-300 animate-in fade-in zoom-in-95 max-md:rounded-2xl">
          <Dialog.Close className="absolute right-4 top-4 z-20 flex h-8 w-8 items-center justify-center rounded-full bg-white text-muted shadow-sm ring-1 ring-black/[0.05] transition-colors hover:text-foreground">
            <X size={15} weight="bold" />
          </Dialog.Close>

          <div className="overflow-y-auto p-6 max-md:p-4">
            {/* ── Level hero card ── */}
            <div className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-white via-white to-primary/[0.05] p-6 ring-1 ring-black/[0.04] shadow-[0_1px_3px_rgba(0,0,0,0.04),0_10px_30px_-14px_rgba(0,0,0,0.15)] max-md:rounded-xl max-md:p-4">
              <div className="pointer-events-none absolute -right-8 -top-10 h-36 w-36 rounded-full bg-gradient-to-b from-amber-400/25 to-transparent blur-2xl" />
              <div className="pointer-events-none absolute -bottom-12 -left-10 h-36 w-36 rounded-full bg-gradient-to-t from-primary/15 to-transparent blur-2xl" />
              <div className="relative flex items-center gap-6 max-md:gap-4">
                <LevelRing pct={info.pct} level={info.level} />
                <div className="min-w-0 flex-1">
                  <p className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-muted">
                    <Trophy size={12} weight="fill" className="text-amber-500" />
                    Level {info.level} · Achievements
                  </p>
                  <Dialog.Title className="mt-1 text-2xl font-black tracking-tight text-foreground max-md:text-xl">
                    {info.title}
                  </Dialog.Title>
                  <Dialog.Description className="sr-only">Your level, XP and tiered achievement progress</Dialog.Description>
                  <div className="mt-3 max-w-md">
                    <div className="h-2 w-full overflow-hidden rounded-full bg-border/80">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-primary to-emerald-400 transition-all duration-700"
                        style={{ width: `${info.pct}%` }}
                      />
                    </div>
                    <p className="mt-1.5 text-[10px] font-medium text-muted">
                      <span className="font-bold text-foreground">{info.intoLevel.toLocaleString()}</span>
                      {" / "}{info.span.toLocaleString()} XP to Level {info.level + 1} · {levelTitle(info.level + 1)}
                    </p>
                  </div>
                </div>

                {/* stat pills — same shape as the home header */}
                <div className="flex shrink-0 flex-col gap-2 max-md:hidden">
                  <StatPill icon={Medal} iconClass="text-amber-500" bgClass="border-amber-200/60 bg-amber-50/80" textClass="text-amber-700">
                    <AnimatedNumber value={earnedTiers} className="text-xs font-black text-amber-700" suffix="" />
                    <span className="text-xs font-bold text-amber-700/60">/{totalTiers}</span>
                    <span className="ml-1 text-[11px] font-semibold text-amber-700/70">medals</span>
                  </StatPill>
                  <StatPill icon={Sparkle} iconClass="text-violet-500" bgClass="border-violet-200/60 bg-violet-50/80" textClass="text-violet-700">
                    <AnimatedNumber value={prestige} className="text-xs font-black text-violet-700" suffix="" />
                    <span className="ml-1 text-[11px] font-semibold text-violet-700/70">prestige</span>
                  </StatPill>
                </div>
              </div>
            </div>

            {/* ── Achievements section ── */}
            <div className="mb-3 mt-5 flex items-center justify-between px-1 max-md:mt-4">
              <p className="text-[11px] font-black uppercase tracking-[0.16em] text-muted">Achievements</p>
              <span className="text-[11px] font-bold text-muted">
                <span className="font-black text-primary">{earnedTiers}</span> / {totalTiers} medals earned
              </span>
            </div>

            <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
              {derived.map((d, i) => (
                <CategoryCard key={d.cat.id} d={d} index={i} />
              ))}
            </div>

            {/* ── Footer: tier legend + preview ── */}
            <div className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-white px-5 py-3.5 ring-1 ring-black/[0.04] max-md:rounded-xl max-md:px-4">
              <div className="flex items-center gap-3 max-md:gap-2.5">
                {TIERS.map((t) => (
                  <span key={t.name} className="flex items-center gap-1.5 text-[10px] font-bold text-muted">
                    <span className={cn("h-2.5 w-2.5 rounded-full shadow-sm", t.dot)} />
                    {t.name}
                  </span>
                ))}
              </div>
              <button
                onClick={() => {
                  onOpenChange(false);
                  previewLevelUp();
                }}
                className="flex shrink-0 items-center gap-1.5 rounded-full bg-amber-500/10 px-4 py-1.5 text-[11px] font-bold text-amber-600 transition-all hover:bg-amber-500/20 active:scale-[0.97]"
              >
                <Sparkle size={12} weight="fill" />
                Preview level-up
              </button>
            </div>
          </div>
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

function CategoryCard({ d, index }: { d: Derived; index: number }) {
  const { cat, unlocked, allDone, nextThreshold, pct } = d;
  const comingSoon = !!cat.comingSoon;
  const nextTier = allDone ? null : TIERS[unlocked];
  const Chip = cat.icon;

  return (
    <div
      className={cn(
        "ach-rise group relative overflow-hidden rounded-2xl bg-white p-4 ring-1 shadow-[0_1px_3px_rgba(0,0,0,0.04),0_4px_12px_rgba(0,0,0,0.03)] transition-shadow hover:shadow-[0_1px_3px_rgba(0,0,0,0.05),0_12px_24px_-12px_rgba(0,0,0,0.12)] max-md:rounded-xl max-md:p-3.5",
        comingSoon ? "opacity-75 ring-black/[0.03]" : cat.ring,
      )}
      style={{ animationDelay: `${Math.min(index, 8) * 45}ms` }}
    >
      {/* faint identity wash bleeding from the top, in the category hue */}
      {!comingSoon && (
        <div className={cn("pointer-events-none absolute inset-x-0 top-0 h-20 bg-gradient-to-b to-transparent", cat.wash)} />
      )}

      {/* header — icon chip + name + count, mirrors home Card headers */}
      <div className="relative flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <div className={cn("flex h-7 w-7 items-center justify-center rounded-lg", comingSoon ? "bg-surface/70" : cat.chip)}>
            <Chip size={15} weight="duotone" className={comingSoon ? "text-muted/50" : cat.tint} />
          </div>
          <span className="text-sm font-bold text-foreground">{cat.name}</span>
        </div>
        {comingSoon ? (
          <span className="flex items-center gap-1 rounded-full bg-surface/70 px-2 py-0.5 text-[10px] font-bold text-muted">
            <Lock size={10} weight="fill" /> SOON
          </span>
        ) : allDone ? (
          <span className="flex items-center gap-1 rounded-full bg-primary/10 px-2 py-0.5 text-[10px] font-bold text-primary">
            <SealCheck size={11} weight="fill" /> MAX
          </span>
        ) : (
          <span className="rounded-full bg-surface/70 px-2 py-0.5 text-[10px] font-bold tabular-nums text-muted">{unlocked}/{TIERS.length}</span>
        )}
      </div>

      {/* description */}
      <p className="relative mt-2.5 min-h-[2rem] text-[11px] leading-snug text-muted">
        {comingSoon
          ? "Tracking for this category is coming soon."
          : allDone
            ? "Every tier earned — legendary!"
            : cat.desc(nextThreshold!, nextTier!.name)}
      </p>

      {/* progress to next tier */}
      <div className="relative mt-1 h-1.5 w-full overflow-hidden rounded-full bg-border/60">
        <div
          className={cn("h-full rounded-full transition-all duration-700", comingSoon ? "bg-border" : allDone ? "bg-primary" : cat.bar)}
          style={{ width: `${pct}%` }}
        />
      </div>

      {/* hexagon tier medals */}
      <div className="relative mt-3.5 flex items-center justify-between gap-1.5">
        {cat.thresholds.map((threshold, i) => (
          <TierMedal
            key={i}
            icon={cat.icon}
            tier={TIERS[i]}
            threshold={threshold}
            state={comingSoon ? "locked" : i < unlocked ? "earned" : i === unlocked && !allDone ? "next" : "locked"}
          />
        ))}
      </div>
    </div>
  );
}

function TierMedal({
  icon: Ic,
  tier,
  threshold,
  state,
}: {
  icon: Icon;
  tier: Tier;
  threshold: number;
  state: "earned" | "next" | "locked";
}) {
  const earned = state === "earned";
  const next = state === "next";
  return (
    <div className="group/medal flex flex-col items-center" title={`${tier.name} · ${threshold.toLocaleString()}`}>
      <div className={cn("ach-medal relative h-[46px] w-[40px]", next && "ach-next")}>
        {/* hexagon clipper — holds the fill, bevel and shine */}
        <div
          className={cn("ach-hex absolute inset-0", !earned && (next ? tier.tintBg : "bg-surface/70"))}
          style={earned ? { background: tier.metal } : undefined}
        >
          {earned && <div className="absolute inset-x-0 top-0 h-1/2 bg-gradient-to-b from-white/40 to-transparent" />}
          {earned && <span className="ach-medal-shine" />}
        </div>
        {/* icon layer */}
        <div className="absolute inset-0 flex items-center justify-center">
          <Ic
            size={20}
            weight={earned ? "fill" : "duotone"}
            className={cn(
              "max-md:!size-[17px]",
              earned ? "text-white drop-shadow-[0_1px_1px_rgba(0,0,0,0.3)]" : next ? tier.tint : "text-muted/30",
            )}
          />
        </div>
        {/* lock badge (locked only) */}
        {state === "locked" && (
          <Lock size={9} weight="fill" className="absolute -bottom-1 left-1/2 -translate-x-1/2 rounded-full bg-white p-px text-muted/40 shadow-sm" />
        )}
      </div>
    </div>
  );
}

function StatPill({
  icon: Ic,
  iconClass,
  bgClass,
  textClass,
  children,
}: {
  icon: Icon;
  iconClass: string;
  bgClass: string;
  textClass: string;
  children: React.ReactNode;
}) {
  return (
    <div className={cn("flex items-center gap-1.5 rounded-full border px-3 py-1.5", bgClass)}>
      <Ic size={14} weight="fill" className={iconClass} />
      <span className={cn("flex items-baseline", textClass)}>{children}</span>
    </div>
  );
}

function LevelRing({ pct, level }: { pct: number; level: number }) {
  const r = 42;
  const c = 2 * Math.PI * r;
  return (
    <div className="relative h-24 w-24 shrink-0 max-md:h-20 max-md:w-20">
      <svg viewBox="0 0 100 100" className="h-full w-full -rotate-90">
        <circle cx="50" cy="50" r={r} fill="none" className="stroke-border/80" strokeWidth="7" />
        <circle
          cx="50"
          cy="50"
          r={r}
          fill="none"
          className="stroke-primary"
          strokeWidth="7"
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={c * (1 - pct / 100)}
          style={{ transition: "stroke-dashoffset 0.9s cubic-bezier(0.16,1,0.3,1)" }}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span className="text-[9px] font-black uppercase tracking-widest text-muted">LVL</span>
        <span className="text-3xl font-black leading-none text-foreground max-md:text-2xl">{level}</span>
      </div>
    </div>
  );
}
