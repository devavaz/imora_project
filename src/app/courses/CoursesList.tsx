"use client";

import { createElement, useState, useMemo, useCallback } from "react";
import {
  CheckCircle,
  Clock,
  Lock,
  CaretRight,
  Star,
  Diamond,
  SealCheck,
  Trophy,
  Brain,
  GraduationCap,
  MathOperations,
  BookOpen,
  Pencil,
} from "@phosphor-icons/react";
import Link from "next/link";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { resolveIcon } from "@/lib/icons";
import type { Course } from "@/data/courses/types";
import { useAuth } from "@/context/AuthContext";
import { checkpointQuizzes } from "@/data/courses/checkpoints";
import CheckpointQuizModal from "./CheckpointQuizModal";

/* ─── Disciplines ──────────────────────────────────────────────────────── */
interface Discipline {
  id: string;
  label: string;
  short: string;
  icon: typeof GraduationCap;
  numeral: string;
}

const DISCIPLINES: Discipline[] = [
  { id: "mindset", label: "Mindset", short: "Mind", icon: Brain, numeral: "I" },
  { id: "sat", label: "IELTS Exam", short: "IELTS", icon: GraduationCap, numeral: "II" },
  { id: "math", label: "Listening", short: "Listen", icon: MathOperations, numeral: "III" },
  { id: "english", label: "Reading", short: "Read", icon: BookOpen, numeral: "IV" },
  { id: "writing", label: "Writing", short: "Writ", icon: Pencil, numeral: "V" },
];

const ROMAN = ["i", "ii", "iii", "iv", "v", "vi", "vii", "viii", "ix", "x", "xi", "xii"];

/* ─── Course metadata (XP + estimated duration) ───────────────────────── */
const courseMeta: Record<string, { xp: number; time: string }> = {
  "math-01-arithmetic": { xp: 120, time: "1.5h" },
  "math-02-algebra-1": { xp: 180, time: "2h" },
  "math-03-geometry": { xp: 200, time: "2h" },
  "math-04-algebra-2": { xp: 240, time: "2.5h" },
  "math-05-advanced-math": { xp: 300, time: "3h" },
  "math-06-sat-bridge": { xp: 250, time: "2h" },
  "eng-01-critical-reading": { xp: 150, time: "2h" },
  "eng-02-vocabulary": { xp: 160, time: "1.5h" },
  "eng-03-info-ideas": { xp: 200, time: "2h" },
  "eng-04-literary-analysis": { xp: 220, time: "2.5h" },
  "eng-05-rhetoric": { xp: 280, time: "2.5h" },
  "writ-01-sentence-structure": { xp: 130, time: "1.5h" },
  "writ-02-punctuation": { xp: 150, time: "1.5h" },
  "writ-03-verbs-agreement": { xp: 180, time: "2h" },
  "writ-04-pronouns-transitions": { xp: 200, time: "2h" },
  "writ-05-style-precision": { xp: 240, time: "2h" },
  "sat-english-writing": { xp: 350, time: "4h" },
  "sat-english-reading": { xp: 400, time: "5h" },
};

/* ─── Data fetching ────────────────────────────────────────────────────── */
interface CourseProgress {
  courseSlug: string;
  completedLessons: string[];
}

async function fetchCourseProgress(): Promise<CourseProgress[]> {
  const res = await fetch("/api/courses/progress/all");
  if (!res.ok) return [];
  const data = await res.json();
  return data.courses || [];
}

async function fetchCheckpointProgress(): Promise<string[]> {
  const res = await fetch("/api/courses/checkpoint");
  if (!res.ok) return [];
  const data = await res.json();
  return data.passed || [];
}

interface CoursesListProps {
  courses: Course[];
}

type EnrichedCourse = Course & {
  completedCount: number;
  totalLessons: number;
  pct: number;
  isCompleted: boolean;
};

