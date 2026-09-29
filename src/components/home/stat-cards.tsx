"use client";

import { Flame, Snowflake, Trophy, X } from "@phosphor-icons/react";
import { MAX_LEVEL, levelTitle, type LevelInfo } from "@/lib/levels";
import { XP_PER_LESSON } from "@/lib/curriculum-core";
import {
  MAX_XP_CLIENT_SCORED,
  MAX_XP_PER_SESSION,
  XP_PER_CORRECT_CLIENT,
  XP_PER_CORRECT_SERVER,
} from "@/lib/session-xp";

/**
 * The four dashboard stat cards.
 *
 * Each answers the two questions a bare number cannot: *where did this come
 * from* and *what moves it next*. That is the whole brief — a card that only
 * restates the pill in bigger type has spent a hover for nothing.
 *
 * Every figure is derived from data the dashboard already has, so opening a
 * card costs no request. Rates are imported from the modules that enforce
 * them (`session-xp`, `curriculum-core`) rather than retyped: a card quoting
 * "10 XP per correct" that drifts from what the server pays is worse than no
 * card, because a reader will believe it.
 */

/* ── shared chrome ─────────────────────────────────────────────────────── */

function Head({
  tint,
  wash,
  value,
  label,
  aside,
}: {
  tint: string;
  wash: string;
  value: React.ReactNode;
  label: string;
  aside?: React.ReactNode;
}) {
  return (
    <div className={`flex items-start justify-between gap-3 px-4 pb-3.5 pt-3.5 ${wash}`}>
      <div className="min-w-0">
        <p className={`text-[26px] font-black leading-none tracking-tight ${tint}`}>{value}</p>
        <p className="mt-1.5 text-[11px] font-bold uppercase tracking-[0.1em] text-muted">
          {label}
        </p>
      </div>
      {aside}
    </div>
  );
}

function Row({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-3 py-[5px]">
      <span className="text-[12.5px] text-muted">{label}</span>
      <span className="shrink-0 text-[12.5px] font-bold text-foreground">{value}</span>
    </div>
  );
}

function Bar({ pct, barClass }: { pct: number; barClass: string }) {
  return (
    <div className="h-1.5 w-full overflow-hidden rounded-full bg-border/60">
      <div
        className={`h-full rounded-full transition-[width] duration-500 ${barClass}`}
        style={{ width: `${Math.max(pct > 0 ? 3 : 0, Math.min(100, pct))}%` }}
      />
    </div>
  );
}

function Note({ children }: { children: React.ReactNode }) {
  return (
    <p className="border-t border-border/60 px-4 py-2.5 text-[11px] leading-relaxed text-muted">
      {children}
    </p>
  );
}

/* ── XP ────────────────────────────────────────────────────────────────── */

function getXpTone(pct: number): string {
  if (pct >= 100) return "bg-primary";
  if (pct >= 80) return "bg-emerald-500";
  if (pct >= 50) return "bg-amber-500";
  return "bg-orange-400";
}

function getXpTint(pct: number): string {
  if (pct >= 100) return "text-primary";
  if (pct >= 80) return "text-emerald-600";
  if (pct >= 50) return "text-amber-600";
  return "text-orange-500";
}

export function XpCard({
  xp,
  weeklyXp,
  weeklyXpGoal,
}: {
  xp: number;
  weeklyXp: number;
  weeklyXpGoal: number;
}) {
  const pct = weeklyXpGoal > 0 ? Math.round((weeklyXp / weeklyXpGoal) * 100) : 0;
  const barClass = getXpTone(pct);
  const tintClass = getXpTint(pct);

  return (
    <>
      <Head
        tint={tintClass}
        wash="bg-gradient-to-br from-amber-50 to-transparent"
        value={xp.toLocaleString()}
        label="Total XP"
        aside={
          <div className="text-right">
            <p className={`text-[13px] font-black ${tintClass}`}>
              {weeklyXp.toLocaleString()}
            </p>
            <p className="text-[10px] font-semibold uppercase tracking-wider text-muted">
              this week
            </p>
          </div>
        }
      />
      <div className="px-4 pb-3">
        <Bar pct={Math.min(pct, 100)} barClass={barClass} />
        <p className="mt-1.5 text-[11px] font-medium text-muted">
          {weeklyXp.toLocaleString()} / {weeklyXpGoal.toLocaleString()} XP {pct >= 100 ? "goal reached!" : "to goal"}
        </p>
      </div>
      <div className="border-t border-border/60 px-4 py-2">
        <p className="pb-1 pt-0.5 text-[10px] font-black uppercase tracking-[0.12em] text-muted">
          What pays XP
        </p>
        <Row label="Full test, per correct" value={`${XP_PER_CORRECT_SERVER} XP`} />
        <Row label="Drill, per correct" value={`${XP_PER_CORRECT_CLIENT} XP`} />
        <Row label="Lesson finished" value={`${XP_PER_LESSON} XP`} />
      </div>
      <Note>
        A full test pays up to {MAX_XP_PER_SESSION} XP, a drill up to{" "}
        {MAX_XP_CLIENT_SCORED}. Every lesson pays once.
      </Note>
    </>
  );
}

/* ── Level ─────────────────────────────────────────────────────────────── */

