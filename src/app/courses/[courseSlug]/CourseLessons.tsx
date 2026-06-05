"use client";

import { createElement } from "react";
import { CheckCircle, Lock, Clock, CaretLeft, Trophy } from "@phosphor-icons/react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { resolveIcon } from "@/lib/icons";
import type { Course } from "@/data/courses/types";
import { useAuth } from "@/context/AuthContext";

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

const ROMAN = ["i", "ii", "iii", "iv", "v", "vi", "vii", "viii", "ix", "x", "xi", "xii", "xiii", "xiv", "xv", "xvi"];

export function CourseLessons({ course }: { course: Course }) {
  const { user, sessionSyncing } = useAuth();
  const courseIcon = resolveIcon(course.icon);

  const { data: userProgress = [], isLoading } = useQuery({
    queryKey: ["courseProgress"],
    queryFn: fetchCourseProgress,
    enabled: !!user && !sessionSyncing,
  });

  const progress = userProgress.find((p) => p.courseSlug === course.slug);
  const completedSlugs = progress?.completedLessons || [];

  // Enrich lessons with status. The first uncompleted lesson is the active one
  // (or "new" when nothing has been started yet); everything after it is locked.
  const firstUncompletedIdx = course.lessons.findIndex((l) => !completedSlugs.includes(l.slug));
  const lessons = course.lessons.map((lesson, idx) => {
    const isCompleted = completedSlugs.includes(lesson.slug);
    let status: "completed" | "active" | "new" | "locked" = "locked";

    if (isCompleted) {
      status = "completed";
    } else if (idx === firstUncompletedIdx) {
      status = idx === 0 && completedSlugs.length === 0 ? "new" : "active";
    }

    return { ...lesson, status };
  });

  const completedCount = completedSlugs.length;
  const totalLessons = course.lessons.length;
  const pct = totalLessons > 0 ? Math.round((completedCount / totalLessons) * 100) : 0;

  return (
    <>
      {/* Back link */}
      <Link
        href="/courses"
        className="mb-7 inline-flex items-center gap-1.5 text-[12.5px] font-medium tracking-wide text-foreground/70 transition-colors hover:text-foreground max-md:mb-4"
      >
        <CaretLeft size={13} weight="bold" />
        The Curriculum
      </Link>

      {/* Course header */}
      <div className="mb-7 flex items-center gap-4 max-md:mb-5 max-md:gap-3">
        <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-full border border-border bg-surface/50 text-primary max-md:h-12 max-md:w-12">
          {createElement(courseIcon, { size: 30, weight: "duotone" })}
        </div>
        <div className="min-w-0 flex-1">
          <h1 className="font-display text-[30px] font-light leading-tight text-foreground max-md:text-[22px]">
            {course.title}
          </h1>
          <p className="mt-1 font-reading text-[14.5px] italic leading-snug text-foreground/70 max-md:text-[13px]">
            {course.subtitle}
          </p>
        </div>
      </div>

      {/* Progress */}
      <div className="mb-8 rounded-lg border border-border bg-white px-5 py-4 max-md:mb-5 max-md:px-4 max-md:py-3">
        <div className="mb-2.5 flex items-center justify-between">
          <span className="text-[11px] font-medium uppercase tracking-[0.14em] text-muted">
            {completedCount} of {totalLessons} lessons complete
          </span>
          <div className="flex items-center gap-1.5">
            <Trophy size={14} weight="duotone" className={pct === 100 ? "text-amber-500" : "text-primary"} />
            <span className="font-display text-[15px] text-foreground tabular-nums">{pct}%</span>
          </div>
        </div>
        <div className="h-[3px] w-full overflow-hidden rounded-full bg-border/60">
          <div
            className={`h-full rounded-full transition-all duration-700 ${pct === 100 ? "bg-amber-500" : "bg-gradient-to-r from-primary to-emerald-400"}`}
            style={{ width: `${pct}%` }}
          />
        </div>
      </div>

      {/* Lessons */}
      {isLoading ? (
        <div className="flex flex-col gap-2">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="flex animate-pulse items-center gap-4 rounded-lg border border-border bg-white p-4">
              <div className="h-10 w-10 rounded-full bg-surface" />
              <div className="flex-1">
                <div className="mb-2 h-4 w-48 rounded bg-surface" />
                <div className="h-3 w-20 rounded bg-surface" />
              </div>
            </div>
          ))}
        </div>
      ) : (
        <ol className="flex flex-col gap-2">
          {lessons.map((lesson, idx) => {
            const isLocked = lesson.status === "locked";
            const isCompleted = lesson.status === "completed";
            const isActive = lesson.status === "active";
            const isNew = lesson.status === "new";
            const lessonIcon = resolveIcon(lesson.icon);

            return (
              <li key={lesson.slug}>
                <Link
                  href={isLocked ? "#" : `/courses/${course.slug}/${lesson.slug}`}
                  className={`group relative flex items-center gap-4 rounded-lg border bg-white px-4 py-3.5 transition-all max-md:gap-2.5 max-md:px-3 max-md:py-2.5 ${
                    isLocked
                      ? "pointer-events-none border-border/60 bg-surface/30 opacity-55"
                      : isActive || isNew
                        ? "border-primary/40 ring-1 ring-primary/15 hover:-translate-y-px hover:shadow-[0_12px_30px_-20px_rgba(30,27,22,0.3)]"
                        : "border-border hover:-translate-y-px hover:shadow-[0_12px_30px_-22px_rgba(30,27,22,0.3)]"
                  }`}
                >
                  {/* numeral */}
                  <span
                    className={`w-7 shrink-0 text-center font-display text-[15px] italic ${
                      isCompleted ? "text-emerald-600" : isLocked ? "text-muted/40" : "text-muted/40 group-hover:text-amber-500/70"
                    }`}
                  >
                    {ROMAN[idx] ?? idx + 1}
                  </span>

                  {/* icon */}
                  <div
                    className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-border bg-surface/50 transition-transform group-hover:-rotate-6 max-md:h-9 max-md:w-9 ${
                      isCompleted ? "text-emerald-600" : isLocked ? "text-muted" : "text-primary"
                    }`}
                  >
                    {isCompleted ? (
                      <CheckCircle size={19} weight="fill" />
                    ) : isLocked ? (
                      <Lock size={17} weight="duotone" />
                    ) : (
                      createElement(lessonIcon, { size: 18, weight: "duotone" })
                    )}
                  </div>

                  {/* title + duration */}
                  <div className="min-w-0 flex-1">
                    <h3 className={`font-display text-[16px] leading-tight max-md:text-[14.5px] ${isLocked ? "text-muted" : "text-foreground"}`}>
                      {lesson.title}
                    </h3>
                    <div className="mt-0.5 flex items-center gap-1 text-[11px] font-medium text-muted max-md:text-[10px]">
                      <Clock size={10} weight="duotone" />
                      {lesson.duration}
                    </div>
                  </div>

                  {/* status */}
                  {isNew && (
                    <span className="shrink-0 rounded-full bg-amber-500/12 px-2.5 py-0.5 text-[9px] font-bold uppercase tracking-[0.14em] text-amber-500 max-md:text-[8px]">
                      Start
                    </span>
                  )}
                  {isActive && (
                    <span className="shrink-0 rounded-full bg-primary/10 px-2.5 py-0.5 text-[9px] font-bold uppercase tracking-[0.14em] text-primary max-md:text-[8px]">
                      Continue
                    </span>
                  )}
                </Link>
              </li>
            );
          })}
        </ol>
      )}
    </>
  );
}