/* ─── Main ─────────────────────────────────────────────────────────────── */
export function CoursesList({ courses }: CoursesListProps) {
  const { user, sessionSyncing } = useAuth();
  const queryClient = useQueryClient();
  const [activeDiscipline, setActiveDiscipline] = useState("sat");
  const [checkpointModal, setCheckpointModal] = useState<{
    courseSlug: string;
    courseTitle: string;
  } | null>(null);

  const { data: userProgress = [], isLoading } = useQuery({
    queryKey: ["courseProgress"],
    queryFn: fetchCourseProgress,
    enabled: !!user && !sessionSyncing,
  });

  const { data: passedCheckpoints = [] } = useQuery({
    queryKey: ["checkpointProgress"],
    queryFn: fetchCheckpointProgress,
    enabled: !!user && !sessionSyncing,
  });

  const handleCheckpointPass = useCallback(() => {
    queryClient.invalidateQueries({ queryKey: ["checkpointProgress"] });
    setCheckpointModal(null);
  }, [queryClient]);

  const enrichedCourses = useMemo<EnrichedCourse[]>(
    () =>
      courses.map((course) => {
        const progress = userProgress.find((p) => p.courseSlug === course.slug);
        const completedCount = progress?.completedLessons?.length || 0;
        const totalLessons = course.lessons.length;
        const pct = totalLessons > 0 ? Math.round((completedCount / totalLessons) * 100) : 0;
        const isCompleted = completedCount === totalLessons && totalLessons > 0;
        return { ...course, completedCount, totalLessons, pct, isCompleted };
      }),
    [courses, userProgress],
  );

  const filteredCourses = useMemo(
    () => enrichedCourses.filter((c) => c.category === activeDiscipline),
    [enrichedCourses, activeDiscipline],
  );

  const nextUpSlug = useMemo(
    () => filteredCourses.find((c) => !c.isCompleted)?.slug ?? null,
    [filteredCourses],
  );

  const stats = useMemo(() => {
    const totalCourses = filteredCourses.length;
    const completedCourses = filteredCourses.filter((c) => c.isCompleted).length;
    const totalXp = filteredCourses.reduce((s, c) => s + (courseMeta[c.slug]?.xp ?? 0), 0);
    const earnedXp = filteredCourses.reduce(
      (s, c) => s + Math.round(((courseMeta[c.slug]?.xp ?? 0) * c.pct) / 100),
      0,
    );
    const overallPct = totalCourses > 0 ? Math.round((completedCourses / totalCourses) * 100) : 0;
    return { totalCourses, completedCourses, totalXp, earnedXp, overallPct };
  }, [filteredCourses]);

  const discipline = DISCIPLINES.find((d) => d.id === activeDiscipline)!;
  const allComplete =
    !isLoading && filteredCourses.length > 0 && filteredCourses.every((c) => c.isCompleted);

  return (
    <>
      <DisciplineTabs active={activeDiscipline} onChange={setActiveDiscipline} />

      <CurriculumHeader discipline={discipline} stats={stats} loading={isLoading && !!user} />

      {isLoading ? (
        <CatalogueSkeleton />
      ) : filteredCourses.length === 0 ? (
        <EmptyState />
      ) : (
        <Catalogue
          courses={filteredCourses}
          nextUpSlug={nextUpSlug}
          passedCheckpoints={passedCheckpoints}
          onOpenCheckpoint={(courseSlug, courseTitle) => setCheckpointModal({ courseSlug, courseTitle })}
        />
      )}

      {allComplete && <CompletionSeal discipline={discipline} />}

      {checkpointModal && checkpointQuizzes[checkpointModal.courseSlug] && (
        <CheckpointQuizModal
          courseSlug={checkpointModal.courseSlug}
          courseTitle={checkpointModal.courseTitle}
          questions={checkpointQuizzes[checkpointModal.courseSlug]}
          accentColor="#2ecc71"
          onClose={() => setCheckpointModal(null)}
          onPass={handleCheckpointPass}
        />
      )}
    </>
  );
}

