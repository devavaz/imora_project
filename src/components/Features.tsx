"use client";

import {
  VideoCamera,
  Flame,
  Trophy,
  ChartLineUp,
  UsersThree,
  Star,
  Play,
  CheckCircle,
  Lightning,
  Crosshair,
  Brain,
  Crown,
} from "@phosphor-icons/react";

export default function Features() {
  return (
    <section
      className="relative z-10 overflow-hidden px-8 py-28 max-md:px-5 max-md:py-16"
      style={{
        background: [
          "radial-gradient(ellipse 80% 60% at 10% 20%, rgba(46,204,113,0.08) 0%, transparent 60%)",
          "radial-gradient(ellipse 60% 80% at 90% 80%, rgba(16,185,129,0.07) 0%, transparent 55%)",
          "radial-gradient(ellipse 50% 50% at 50% 50%, rgba(46,204,113,0.04) 0%, transparent 70%)",
          "radial-gradient(ellipse 70% 40% at 80% 10%, rgba(39,174,96,0.06) 0%, transparent 50%)",
          "radial-gradient(ellipse 40% 60% at 20% 90%, rgba(52,211,153,0.06) 0%, transparent 50%)",
          "linear-gradient(180deg, #ffffff 0%, #f5fcf7 50%, #ffffff 100%)",
        ].join(", "),
      }}
    >
      <div className="mx-auto max-w-[1120px]">
        {/* Section Header */}
        <div className="mb-16 text-center max-md:mb-10">
          <div className="mb-4 inline-flex items-center gap-2 rounded-full border border-primary/20 bg-primary/5 px-4 py-1.5">
            <Star size={14} weight="fill" className="text-primary" />
            <span className="text-xs font-semibold uppercase tracking-widest text-primary">
              Everything you need
            </span>
          </div>
          <h2 className="mx-auto max-w-[700px] text-[clamp(1.75rem,4vw,2.75rem)] font-black leading-tight tracking-tight text-foreground">
            Practice smarter. Stay hooked. Score higher.
          </h2>
          <p className="mx-auto mt-4 max-w-[600px] text-lg leading-relaxed text-muted max-md:text-base">
            Every feature is designed to keep you engaged, motivated, and
            improving — day after day.
          </p>
        </div>

        {/* Bento Grid — 3 columns */}
        <div className="grid auto-rows-[minmax(200px,auto)] grid-cols-3 gap-5 max-lg:grid-cols-2 max-md:grid-cols-1 max-md:auto-rows-auto">

          {/* Card 1 — Video Lessons (2 col) */}
          <div className="premium-card group col-span-2 rounded-2xl border border-border bg-white p-8 transition-all duration-500 hover:border-primary/30 hover:shadow-[0_16px_48px_rgba(46,204,113,0.1)] max-lg:col-span-1 max-md:p-6">
            <div className="flex items-start gap-4">
              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-coral/10 to-coral/5 ring-1 ring-coral/10">
                <VideoCamera size={26} weight="duotone" className="text-coral" />
              </div>
              <div>
                <h3 className="text-lg font-bold text-foreground">Recorded Video Lessons</h3>
                <p className="mt-1.5 text-[15px] leading-relaxed text-muted">
                  Expert-taught lessons for every topic. Watch, rewind, and master concepts at your own pace.
                </p>
              </div>
            </div>
            <div className="mt-7 grid grid-cols-3 gap-3 max-sm:grid-cols-1">
              <LessonCard title="Solving Quadratics" duration="12 min" category="Math" watched={true} />
              <LessonCard title="Evidence in Passages" duration="9 min" category="Reading" watched={true} />
              <LessonCard title="Comma Rules" duration="7 min" category="Writing" watched={false} />
            </div>
          </div>

          {/* Card 2 — Streaks (1 col, tall) */}
          <div className="premium-card group row-span-2 rounded-2xl border border-border bg-white p-8 transition-all duration-500 hover:border-primary/30 hover:shadow-[0_16px_48px_rgba(46,204,113,0.1)] max-lg:row-span-1 max-md:p-6">
            <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-gradient-to-br from-amber-500/10 to-amber-400/5 ring-1 ring-amber-500/10">
              <Flame size={26} weight="duotone" className="text-amber-500" />
            </div>
            <h3 className="mt-5 text-lg font-bold text-foreground">Daily Streaks</h3>
            <p className="mt-1.5 text-[15px] leading-relaxed text-muted">
              Build consistency. Don&apos;t break the chain — your streak grows every day you practice.
            </p>

            <div className="mt-7 flex flex-col items-center gap-5">
              <div className="flex items-baseline gap-1.5">
                <span className="text-5xl font-black bg-gradient-to-b from-amber-500 to-amber-600 bg-clip-text text-transparent">27</span>
                <span className="text-sm font-medium text-muted">day streak</span>
              </div>
              <div className="w-full space-y-1.5">
                <div className="flex justify-between px-1 text-[10px] font-medium text-muted">
                  <span>Mon</span><span>Tue</span><span>Wed</span><span>Thu</span><span>Fri</span><span>Sat</span><span>Sun</span>
                </div>
                {[
                  [true, true, true, true, true, true, true],
                  [true, true, true, true, true, true, true],
                  [true, true, true, true, true, true, false],
                ].map((week, wi) => (
                  <div key={wi} className="flex gap-1.5">
                    {week.map((done, di) => (
                      <div
                        key={di}
                        className={`h-7 flex-1 rounded-md transition-colors ${
                          done
                            ? "bg-gradient-to-b from-amber-400 to-amber-500 shadow-sm shadow-amber-500/20"
                            : "bg-border"
                        } ${!done && wi === 2 ? "animate-pulse border-2 border-dashed border-amber-400 bg-amber-50" : ""}`}
                      />
                    ))}
                  </div>
                ))}
              </div>
              <p className="text-center text-xs text-muted">
                Practice today to keep your streak alive!
              </p>
            </div>
          </div>

          {/* Card 3 — Rewards & XP (2 col) */}
          <div className="premium-card group col-span-2 rounded-2xl border border-border bg-white p-8 transition-all duration-500 hover:border-primary/30 hover:shadow-[0_16px_48px_rgba(46,204,113,0.1)] max-lg:col-span-1 max-md:p-6">
            <div className="flex items-start gap-4">
              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-primary/10 to-primary/5 ring-1 ring-primary/10">
                <Trophy size={26} weight="duotone" className="text-primary" />
              </div>
              <div>
                <h3 className="text-lg font-bold text-foreground">Rewards & XP System</h3>
                <p className="mt-1.5 text-[15px] leading-relaxed text-muted">
                  Earn XP for every question, unlock badges, and level up. Learning feels like a game.
                </p>
              </div>
            </div>
            <div className="mt-7 flex items-center gap-4 max-sm:flex-col max-sm:items-stretch max-sm:gap-3">
              <BadgeItem icon={<Lightning size={18} weight="duotone" />} label="Speed Demon" desc="50 fast answers" unlocked />
              <BadgeItem icon={<Crosshair size={18} weight="duotone" />} label="Sharpshooter" desc="10 perfect sets" unlocked />
              <BadgeItem icon={<Brain size={18} weight="duotone" />} label="Math Master" desc="All algebra done" unlocked={false} />
              <div className="ml-auto flex items-center gap-2.5 rounded-full bg-gradient-to-r from-primary/10 to-emerald-400/10 px-5 py-2.5 ring-1 ring-primary/15 max-sm:ml-0 max-sm:justify-center">
                <span className="text-sm font-black text-primary">2,480 XP</span>
                <div className="h-3 w-px bg-primary/20" />
                <span className="text-xs font-semibold text-primary/70">Level 12</span>
              </div>
            </div>
          </div>

          {/* Card 4 — Progress Dashboard (1 col) */}
          <div className="premium-card group rounded-2xl border border-border bg-white p-8 transition-all duration-500 hover:border-primary/30 hover:shadow-[0_16px_48px_rgba(46,204,113,0.1)] max-md:p-6">
            <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-gradient-to-br from-blue/10 to-blue/5 ring-1 ring-blue/10">
              <ChartLineUp size={26} weight="duotone" className="text-blue" />
            </div>
            <h3 className="mt-5 text-lg font-bold text-foreground">Progress Dashboard</h3>
            <p className="mt-1.5 text-[15px] leading-relaxed text-muted">
              See exactly where you stand with score trends, topic breakdowns, and time analytics.
            </p>
            <div className="mt-6 flex items-end gap-[5px]">
              {[30, 38, 35, 45, 42, 52, 58, 65, 72, 80].map((h, i) => (
                <div
                  key={i}
                  className="flex-1 rounded-t-sm transition-all duration-300"
                  style={{
                    height: `${h}px`,
                    background: i >= 7
                      ? "linear-gradient(to top, var(--color-primary), #34d399)"
                      : "var(--color-border)",
                  }}
                />
              ))}
            </div>
          </div>

          {/* Card 5 — Leaderboard (1 col) */}
          <div className="premium-card group rounded-2xl border border-border bg-white p-8 transition-all duration-500 hover:border-primary/30 hover:shadow-[0_16px_48px_rgba(46,204,113,0.1)] max-md:p-6">
            <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-gradient-to-br from-violet-500/10 to-violet-400/5 ring-1 ring-violet-500/10">
              <UsersThree size={26} weight="duotone" className="text-violet-500" />
            </div>
            <h3 className="mt-5 text-lg font-bold text-foreground">Weekly Leaderboard</h3>
            <p className="mt-1.5 text-[15px] leading-relaxed text-muted">
              Compete with other students. Top 10 each week earn bonus XP and exclusive badges.
            </p>
            <div className="mt-6 space-y-2">
              <LeaderRow rank={1} name="Priya S." xp="3,240" you={false} />
              <LeaderRow rank={2} name="Marcus T." xp="2,890" you={false} />
              <LeaderRow rank={3} name="You" xp="2,480" you={true} />
            </div>
          </div>

          {/* Card 6 — Daily Challenges (1 col) */}
          <div className="premium-card group rounded-2xl border border-border bg-white p-8 transition-all duration-500 hover:border-primary/30 hover:shadow-[0_16px_48px_rgba(46,204,113,0.1)] max-md:p-6">
            <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-gradient-to-br from-emerald-500/10 to-emerald-400/5 ring-1 ring-emerald-500/10">
              <Star size={26} weight="duotone" className="text-emerald-500" />
            </div>
            <h3 className="mt-5 text-lg font-bold text-foreground">Daily Challenges</h3>
            <p className="mt-1.5 text-[15px] leading-relaxed text-muted">
              Fresh 5-question challenges every day. Quick, focused, and rewarding.
            </p>
            <div className="mt-6 flex items-center gap-3">
              <div className="relative h-14 w-14">
                <svg className="h-14 w-14 -rotate-90" viewBox="0 0 56 56">
                  <circle cx="28" cy="28" r="24" fill="none" stroke="var(--color-border)" strokeWidth="4" />
                  <circle cx="28" cy="28" r="24" fill="none" stroke="url(#progressGrad)" strokeWidth="4" strokeDasharray="150.8" strokeDashoffset="30.16" strokeLinecap="round" />
                  <defs>
                    <linearGradient id="progressGrad" x1="0%" y1="0%" x2="100%" y2="0%">
                      <stop offset="0%" stopColor="#10b981" />
                      <stop offset="100%" stopColor="#34d399" />
                    </linearGradient>
                  </defs>
                </svg>
                <span className="absolute inset-0 flex items-center justify-center text-xs font-bold text-foreground">4/5</span>
              </div>
              <div className="text-xs text-muted leading-relaxed">
                <span className="block font-semibold text-foreground">Almost there!</span>
                1 question left for today&apos;s bonus
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

function LessonCard({
  title,
  duration,
  category,
  watched,
}: {
  title: string;
  duration: string;
  category: string;
  watched: boolean;
}) {
  return (
    <div className="flex flex-col gap-2 rounded-xl border border-border bg-surface/60 p-3.5 transition-all hover:border-primary/20 hover:shadow-sm">
      <div className="flex h-16 items-center justify-center rounded-lg bg-gradient-to-br from-foreground/5 to-foreground/[0.02]">
        <Play size={28} weight="duotone" className={watched ? "text-primary" : "text-muted"} />
      </div>
      <p className="text-xs font-semibold text-foreground">{title}</p>
      <div className="flex items-center justify-between">
        <span className="text-[10px] text-muted">{duration} · {category}</span>
        {watched && <CheckCircle size={14} weight="duotone" className="text-primary" />}
      </div>
    </div>
  );
}

function BadgeItem({
  icon,
  label,
  desc,
  unlocked,
}: {
  icon: React.ReactNode;
  label: string;
  desc: string;
  unlocked: boolean;
}) {
  return (
    <div
      className={`relative flex items-center gap-2.5 rounded-xl border px-4 py-2.5 transition-all overflow-hidden ${
        unlocked
          ? "border-primary/20 bg-primary/5"
          : "border-border bg-surface opacity-50"
      }`}
    >
      {unlocked && (
        <div className="absolute inset-0 bg-gradient-to-r from-transparent via-white/40 to-transparent -translate-x-full group-hover:translate-x-full transition-transform duration-1000" />
      )}
      <span className={unlocked ? "text-primary" : "text-muted"}>{icon}</span>
      <div>
        <p className="text-xs font-bold text-foreground">{label}</p>
        <p className="text-[10px] text-muted">{desc}</p>
      </div>
    </div>
  );
}

function LeaderRow({
  rank,
  name,
  xp,
  you,
}: {
  rank: number;
  name: string;
  xp: string;
  you: boolean;
}) {
  return (
    <div
      className={`flex items-center gap-3 rounded-lg px-3 py-2.5 transition-all ${
        you ? "bg-primary/8 border border-primary/20 shadow-sm shadow-primary/5" : "bg-surface/60 hover:bg-surface"
      }`}
    >
      <span
        className={`flex h-6 w-6 items-center justify-center rounded-full text-[11px] font-bold shadow-sm ${
          rank === 1
            ? "bg-gradient-to-b from-amber-400 to-amber-500 text-white"
            : rank === 2
              ? "bg-gradient-to-b from-gray-300 to-gray-400 text-white"
              : "bg-gradient-to-b from-amber-600 to-amber-700 text-white"
        }`}
      >
        {rank === 1 ? <Crown size={12} weight="fill" /> : rank}
      </span>
      <span className={`flex-1 text-sm font-semibold ${you ? "text-primary" : "text-foreground"}`}>
        {name}
      </span>
      <span className="text-xs font-bold text-muted">{xp} XP</span>
    </div>
  );
}
