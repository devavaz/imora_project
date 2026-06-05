"use client";

import { useState, useEffect, useMemo, useRef } from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { useAuth } from "@/context/AuthContext";
import {
  ArrowRight,
  CaretDown,
  Check,
  Funnel,
  MagnifyingGlass,
  Shuffle,
  Sparkle,
  Eye,
  ListChecks,
  Target,
  Flame,
  Trophy,
  TrendUp,
} from "@phosphor-icons/react";
import { db } from "@/lib/firebase/client";
import { doc, getDoc } from "firebase/firestore";
import { type Topic } from "./data";
import type { PracticeLibraryPayload } from "@/app/api/profile/practice-library/route";

/* ─── Types ─────────────────────────────────────────────────────────────── */

interface PracticeStats {
  totalCount: number;
  byTopic: Record<string, number>;
  bySubTopic: Record<string, number>;
  passageCount: number;
  updatedAt: number;
}

type SectionKey = "english" | "math";

interface SubItem {
  name: string;
  topic: Topic;
}
interface SubTopicGroup {
  heading: string;
  items: SubItem[];
}

/* ─── Taxonomy ──────────────────────────────────────────────────────────── */

interface SectionDef {
  key: SectionKey;
  label: string;
  shortLabel: string;
  // Subtle, monochrome glyph behind the section title. Hover-cue letterforms.
  glyph: string;
  topics: Topic[];
  accent: string;        // Tailwind class for accent text
  accentDot: string;     // Tailwind class for accent dot/bg
  accentGradient: string;// Soft tint across the header band
  groups: SubTopicGroup[];
}

const SECTIONS: SectionDef[] = [
  {
    key: "english",
    label: "Reading & Writing",
    shortLabel: "Verbal",
    glyph: "¶",
    topics: ["English Reading", "Writing"],
    accent: "text-violet-600",
    accentDot: "bg-violet-500",
    accentGradient: "from-violet-50 via-white to-white",
    groups: [
      {
        heading: "Craft & Structure",
        items: [
          { name: "Cross-Text Connections", topic: "English Reading" },
          { name: "Text Structure and Purpose", topic: "English Reading" },
          { name: "Words in Context", topic: "English Reading" },
          { name: "Craft and Structure", topic: "English Reading" },
        ],
      },
      {
        heading: "Information & Ideas",
        items: [
          { name: "Central Ideas and Details", topic: "English Reading" },
          { name: "Command of Evidence", topic: "English Reading" },
          { name: "Inferences", topic: "English Reading" },
        ],
      },
      {
        heading: "Expression of Ideas",
        items: [
          { name: "Rhetorical Synthesis", topic: "Writing" },
          { name: "Transitions", topic: "Writing" },
          { name: "Expression of Ideas", topic: "Writing" },
          { name: "Sentence Combining", topic: "Writing" },
          { name: "Concision", topic: "Writing" },
          { name: "Pronoun Clarity", topic: "Writing" },
        ],
      },
      {
        heading: "Standard English Conventions",
        items: [
          { name: "Boundaries", topic: "Writing" },
          { name: "Form, Structure, and Sense", topic: "Writing" },
          { name: "Subject-Verb Agreement", topic: "Writing" },
        ],
      },
    ],
  },
  {
    key: "math",
    label: "Math",
    shortLabel: "Math",
    glyph: "∫",
    topics: ["Math"],
    accent: "text-sky-600",
    accentDot: "bg-sky-500",
    accentGradient: "from-sky-50 via-white to-white",
    groups: [
      {
        heading: "Algebra",
        items: [
          { name: "Linear equations in one variable", topic: "Math" },
          { name: "Linear functions", topic: "Math" },
          { name: "Linear equations in two variables", topic: "Math" },
          { name: "Systems of two linear equations in two variables", topic: "Math" },
          { name: "Linear inequalities in one or two variables", topic: "Math" },
          { name: "Systems of two linear equations", topic: "Math" },
        ],
      },
      {
        heading: "Advanced Math",
        items: [
          { name: "Equivalent expressions", topic: "Math" },
          { name: "Nonlinear equations in one variable and systems of equations in two variables", topic: "Math" },
          { name: "Nonlinear functions", topic: "Math" },
        ],
      },
      {
        heading: "Problem-Solving & Data",
        items: [
          { name: "Ratios, rates, proportional relationships, and units", topic: "Math" },
          { name: "Percentages", topic: "Math" },
          { name: "One-variable data: Distributions and measures of center and spread", topic: "Math" },
          { name: "Two-variable data: Models and scatterplots", topic: "Math" },
        ],
      },
      {
        heading: "Geometry & Trigonometry",
        items: [
          { name: "Area and volume", topic: "Math" },
          { name: "Lines, angles, and triangles", topic: "Math" },
          { name: "Right triangles and trigonometry", topic: "Math" },
          { name: "Circles", topic: "Math" },
        ],
      },
    ],
  },
];