/* ─── Discipline tabs ──────────────────────────────────────────────────── */
function DisciplineTabs({ active, onChange }: { active: string; onChange: (id: string) => void }) {
  return (
    <div className="mb-8 flex flex-wrap items-center gap-1.5 border-b border-border/60 pb-4 max-md:mb-6">
      {DISCIPLINES.map((d) => {
        const isActive = d.id === active;
        return (
          <button
            key={d.id}
            onClick={() => onChange(d.id)}
            className={`group flex items-center gap-2 rounded-md px-3.5 py-2 transition-colors ${
              isActive ? "bg-primary text-white" : "text-foreground/70 hover:bg-surface hover:text-foreground"
            }`}
          >
            <span className={`font-display text-[12px] italic ${isActive ? "text-amber-500/90" : "text-muted"}`}>
              {d.numeral}.
            </span>
            {createElement(d.icon, { size: 15, weight: "duotone" })}
            <span className="font-display text-[14px] tracking-wide max-md:hidden">{d.label}</span>
            <span className="font-display text-[13px] tracking-wide md:hidden">{d.short}</span>
          </button>
        );
      })}
    </div>
  );
}

/* ─── Curriculum header ────────────────────────────────────────────────── */
function CurriculumHeader({
  discipline,
  stats,
  loading,
}: {
  discipline: Discipline;
  stats: { totalCourses: number; completedCourses: number; totalXp: number; earnedXp: number; overallPct: number };
  loading: boolean;
}) {
  return (
    <div className="mb-8 max-md:mb-6">
      <div className="flex items-end justify-between gap-4 max-md:flex-col max-md:items-start max-md:gap-3">
        <div>
          <p className="text-[10px] font-bold uppercase tracking-[0.28em] text-muted">
            Discipline {discipline.numeral} · Program of Study
          </p>
          <h2 className="mt-1.5 font-display text-[34px] font-light leading-none text-foreground max-md:text-[26px]">
            {discipline.label}
          </h2>
        </div>

        <div className="flex items-stretch gap-px overflow-hidden rounded-md border border-border bg-border">
          <Stat label="Courses" value={loading ? "—" : `${stats.completedCourses}/${stats.totalCourses}`} />
          <Stat label="XP earned" value={loading ? "—" : `${stats.earnedXp}`} sub={`/ ${stats.totalXp}`} icon={<Star size={12} weight="fill" className="text-amber-500" />} />
          <Stat label="Complete" value={loading ? "—" : `${stats.overallPct}%`} />
        </div>
      </div>

      {/* progress rule */}
      <div className="mt-4 h-[3px] w-full overflow-hidden rounded-full bg-border/60">
        <div
          className="h-full rounded-full bg-gradient-to-r from-primary to-emerald-400 transition-all duration-700"
          style={{ width: `${loading ? 0 : stats.overallPct}%` }}
        />
      </div>
    </div>
  );
}

function Stat({ label, value, sub, icon }: { label: string; value: string; sub?: string; icon?: React.ReactNode }) {
  return (
    <div className="bg-white px-4 py-2.5 text-center">
      <div className="flex items-center justify-center gap-1 text-[9px] font-bold uppercase tracking-[0.14em] text-muted">
        {icon}
        {label}
      </div>
      <p className="mt-0.5 font-display text-[18px] leading-none text-foreground tabular-nums">
        {value}
        {sub && <span className="text-[11px] text-muted">{sub}</span>}
      </p>
    </div>
  );
}

/* ─── Catalogue ────────────────────────────────────────────────────────── */
interface Row {
  kind: "course" | "gate";
  course: EnrichedCourse;
  index: number;
  gateReady?: boolean;
  gatePassed?: boolean;
}