export function LevelCard({ level }: { level: LevelInfo }) {
  const remaining = Math.max(0, level.span - level.intoLevel);
  return (
    <>
      <Head
        tint="text-violet-500"
        wash="bg-gradient-to-br from-violet-50 to-transparent"
        value={`Lv ${level.level}`}
        label={level.title}
        aside={
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-violet-500/10">
            <Trophy size={20} weight="fill" className="text-violet-500" />
          </div>
        }
      />
      <div className="px-4 pb-3">
        <Bar pct={level.pct} barClass="bg-violet-500" />
        <p className="mt-1.5 text-[11px] font-medium text-muted">
          {level.isMax
            ? `${level.intoLevel.toLocaleString()} XP past the top level`
            : `${level.intoLevel.toLocaleString()} / ${level.span.toLocaleString()} XP into this level`}
        </p>
      </div>
      <div className="border-t border-border/60 px-4 py-2">
        {level.isMax ? (
          <Row label="Top level" value={`${level.intoLevel.toLocaleString()} XP past it`} />
        ) : (
          <>
            <Row
              label={`Next — ${levelTitle(level.level + 1)}`}
              value={`${remaining.toLocaleString()} XP`}
            />
            <Row label="Reached at" value={`${level.nextThreshold.toLocaleString()} XP total`} />
          </>
        )}
      </div>
      <Note>
        {level.isMax
          ? `${MAX_LEVEL} of ${MAX_LEVEL} — there is no level above this one.`
          : "Each level is wider than the last, so the climb slows as the band does."}
      </Note>
    </>
  );
}

/* ── Lessons ───────────────────────────────────────────────────────────── */

export function LessonsCard({
  lessons,
  today,
}: {
  lessons: number;
  today: number;
}) {
  return (
    <>
      <Head
        tint="text-primary"
        wash="bg-gradient-to-br from-primary/10 to-transparent"
        value={lessons.toLocaleString()}
        label="Lessons finished"
        aside={
          <div className="text-right">
            <p className="text-[13px] font-black text-foreground">{today}</p>
            <p className="text-[10px] font-semibold uppercase tracking-wider text-muted">
              today
            </p>
          </div>
        }
      />
      <div className="border-t border-border/60 px-4 py-2">
        <Row
          label="Earned from lessons"
          value={`${(lessons * XP_PER_LESSON).toLocaleString()} XP`}
        />
        <Row label="Each one pays" value={`${XP_PER_LESSON} XP`} />
      </div>
      <Note>
        Counts every lesson across courses, the Roadmap and admission packages —
        each one once, however many times you reopen it.
      </Note>
    </>
  );
}

/* ── Streak ────────────────────────────────────────────────────────────── */

/**
 * The week strip is the point of this card. A streak number alone cannot say
 * whether it is about to break, and the seven days behind it can — which is
 * also why the days are the *trailing* seven rather than a calendar week: a
 * calendar week spends its first days showing a run that already ended.
 */
export function StreakCard({
  streak,
  longest,
  freezes,
  days,
}: {
  streak: number;
  longest: number;
  freezes: number;
  days: { date: string; label: string; minutes: number }[];
}) {
  /* Consistency score: how many of the last 7 days were studied */
  const studiedDays = days.filter((d) => d.minutes > 0).length;
  const consistency = Math.round((studiedDays / days.length) * 100);

  return (
    <>
      <Head
        tint="text-orange-500"
        wash="bg-gradient-to-br from-orange-50 to-transparent"
        value={streak.toLocaleString()}
        label="Day streak"
        aside={
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-orange-500/10">
            <Flame size={20} weight="fill" className="text-orange-500" />
          </div>
        }
      />
      <div className="px-4 pb-3">
        <Bar pct={consistency} barClass="bg-orange-500" />
        <p className="mt-1.5 text-[11px] font-medium text-muted">
          {studiedDays}/{days.length} days studied this week
        </p>
      </div>
      <div className="flex items-end justify-between gap-1 px-4 pb-3.5">
        {days.map((d, i) => {
          const studied = d.minutes > 0;
          const isToday = i === days.length - 1;
          return (
            <div key={d.date} className="flex flex-1 flex-col items-center gap-1.5">
              <span
                title={studied ? `${d.minutes} min` : "No practice"}
                className={`flex h-7 w-7 items-center justify-center rounded-lg transition-colors ${
                  studied
                    ? "bg-orange-500/12 text-orange-500"
                    : isToday
                      ? "border border-dashed border-orange-300 text-orange-300"
                      : "text-border"
                }`}
              >
                {studied ? (
                  <Flame size={16} weight="fill" />
                ) : isToday ? (
                  /* Today has not been missed yet — an X here would report a
                     break that has not happened. */
                  <Flame size={16} weight="duotone" />
                ) : (
                  <X size={12} weight="bold" />
                )}
              </span>
              <span
                className={`text-[10px] font-bold ${
                  isToday ? "text-foreground" : "text-muted"
                }`}
              >
                {d.label.charAt(0)}
              </span>
            </div>
          );
        })}
      </div>
      <div className="border-t border-border/60 px-4 py-2">
        <Row
          label="Longest streak"
          value={`${longest.toLocaleString()} ${longest === 1 ? "day" : "days"}`}
        />
        <Row
          label="Streak freezes"
          value={
            <span className="inline-flex items-center gap-1">
              <Snowflake size={12} weight="fill" className="text-sky-400" />
              {freezes} held
            </span>
          }
        />
      </div>
      <Note>
        A freeze is spent automatically on a missed day, so the run survives one
        gap without you doing anything.
      </Note>
    </>
  );
}