/* ─── Filter state ──────────────────────────────────────────────────────── */

const DIFFICULTIES = ["Easy", "Medium", "Hard"] as const;
const ANSWER_STATUS = ["Correct", "Incorrect", "Skipped"] as const;

type Difficulty = (typeof DIFFICULTIES)[number];

interface FiltersState {
  difficulties: Set<Difficulty>;
  answerStatus: Set<string>;
  onlySaved: boolean;
  onlyCompleted: boolean;
}

const EMPTY_FILTERS: FiltersState = {
  difficulties: new Set(),
  answerStatus: new Set(),
  onlySaved: false,
  onlyCompleted: false,
};

/* ─── Helpers ───────────────────────────────────────────────────────────── */

function buildPracticeHref({
  topics,
  sub,
  difficulties,
  randomize,
  showPrevious,
  onlySaved,
  onlyCompleted,
  answerStatus,
}: {
  topics: Topic[];
  sub?: string;
  difficulties: Set<Difficulty>;
  randomize: boolean;
  showPrevious: boolean;
  onlySaved?: boolean;
  onlyCompleted?: boolean;
  answerStatus?: Set<string>;
}) {
  const params = new URLSearchParams();
  if (topics.length > 0) params.set("topic", topics.join(","));
  if (sub) params.set("sub", sub);
  if (difficulties.size > 0) {
    params.set("difficulty", Array.from(difficulties).join(","));
  }
  if (randomize) params.set("order", "random");
  if (showPrevious) params.set("history", "1");
  if (onlySaved) params.set("saved", "1");
  if (onlyCompleted) params.set("completed", "1");
  if (answerStatus && answerStatus.size > 0) {
    params.set(
      "status",
      Array.from(answerStatus).map((s) => s.toLowerCase()).join(","),
    );
  }
  const qs = params.toString();
  return `/practice/questions/practice${qs ? `?${qs}` : ""}`;
}

/* ─── Compact chip dropdown ─────────────────────────────────────────────── */

interface ChipDropdownProps<T extends string> {
  label: string;
  options: readonly T[];
  selected: Set<T>;
  onChange: (next: Set<T>) => void;
  multi?: boolean;
}