function Catalogue({
  courses,
  nextUpSlug,
  passedCheckpoints,
  onOpenCheckpoint,
}: {
  courses: EnrichedCourse[];
  nextUpSlug: string | null;
  passedCheckpoints: string[];
  onOpenCheckpoint: (slug: string, title: string) => void;
}) {
  const rows: Row[] = useMemo(() => {
    const out: Row[] = [];
    courses.forEach((course, idx) => {
      out.push({ kind: "course", course, index: idx });
      const hasGate = idx < courses.length - 1 && !!checkpointQuizzes[course.slug];
      if (hasGate) {
        out.push({
          kind: "gate",
          course,
          index: idx,
          gateReady: course.isCompleted && !passedCheckpoints.includes(course.slug),
          gatePassed: passedCheckpoints.includes(course.slug),
        });
      }
    });
    return out;
  }, [courses, passedCheckpoints]);

  return (
    <ol className="flex flex-col gap-2.5">
      {rows.map((row) =>
        row.kind === "course" ? (
          <CourseEntry key={row.course.slug} course={row.course} index={row.index} isNextUp={row.course.slug === nextUpSlug} />
        ) : (
          <CheckpointGate
            key={`gate-${row.course.slug}`}
            ready={!!row.gateReady}
            passed={!!row.gatePassed}
            onClick={() => onOpenCheckpoint(row.course.slug, row.course.title)}
          />
        ),
      )}
    </ol>
  );
}