function ChipDropdown<T extends string>({
  label,
  options,
  selected,
  onChange,
  multi = true,
}: ChipDropdownProps<T>) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDoc = (e: MouseEvent) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onDoc);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDoc);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const count = selected.size;
  const summary = count === 0 ? label : count === 1 ? Array.from(selected)[0] : `${label} · ${count}`;

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className={`flex h-8 shrink-0 items-center gap-1.5 rounded-lg border px-2.5 text-[12px] font-bold transition-all ${
          count > 0
            ? "border-primary/40 bg-primary/8 text-primary"
            : "border-border bg-white text-foreground/80 hover:border-foreground/20 hover:text-foreground"
        }`}
      >
        {count > 0 && <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-primary" />}
        <span className="whitespace-nowrap">{summary}</span>
        <CaretDown
          size={10}
          weight="bold"
          className={`text-muted transition-transform ${open ? "rotate-180" : ""}`}
        />
      </button>

      {open && (
        <div className="absolute left-0 top-[calc(100%+4px)] z-30 min-w-[180px] overflow-hidden rounded-xl border border-border bg-white shadow-[0_16px_44px_rgba(0,0,0,0.10)]">
          <div className="flex flex-col py-1">
            {options.map((opt) => {
              const checked = selected.has(opt);
              return (
                <button
                  key={opt}
                  type="button"
                  onClick={() => {
                    const next = new Set(selected);
                    if (multi) {
                      if (checked) next.delete(opt);
                      else next.add(opt);
                    } else {
                      next.clear();
                      if (!checked) next.add(opt);
                    }
                    onChange(next);
                    if (!multi) setOpen(false);
                  }}
                  className={`flex items-center gap-2.5 px-3 py-2 text-left text-[12.5px] font-medium transition-colors ${
                    checked
                      ? "bg-primary/8 text-primary"
                      : "text-foreground/85 hover:bg-surface"
                  }`}
                >
                  <span
                    className={`flex h-4 w-4 shrink-0 items-center justify-center rounded-[5px] border ${
                      checked
                        ? "border-primary bg-primary text-white"
                        : "border-border bg-white"
                    }`}
                  >
                    {checked && <Check size={10} weight="bold" />}
                  </span>
                  {opt}
                </button>
              );
            })}
            {count > 0 && (
              <button
                type="button"
                onClick={() => {
                  onChange(new Set());
                  setOpen(false);
                }}
                className="mx-2 mt-1 mb-1 rounded-lg px-2 py-1.5 text-left text-[11px] font-bold text-muted transition-colors hover:bg-surface hover:text-foreground"
              >
                Clear
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

/* ─── Pill toggle ──────────────────────────────────────────────────────── */

function PillToggle({
  label,
  active,
  onChange,
  icon,
}: {
  label: string;
  active: boolean;
  onChange: (next: boolean) => void;
  icon?: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={() => onChange(!active)}
      aria-pressed={active}
      className={`flex h-8 shrink-0 items-center gap-1.5 rounded-lg border px-2.5 text-[12px] font-bold transition-all ${
        active
          ? "border-primary/40 bg-primary/8 text-primary"
          : "border-border bg-white text-foreground/80 hover:border-foreground/20 hover:text-foreground"
      }`}
    >
      {active && <span className="h-1.5 w-1.5 rounded-full bg-primary" />}
      {!active && icon}
      <span className="whitespace-nowrap">{label}</span>
    </button>
  );
}

/* ─── Subject panel ─────────────────────────────────────────────────────── */

function SubjectPanel({
  section,
  bankBySubTopic,
  bankByTopic,
  userBySubTopic,
  selected,
  setSelected,
  multiTopic,
  randomize,
  showPrevious,
  difficulties,
  onlySaved,
  onlyCompleted,
  answerStatus,
  search,
}: {
  section: SectionDef;
  bankBySubTopic: Record<string, number>;
  bankByTopic: Record<string, number>;
  userBySubTopic: Record<string, { total: number; correct: number; lastAt: string | null }>;
  selected: boolean;
  setSelected: (next: boolean) => void;
  multiTopic: boolean;
  randomize: boolean;
  showPrevious: boolean;
  difficulties: Set<Difficulty>;
  onlySaved: boolean;
  onlyCompleted: boolean;
  answerStatus: Set<string>;
  search: string;
}) {
  const total = section.topics.reduce((acc, t) => acc + (bankByTopic[t] ?? 0), 0);

  // Section-level stats
  const sectionStats = useMemo(() => {
    const subs = new Set<string>();
    section.groups.forEach((g) => g.items.forEach((i) => subs.add(i.name)));
    let attempted = 0;
    let correct = 0;
    Object.entries(userBySubTopic).forEach(([sub, stat]) => {
      if (subs.has(sub)) {
        attempted += stat.total;
        correct += stat.correct;
      }
    });
    const accuracy = attempted > 0 ? Math.round((correct / attempted) * 100) : null;
    return { attempted, correct, accuracy };
  }, [section, userBySubTopic]);

  const reviewHref = buildPracticeHref({
    topics: section.topics,
    difficulties,
    randomize,
    showPrevious,
    onlySaved,
    onlyCompleted,
    answerStatus,
  });

  const needle = search.trim().toLowerCase();
  const filteredGroups = useMemo(() => {
    if (!needle) return section.groups;
    return section.groups
      .map((g) => ({
        ...g,
        items: g.items.filter(
          (i) =>
            i.name.toLowerCase().includes(needle) ||
            g.heading.toLowerCase().includes(needle),
        ),
      }))
      .filter((g) => g.items.length > 0);
  }, [section.groups, needle]);

  if (needle && filteredGroups.length === 0) return null;

  return (
    <article
      className={`group/panel relative flex flex-col overflow-hidden rounded-2xl border bg-white transition-all ${
        selected
          ? "border-primary/40 shadow-[0_12px_36px_rgba(46,204,113,0.12)] ring-1 ring-primary/20"
          : "border-border/70 shadow-[0_1px_3px_rgba(0,0,0,0.02),0_8px_24px_rgba(0,0,0,0.03)] hover:border-border"
      }`}
    >
      {/* ── Header band ── */}
      <header className={`relative isolate overflow-hidden border-b border-border/60 bg-gradient-to-b ${section.accentGradient} px-6 pt-5 pb-5 max-md:px-5 max-md:pt-4 max-md:pb-4`}>
        {/* Subtle decorative glyph */}
        <span
          aria-hidden
          className="pointer-events-none absolute -right-4 -top-8 select-none font-serif text-[160px] leading-none italic text-foreground/[0.035] max-md:text-[120px] max-md:-right-2 max-md:-top-6"
        >
          {section.glyph}
        </span>

        {/* Eyebrow */}
        <div className="relative flex items-center gap-2">
          <span className={`inline-flex h-1.5 w-1.5 rounded-full ${section.accentDot}`} />
          <span className="text-[10px] font-black uppercase tracking-[0.18em] text-muted">
            {section.key === "english" ? "Section I" : "Section II"}
          </span>
        </div>

        {/* Title + total */}
        <div className="relative mt-2 flex items-baseline justify-between gap-4">
          <h2 className="text-[22px] font-black tracking-tight text-foreground max-md:text-[19px]">
            {section.label}
          </h2>
          <div className="flex items-baseline gap-1.5">
            <span className="text-[20px] font-black tabular-nums text-foreground max-md:text-[18px]">
              {total.toLocaleString()}
            </span>
            <span className="text-[10px] font-bold uppercase tracking-wider text-muted">
              questions
            </span>
          </div>
        </div>

        {/* Stat strip */}
        <div className="relative mt-4 flex items-center gap-3 max-md:mt-3">
          <div className="flex flex-1 items-center gap-3 rounded-xl border border-border/60 bg-white/70 px-3 py-2 backdrop-blur-sm max-md:gap-2 max-md:px-2.5">
            <StatCell label="Attempted" value={sectionStats.attempted.toLocaleString()} />
            <span className="h-6 w-px bg-border/70" />
            <StatCell
              label="Accuracy"
              value={sectionStats.accuracy !== null ? `${sectionStats.accuracy}%` : "—"}
              tone={
                sectionStats.accuracy === null
                  ? "text-muted"
                  : sectionStats.accuracy >= 85
                    ? "text-primary"
                    : sectionStats.accuracy >= 60
                      ? "text-amber-600"
                      : "text-red-500"
              }
            />
          </div>

          <Link
            href={reviewHref}
            onClick={(e) => {
              if (multiTopic && !selected) {
                e.preventDefault();
                setSelected(true);
              }
            }}
            className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-xl bg-foreground px-3.5 text-[12px] font-bold text-white transition-all hover:bg-foreground/85 active:scale-[0.97] max-md:px-3"
          >
            <span>Start</span>
            <ArrowRight size={12} weight="bold" />
          </Link>
        </div>

        {/* Multi-topic select */}
        {multiTopic && (
          <button
            type="button"
            onClick={() => setSelected(!selected)}
            aria-pressed={selected}
            className={`relative mt-3 flex items-center gap-2 rounded-lg border px-2.5 py-1.5 text-[11px] font-bold transition-colors ${
              selected
                ? "border-primary/40 bg-primary/8 text-primary"
                : "border-border/70 bg-white/80 text-muted hover:text-foreground"
            }`}
          >
            <span
              className={`flex h-4 w-4 items-center justify-center rounded-[4px] border ${
                selected
                  ? "border-primary bg-primary text-white"
                  : "border-border bg-white"
              }`}
            >
              {selected && <Check size={9} weight="bold" />}
            </span>
            <span>Include in mixed session</span>
          </button>
        )}
      </header>

      {/* ── Skill groups ── */}
      <div className="flex flex-col">
        {filteredGroups.map((group, gi) => {
          const groupTotal = group.items.reduce(
            (acc, i) => acc + (bankBySubTopic[i.name] ?? 0),
            0,
          );

          return (
            <div
              key={group.heading}
              className="border-t border-border/40 px-6 py-4 max-md:px-5 max-md:py-3 first:border-t-0"
            >
              <div className="mb-2 flex items-baseline justify-between gap-3">
                <h3 className="flex items-baseline gap-2.5">
                  <span className="font-mono text-[10px] font-bold tabular-nums text-muted/60">
                    {String(gi + 1).padStart(2, "0")}
                  </span>
                  <span className="text-[12.5px] font-black uppercase tracking-wider text-foreground max-md:text-[11.5px]">
                    {group.heading}
                  </span>
                </h3>
                <span className="font-mono text-[10.5px] font-bold tabular-nums text-muted/70">
                  {groupTotal}
                </span>
              </div>

              <ul className="-mx-1 flex flex-col gap-0.5">
                {group.items.map((item) => (
                  <li key={item.name}>
                    <SkillRow
                      name={item.name}
                      topic={item.topic}
                      bankCount={bankBySubTopic[item.name] ?? 0}
                      userStat={userBySubTopic[item.name]}
                      difficulties={difficulties}
                      randomize={randomize}
                      showPrevious={showPrevious}
                      onlySaved={onlySaved}
                      onlyCompleted={onlyCompleted}
                      answerStatus={answerStatus}
                    />
                  </li>
                ))}
              </ul>
            </div>
          );
        })}
      </div>
    </article>
  );
}

function StatCell({
  label,
  value,
  tone,
}: {
  label: string;
  value: string;
  tone?: string;
}) {
  return (
    <div className="flex flex-col leading-none">
      <span className={`text-[15px] font-black tabular-nums ${tone ?? "text-foreground"}`}>
        {value}
      </span>
      <span className="mt-1 text-[9.5px] font-bold uppercase tracking-wider text-muted">
        {label}
      </span>
    </div>
  );
}

/* ─── Skill row ─────────────────────────────────────────────────────────── */

function SkillRow({
  name,
  topic,
  bankCount,
  userStat,
  difficulties,
  randomize,
  showPrevious,
  onlySaved,
  onlyCompleted,
  answerStatus,
}: {
  name: string;
  topic: Topic;
  bankCount: number;
  userStat: { total: number; correct: number; lastAt: string | null } | undefined;
  difficulties: Set<Difficulty>;
  randomize: boolean;
  showPrevious: boolean;
  onlySaved: boolean;
  onlyCompleted: boolean;
  answerStatus: Set<string>;
}) {
  const isEmpty = bankCount === 0;
  const attempts = userStat?.total ?? 0;
  const accuracy =
    attempts > 0 ? Math.round(((userStat?.correct ?? 0) / attempts) * 100) : null;

  const href = buildPracticeHref({
    topics: [topic],
    sub: name,
    difficulties,
    randomize,
    showPrevious,
    onlySaved,
    onlyCompleted,
    answerStatus,
  });

  return (
    <Link
      href={href}
      className={`group relative flex items-center gap-3 rounded-lg px-2.5 py-2 transition-all hover:bg-surface/80 max-md:px-2 max-md:py-1.5 ${
        isEmpty ? "opacity-50 pointer-events-none" : ""
      }`}
    >
      {/* Hover accent */}
      <span
        className="pointer-events-none absolute left-0 top-1/2 h-[55%] w-[2px] -translate-y-1/2 rounded-full bg-primary opacity-0 transition-opacity duration-200 group-hover:opacity-100"
        aria-hidden
      />

      <span className="flex-1 truncate text-[13px] text-foreground/85 group-hover:text-foreground max-md:text-[12.5px]">
        {name}
      </span>

      {accuracy !== null && (
        <span
          className={`hidden sm:inline-flex h-5 shrink-0 items-center rounded-md px-1.5 font-mono text-[10.5px] font-bold tabular-nums ${
            accuracy < 60
              ? "bg-red-50 text-red-500"
              : accuracy >= 85
                ? "bg-primary/10 text-primary"
                : "bg-amber-50 text-amber-600"
          }`}
          title={`${attempts} attempted · ${accuracy}% correct`}
        >
          {accuracy}%
        </span>
      )}

      <span className="shrink-0 font-mono text-[10.5px] font-bold tabular-nums text-muted/70 group-hover:text-foreground/70 max-md:text-[10px]">
        {bankCount}
      </span>
      <ArrowRight
        size={11}
        weight="bold"
        className="shrink-0 text-muted/0 transition-all duration-200 group-hover:text-primary group-hover:translate-x-0.5"
      />
    </Link>
  );
}

/* ─── Overview hero stats ───────────────────────────────────────────────── */

function OverviewHero({
  totalQuestions,
  attempted,
  correct,
  weakSpots,
  streak,
}: {
  totalQuestions: number;
  attempted: number;
  correct: number;
  weakSpots: { name: string; accuracy: number }[];
  streak: number;
}) {
  const accuracy = attempted > 0 ? Math.round((correct / attempted) * 100) : null;
  const remaining = Math.max(0, totalQuestions - attempted);
  const progressPct = totalQuestions > 0 ? Math.round((attempted / totalQuestions) * 100) : 0;

  return (
    <section className="mb-6 overflow-hidden rounded-2xl border border-border/70 bg-white shadow-[0_1px_3px_rgba(0,0,0,0.02),0_8px_24px_rgba(0,0,0,0.03)] max-md:rounded-xl max-md:mb-4">
      <div className="grid grid-cols-[1.5fr_1fr] gap-0 max-lg:grid-cols-1">
        {/* Left — title + progress */}
        <div className="border-r border-border/50 px-7 py-6 max-lg:border-r-0 max-lg:border-b max-md:px-5 max-md:py-4">
          <div className="flex items-center gap-2">
            <ListChecks size={14} weight="duotone" className="text-primary" />
            <span className="text-[10px] font-black uppercase tracking-[0.18em] text-muted">
              Question Bank
            </span>
          </div>

          <h1 className="mt-2 text-[28px] font-black leading-[1.1] tracking-tight text-foreground max-md:text-[22px]">
            Pick a topic. <span className="text-muted">Practice with intent.</span>
          </h1>

          {/* Progress bar */}
          <div className="mt-5 max-md:mt-4">
            <div className="mb-1.5 flex items-baseline justify-between">
              <span className="text-[11px] font-bold text-muted">
                {attempted.toLocaleString()} of {totalQuestions.toLocaleString()} attempted
              </span>
              <span className="font-mono text-[11px] font-black tabular-nums text-foreground">
                {progressPct}%
              </span>
            </div>
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-surface">
              <div
                className="h-full rounded-full bg-gradient-to-r from-primary to-emerald-400 transition-all duration-700"
                style={{ width: `${progressPct}%` }}
              />
            </div>
            <p className="mt-2 text-[11.5px] text-muted">
              {remaining.toLocaleString()} fresh questions remaining
            </p>
          </div>
        </div>

        {/* Right — KPI cluster */}
        <div className="grid grid-cols-3 divide-x divide-border/50 max-md:grid-cols-3">
          <Kpi
            label="Accuracy"
            value={accuracy !== null ? `${accuracy}%` : "—"}
            icon={<Target size={13} weight="duotone" className="text-primary" />}
            tone={
              accuracy === null
                ? "text-foreground"
                : accuracy >= 85
                  ? "text-primary"
                  : accuracy >= 60
                    ? "text-amber-600"
                    : "text-red-500"
            }
          />
          <Kpi
            label="Streak"
            value={`${streak}d`}
            icon={<Flame size={13} weight="duotone" className="text-coral" />}
          />
          <Kpi
            label="Mastered"
            value={correct.toLocaleString()}
            icon={<Trophy size={13} weight="duotone" className="text-amber-500" />}
          />
        </div>
      </div>

      {/* Weak spots strip */}
      {weakSpots.length > 0 && (
        <div className="flex items-center gap-3 border-t border-border/50 bg-surface/40 px-7 py-3 max-md:flex-wrap max-md:px-5 max-md:py-2.5">
          <div className="flex shrink-0 items-center gap-1.5">
            <TrendUp size={12} weight="duotone" className="text-amber-600" />
            <span className="text-[10px] font-black uppercase tracking-wider text-muted">
              Focus on
            </span>
          </div>
          <div className="flex flex-1 flex-wrap gap-1.5">
            {weakSpots.slice(0, 3).map((s) => (
              <Link
                key={s.name}
                href={buildPracticeHref({
                  topics: ["English Reading", "Writing", "Math"],
                  sub: s.name,
                  difficulties: new Set(),
                  randomize: false,
                  showPrevious: false,
                })}
                className="group flex items-center gap-1.5 rounded-md border border-border bg-white px-2 py-0.5 transition-colors hover:border-primary/30 hover:bg-primary/[0.04]"
              >
                <span className="text-[11px] font-semibold text-foreground/85 group-hover:text-foreground">
                  {s.name}
                </span>
                <span className="font-mono text-[10px] font-bold tabular-nums text-red-500">
                  {s.accuracy}%
                </span>
              </Link>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}

function Kpi({
  label,
  value,
  icon,
  tone,
}: {
  label: string;
  value: string;
  icon: React.ReactNode;
  tone?: string;
}) {
  return (
    <div className="flex flex-col justify-center px-5 py-5 max-md:px-3 max-md:py-3.5">
      <div className="mb-1 flex items-center gap-1.5">
        {icon}
        <span className="text-[10px] font-black uppercase tracking-wider text-muted">
          {label}
        </span>
      </div>
      <span className={`text-[22px] font-black tabular-nums leading-none ${tone ?? "text-foreground"} max-md:text-[18px]`}>
        {value}
      </span>
    </div>
  );
}

/* ─── Page ──────────────────────────────────────────────────────────────── */

export default function QuestionBank() {
  const { user, sessionSyncing } = useAuth();
  const [bank, setBank] = useState<PracticeStats | null>(null);
  const [bankLoading, setBankLoading] = useState(true);
  const [search, setSearch] = useState("");

  // Toolbar state
  const [filters, setFilters] = useState<FiltersState>(EMPTY_FILTERS);
  const [multiTopic, setMultiTopic] = useState(false);
  const [randomize, setRandomize] = useState(false);
  const [showPrevious, setShowPrevious] = useState(false);
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [selectedSections, setSelectedSections] = useState<Record<SectionKey, boolean>>({
    english: false,
    math: false,
  });

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const snap = await getDoc(doc(db, "practice_stats", "global"));
        if (cancelled) return;
        if (snap.exists()) {
          setBank(snap.data() as PracticeStats);
        } else {
          setBank({
            totalCount: 0,
            byTopic: {},
            bySubTopic: {},
            passageCount: 0,
            updatedAt: 0,
          });
        }
      } catch (err) {
        console.error("Error loading practice stats:", err);
      } finally {
        if (!cancelled) setBankLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const { data: library } = useQuery({
    queryKey: ["practice-library", user?.uid ?? null],
    queryFn: async () => {
      const res = await fetch("/api/profile/practice-library");
      if (!res.ok) return null;
      return (await res.json()) as PracticeLibraryPayload;
    },
    enabled: !sessionSyncing,
    staleTime: 60 * 1000,
    refetchOnWindowFocus: false,
  });

  const bankBySubTopic = bank?.bySubTopic ?? {};
  const bankByTopic = bank?.byTopic ?? {};
  const userBySubTopic = library?.bySubTopic ?? {};
  const totalInBank = bank?.totalCount ?? 0;

  // Roll-up across all sub-topics
  const userAttempted = useMemo(
    () => Object.values(userBySubTopic).reduce((acc, s) => acc + s.total, 0),
    [userBySubTopic],
  );
  const userCorrect = useMemo(
    () => Object.values(userBySubTopic).reduce((acc, s) => acc + s.correct, 0),
    [userBySubTopic],
  );

  // Weak spots — lowest accuracy with enough attempts to be meaningful
  const weakSpots = useMemo(() => {
    return Object.entries(userBySubTopic)
      .filter(([, s]) => s.total >= 3)
      .map(([name, s]) => ({
        name,
        accuracy: Math.round((s.correct / s.total) * 100),
      }))
      .filter((s) => s.accuracy < 75)
      .sort((a, b) => a.accuracy - b.accuracy)
      .slice(0, 3);
  }, [userBySubTopic]);

  // Active-filter count
  const activeCount =
    filters.difficulties.size +
    filters.answerStatus.size +
    (filters.onlySaved ? 1 : 0) +
    (filters.onlyCompleted ? 1 : 0);

  const resetFilters = () => setFilters(EMPTY_FILTERS);

  // Mixed session
  const selectedTopicList: Topic[] = useMemo(() => {
    if (!multiTopic) return [];
    return SECTIONS.filter((s) => selectedSections[s.key]).flatMap((s) => s.topics);
  }, [multiTopic, selectedSections]);

  const mixedHref = buildPracticeHref({
    topics: selectedTopicList,
    difficulties: filters.difficulties,
    randomize,
    showPrevious,
    onlySaved: filters.onlySaved,
    onlyCompleted: filters.onlyCompleted,
    answerStatus: filters.answerStatus,
  });

  return (
    <>
      {/* ── Overview hero ── */}
      <OverviewHero
        totalQuestions={totalInBank}
        attempted={userAttempted}
        correct={userCorrect}
        weakSpots={weakSpots}
        streak={0}
      />

      {/* ── Compact toolbar ── */}
      <div className="mb-5 rounded-2xl border border-border/70 bg-white shadow-[0_1px_3px_rgba(0,0,0,0.02)] max-md:mb-4 max-md:rounded-xl">
        {/* Row 1 — search + primary filters */}
        <div className="flex flex-wrap items-center gap-2 border-b border-border/40 px-3 py-2.5 max-md:gap-1.5 max-md:px-2.5 max-md:py-2">
          {/* Search */}
          <div className="relative flex-1 min-w-[180px]">
            <MagnifyingGlass
              size={13}
              weight="bold"
              className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-muted"
            />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search a skill…"
              className="h-8 w-full rounded-lg border border-border bg-white pl-7 pr-3 text-[12.5px] font-medium text-foreground placeholder:text-muted/60 transition-colors focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/15"
              aria-label="Search skills"
            />
          </div>

          <span className="h-6 w-px bg-border/70 max-md:hidden" />

          <ChipDropdown
            label="Difficulty"
            options={DIFFICULTIES}
            selected={filters.difficulties}
            onChange={(next) => setFilters((f) => ({ ...f, difficulties: next as Set<Difficulty> }))}
          />
          <ChipDropdown
            label="Status"
            options={ANSWER_STATUS}
            selected={filters.answerStatus}
            onChange={(next) => setFilters((f) => ({ ...f, answerStatus: next as Set<string> }))}
          />

          <PillToggle
            label="Saved"
            active={filters.onlySaved}
            onChange={(v) => setFilters((f) => ({ ...f, onlySaved: v }))}
          />

          <button
            type="button"
            onClick={() => setShowAdvanced((v) => !v)}
            className={`flex h-8 shrink-0 items-center gap-1.5 rounded-lg border px-2.5 text-[12px] font-bold transition-all ${
              showAdvanced
                ? "border-foreground/30 bg-surface text-foreground"
                : "border-border bg-white text-muted hover:text-foreground"
            }`}
            aria-pressed={showAdvanced}
          >
            <Funnel size={12} weight={showAdvanced ? "fill" : "regular"} />
            <span>Options</span>
            <CaretDown
              size={9}
              weight="bold"
              className={`transition-transform ${showAdvanced ? "rotate-180" : ""}`}
            />
          </button>

          {(activeCount > 0 || multiTopic || randomize || showPrevious) && (
            <button
              type="button"
              onClick={() => {
                resetFilters();
                setMultiTopic(false);
                setRandomize(false);
                setShowPrevious(false);
                setSelectedSections({ english: false, math: false });
              }}
              className="flex h-8 shrink-0 items-center gap-1 rounded-lg px-2 text-[11px] font-bold text-muted transition-colors hover:bg-surface hover:text-foreground"
            >
              Reset
            </button>
          )}
        </div>

        {/* Row 2 — advanced toggles */}
        {showAdvanced && (
          <div className="flex flex-wrap items-center gap-2 px-3 py-2.5 max-md:gap-1.5 max-md:px-2.5 max-md:py-2 animate-[slideUp_0.18s_ease-out]">
            <PillToggle
              label="Mix subjects"
              active={multiTopic}
              onChange={(v) => {
                setMultiTopic(v);
                if (!v) setSelectedSections({ english: false, math: false });
              }}
              icon={<Shuffle size={11} weight="bold" className="text-muted" />}
            />
            <PillToggle
              label="Randomize"
              active={randomize}
              onChange={setRandomize}
              icon={<Shuffle size={11} weight="bold" className="text-muted" />}
            />
            <PillToggle
              label="Include attempted"
              active={showPrevious}
              onChange={setShowPrevious}
              icon={<Eye size={11} weight="bold" className="text-muted" />}
            />
            <PillToggle
              label="Completed only"
              active={filters.onlyCompleted}
              onChange={(v) => setFilters((f) => ({ ...f, onlyCompleted: v }))}
              icon={<Check size={11} weight="bold" className="text-muted" />}
            />
          </div>
        )}
      </div>

      {/* ── Mixed session prompt ── */}
      {multiTopic && selectedTopicList.length >= 2 && (
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-primary/30 bg-primary/[0.04] px-5 py-3 max-md:mb-4 max-md:flex-col max-md:items-stretch max-md:px-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-primary/15">
              <Shuffle size={13} weight="fill" className="text-primary" />
            </div>
            <p className="text-[13px] font-bold text-foreground">
              Mixed session ready —{" "}
              <span className="text-primary">
                {SECTIONS.filter((s) => selectedSections[s.key])
                  .map((s) => s.shortLabel)
                  .join(" + ")}
              </span>
            </p>
          </div>
          <Link
            href={mixedHref}
            className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-primary px-4 py-2 text-[12px] font-bold text-white shadow-sm transition-all hover:bg-primary-hover active:scale-[0.97]"
          >
            Begin mixed
            <ArrowRight size={12} weight="bold" />
          </Link>
        </div>
      )}

      {/* ── Subject panels ── */}
      {bankLoading ? (
        <div className="grid grid-cols-2 gap-5 max-lg:grid-cols-1 max-md:gap-4">
          {[1, 2].map((i) => (
            <div key={i} className="h-[560px] animate-pulse rounded-2xl bg-surface" />
          ))}
        </div>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-5 max-lg:grid-cols-1 max-md:gap-4">
            {SECTIONS.map((section) => (
              <SubjectPanel
                key={section.key}
                section={section}
                bankBySubTopic={bankBySubTopic}
                bankByTopic={bankByTopic}
                userBySubTopic={userBySubTopic}
                selected={selectedSections[section.key]}
                setSelected={(next) =>
                  setSelectedSections((s) => ({ ...s, [section.key]: next }))
                }
                multiTopic={multiTopic}
                randomize={randomize}
                showPrevious={showPrevious}
                difficulties={filters.difficulties}
                onlySaved={filters.onlySaved}
                onlyCompleted={filters.onlyCompleted}
                answerStatus={filters.answerStatus}
                search={search}
              />
            ))}
          </div>

          {search.trim() &&
            !SECTIONS.some((s) =>
              s.groups.some((g) =>
                g.items.some(
                  (i) =>
                    i.name.toLowerCase().includes(search.trim().toLowerCase()) ||
                    g.heading.toLowerCase().includes(search.trim().toLowerCase()),
                ),
              ),
            ) && (
              <div className="mt-6 rounded-2xl border border-dashed border-border/60 bg-surface/40 px-5 py-8 text-center">
                <Eye size={18} weight="duotone" className="mx-auto mb-2 text-muted/60" />
                <p className="text-[13px] font-bold text-foreground">
                  No skills match &ldquo;{search}&rdquo;
                </p>
                <button
                  type="button"
                  onClick={() => setSearch("")}
                  className="mt-2 text-[12px] font-bold text-primary hover:underline"
                >
                  Clear search
                </button>
              </div>
            )}
        </>
      )}

      {/* Keyboard / power-user hint */}
      {!bankLoading && totalInBank > 0 && (
        <p className="mt-6 flex items-center justify-center gap-1.5 text-center text-[11px] text-muted/70 max-md:mt-4">
          <Sparkle size={10} weight="fill" className="text-muted/50" />
          <span>Tap a skill to drill it · use Options to mix subjects or randomize</span>
        </p>
      )}
    </>
  );
}