function CourseEntry({ course, index, isNextUp }: { course: EnrichedCourse; index: number; isNextUp: boolean }) {
  const Icon = resolveIcon(course.icon);
  const meta = courseMeta[course.slug];
  const started = course.pct > 0;

  const statusLabel = course.isCompleted ? "Complete" : started ? "Continue" : "Begin";
  const statusClass = course.isCompleted
    ? "text-emerald-600"
    : isNextUp || started
      ? "text-primary"
      : "text-foreground/70";

  return (
    <li>
      <Link
        href={`/courses/${course.slug}`}
        className={`group relative flex items-center gap-4 overflow-hidden rounded-lg border bg-white px-5 py-4 transition-all hover:-translate-y-px hover:shadow-[0_14px_36px_-22px_rgba(30,27,22,0.32)] max-md:gap-3 max-md:px-3.5 max-md:py-3 ${
          isNextUp ? "border-primary/40 ring-1 ring-primary/15" : "border-border"
        }`}
      >
        {/* numeral */}
        <span className="w-7 shrink-0 text-center font-display text-[18px] italic text-muted/40 group-hover:text-amber-500/70">
          {ROMAN[index] ?? index + 1}
        </span>

        {/* icon */}
        <div
          className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-border bg-surface/50 transition-transform group-hover:-rotate-6 max-md:h-9 max-md:w-9 ${
            course.isCompleted ? "text-emerald-600" : "text-primary"
          }`}
        >
          {course.isCompleted ? (
            <CheckCircle size={20} weight="fill" />
          ) : (
            createElement(Icon, { size: 20, weight: "duotone" })
          )}
        </div>

        {/* title + meta */}
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <h3 className="truncate font-display text-[18px] leading-tight text-foreground max-md:text-[16px]">{course.title}</h3>
            {isNextUp && !course.isCompleted && (
              <span className="shrink-0 rounded-full bg-amber-500/12 px-2 py-0.5 text-[8.5px] font-bold uppercase tracking-[0.14em] text-amber-500">
                Next up
              </span>
            )}
          </div>
          <p className="mt-0.5 line-clamp-1 font-reading text-[13px] italic text-foreground/70 max-md:text-[12px]">
            {course.subtitle}
          </p>
          <div className="mt-2 flex items-center gap-3 max-md:gap-2">
            {/* progress bar */}
            <div className="h-[3px] w-28 overflow-hidden rounded-full bg-border/60 max-md:w-20">
              <div
                className={`h-full rounded-full transition-all duration-500 ${course.isCompleted ? "bg-emerald-500" : "bg-primary"}`}
                style={{ width: `${course.pct}%` }}
              />
            </div>
            <span className="text-[10.5px] font-medium tabular-nums text-muted">{course.pct}%</span>
            <span className="text-muted/40 max-md:hidden">·</span>
            <span className="flex items-center gap-1 text-[10.5px] font-medium text-muted max-md:hidden">
              {course.totalLessons} lessons
            </span>
            {meta && (
              <>
                <span className="text-muted/40 max-md:hidden">·</span>
                <span className="flex items-center gap-1 text-[10.5px] font-medium text-muted max-md:hidden">
                  <Star size={10} weight="fill" className="text-amber-500/70" />
                  {meta.xp} XP
                </span>
                <span className="text-muted/40 max-md:hidden">·</span>
                <span className="flex items-center gap-1 text-[10.5px] font-medium text-muted max-md:hidden">
                  <Clock size={10} weight="duotone" />
                  {meta.time}
                </span>
              </>
            )}
          </div>
        </div>

        {/* status */}
        <div className="flex shrink-0 items-center gap-1.5">
          <span className={`font-display text-[13px] tracking-wide ${statusClass}`}>{statusLabel}</span>
          <CaretRight size={13} weight="bold" className="text-muted transition-transform group-hover:translate-x-0.5" />
        </div>
      </Link>
    </li>
  );
}

function CheckpointGate({ ready, passed, onClick }: { ready: boolean; passed: boolean; onClick: () => void }) {
  return (
    <li className="flex items-center gap-3 px-5 max-md:px-2">
      <span className="h-px flex-1 bg-border" />
      {passed ? (
        <span className="flex items-center gap-1.5 rounded-full border border-emerald-500/30 bg-emerald-500/[0.06] px-3 py-1 text-[11px] font-medium text-emerald-600">
          <SealCheck size={13} weight="fill" /> Checkpoint passed
        </span>
      ) : ready ? (
        <button
          onClick={onClick}
          className="group flex items-center gap-1.5 rounded-full border border-amber-400/40 bg-amber-500/10 px-3.5 py-1.5 text-[11.5px] font-medium tracking-wide text-amber-500 transition-colors hover:bg-amber-500/15"
        >
          <Diamond size={12} weight="fill" /> Sit the Checkpoint
          <CaretRight size={11} weight="bold" className="transition-transform group-hover:translate-x-0.5" />
        </button>
      ) : (
        <span className="flex items-center gap-1.5 rounded-full border border-border bg-surface/40 px-3 py-1 text-[11px] font-medium text-muted">
          <Lock size={11} weight="duotone" /> Checkpoint — finish the course
        </span>
      )}
      <span className="h-px flex-1 bg-border" />
    </li>
  );
}

/* ─── States ───────────────────────────────────────────────────────────── */
function EmptyState() {
  return (
    <div className="rounded-lg border border-dashed border-border bg-white/60 py-16 text-center">
      <BookOpen size={30} weight="duotone" className="mx-auto mb-3 text-muted" />
      <h3 className="font-display text-[18px] text-foreground">No courses in this discipline yet</h3>
      <p className="mt-1 font-reading text-[13px] italic text-foreground/70">New material is being written. Check back soon.</p>
    </div>
  );
}

function CompletionSeal({ discipline }: { discipline: Discipline }) {
  return (
    <div className="mt-8 flex items-center gap-4 rounded-lg border border-amber-400/30 bg-amber-500/[0.05] px-6 py-5">
      <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full border border-amber-400/40 bg-amber-500/10 text-amber-500">
        <Trophy size={24} weight="duotone" />
      </div>
      <div>
        <p className="font-display text-[19px] text-foreground">Discipline {discipline.numeral} complete</p>
        <p className="mt-0.5 font-reading text-[13px] italic text-foreground/70">
          Every course in {discipline.label} is finished. A fine result — choose your next discipline above.
        </p>
      </div>
    </div>
  );
}

function CatalogueSkeleton() {
  return (
    <div className="flex flex-col gap-2.5">
      {[1, 2, 3, 4].map((i) => (
        <div key={i} className="flex animate-pulse items-center gap-4 rounded-lg border border-border bg-white px-5 py-4">
          <div className="h-11 w-11 rounded-full bg-surface" />
          <div className="flex-1">
            <div className="mb-2 h-4 w-48 rounded bg-surface" />
            <div className="h-3 w-28 rounded bg-surface" />
          </div>
        </div>
      ))}
    </div>
  );
}
