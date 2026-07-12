"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import Navbar from "@/components/Navbar";
import {
  Check,
  Clock,
  Lightning,
  ArrowRight,
  ArrowLeft,
} from "@phosphor-icons/react";
import { FreeBadge, ProBadge, ProPaywall } from "@/components/ProPaywall";
import { findCourse, SKILL_META, type SkillKey } from "@/data/courses/ielts-curriculum";
import { useCurriculum } from "@/data/courses/use-curriculum";
import { useCourseProgress, lessonKey } from "@/data/courses/progress";
import { useFreeCourses } from "@/hooks/useFreeCourses";

function pick(v: string | string[] | undefined): string {
  return Array.isArray(v) ? v[0] ?? "" : v ?? "";
}

export default function CourseLessonsPage() {
  const params = useParams();
  const skillKey = pick(params.skill) as SkillKey;
  const courseId = pick(params.courseId);

  const { data: sections = [], isLoading } = useCurriculum();
  const found = findCourse(sections, skillKey, courseId);

  const { progress } = useCourseProgress();
  const { canOpenCourse, isFree, loading: accessLoading } = useFreeCourses();

  if (isLoading || accessLoading) {
    return (
      <div className="min-h-screen bg-background text-foreground">
        <Navbar />
        <main className="mx-auto w-full max-w-5xl space-y-6 p-6 md:p-8">
          <div className="h-6 w-40 rounded skeleton" />
          <div className="h-16 w-full rounded skeleton" />
          <div className="overflow-hidden rounded-xl border border-border bg-card divide-y divide-border/50">
            {Array.from({ length: 6 }).map((_, i) => <div key={i} className="h-16 rounded skeleton" />)}
          </div>
        </main>
      </div>
    );
  }

  if (!found) {
    return (
      <div className="min-h-screen bg-background text-foreground">
        <Navbar />
        <main className="mx-auto w-full max-w-5xl p-8 pt-16 text-center">
          <p className="text-sm font-semibold text-foreground">Course not found</p>
          <Link href="/courses" className="mt-2 inline-block text-xs font-semibold text-brand-primary hover:underline">Back to Courses</Link>
        </main>
      </div>
    );
  }

  const { skill, course } = found;
  const meta = SKILL_META[skillKey];
  const total = course.lessons.length;
  const doneCount = course.lessons.filter((l) => progress[lessonKey(skillKey, courseId, l.slug)]).length;
  const pct = total ? Math.round((doneCount / total) * 100) : 0;
  const currentIndex = course.lessons.findIndex((l) => !progress[lessonKey(skillKey, courseId, l.slug)]);
  const freeSample = isFree(skillKey, courseId);
  const allowed = canOpenCourse(skillKey, courseId);

  if (!allowed) {
    return (
      <div className="min-h-screen bg-background text-foreground">
        <Navbar />
        <main className="mx-auto w-full max-w-5xl space-y-4 p-6 pb-24 md:p-8">
          <Link
            href="/courses/all"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-muted-foreground transition-colors hover:text-foreground"
          >
            <ArrowLeft size={13} weight="bold" /> All Courses
          </Link>
          <ProPaywall
            variant="page"
            title="Unlock this course"
            description={`${course.title} is included with Get9 Pro. Free accounts get one course from each skill.`}
            freeHint="Free: 1 course per skill · Pro: full curriculum"
          />
        </main>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background text-foreground">
      <Navbar />

      <main className="mx-auto w-full max-w-5xl space-y-6 p-6 pb-24 md:p-8 max-md:p-4 max-md:pb-28">
        {/* Breadcrumb */}
        <Link href={`/courses/${skillKey}`} className="inline-flex items-center gap-1.5 text-xs font-semibold text-muted-foreground transition-colors hover:text-foreground">
          <ArrowLeft size={13} weight="bold" /> {skill.title}
        </Link>

        {/* Header */}
        <div>
          <div className="flex items-center gap-2 flex-wrap">
            <span className={`text-xsmall font-semibold uppercase tracking-widest ${meta.tint}`}>{skill.title}</span>
            {freeSample ? <FreeBadge /> : <ProBadge />}
          </div>
          <h1 className="mt-0.5 text-2xl font-semibold tracking-tight text-foreground">{course.title}</h1>
          <p className="mt-0.5 max-w-xl text-xs text-muted-foreground">{course.blurb}</p>
          <div className="mt-3 flex items-center gap-3">
            <div className="h-1.5 w-48 overflow-hidden rounded-full bg-secondary max-md:w-36">
              <div className={`h-full rounded-full ${meta.bar} transition-all duration-700`} style={{ width: `${pct}%` }} />
            </div>
            <span className="font-mono text-xsmall text-muted-foreground/70">{doneCount}/{total} lessons · {pct}%</span>
          </div>
        </div>

        {/* Section heading */}
        <div className="flex items-center justify-between pt-1">
          <h2 className="text-base font-semibold tracking-tight text-foreground">Lessons</h2>
          <span className="text-xsmall font-medium text-muted-foreground/55">{total} total</span>
        </div>

        {/* Lessons list */}
        <div className="overflow-hidden rounded-xl border border-border bg-card divide-y divide-border/50">
          {course.lessons.map((lesson, i) => {
            const done = progress[lessonKey(skillKey, courseId, lesson.slug)] === true;
            const isCurrent = i === currentIndex;
            // Course is already free/pro-gated above; all lessons here are open.
            return (
              <Link
                key={lesson.slug}
                href={`/courses/${skillKey}/${courseId}/${lesson.slug}`}
                className="group relative flex items-center gap-3.5 px-4 py-3.5 transition-colors hover:bg-secondary/30 max-md:gap-3 max-md:px-3"
              >
                {isCurrent && !done && <span className={`absolute left-0 top-0 h-full w-0.5 ${meta.bar}`} />}

                <div className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-sm font-black ${done ? `${meta.dot} text-white` : `${meta.surface} ${meta.tint}`}`}>
                  {done ? <Check size={16} weight="bold" /> : i + 1}
                </div>

                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <h4 className="truncate text-sm font-semibold tracking-tight text-foreground transition-colors group-hover:text-brand-primary">{lesson.title}</h4>
                    {isCurrent && !done && (
                      <span className={`shrink-0 rounded-full px-2 py-0.5 text-[9px] font-black uppercase tracking-wider ${meta.surface} ${meta.tint}`}>Start here</span>
                    )}
                  </div>
                  <p className="mt-0.5 truncate text-xs text-muted-foreground/75">{lesson.summary}</p>
                </div>

                <span className="flex shrink-0 items-center gap-3 font-mono text-xsmall uppercase tracking-wider text-muted-foreground/55 max-sm:hidden">
                  <span className="flex items-center gap-1"><Clock size={11} weight="duotone" />{lesson.minutes}m</span>
                  <span className="flex items-center gap-1"><Lightning size={11} weight="duotone" className="text-amber-500" />+25</span>
                </span>

                <span className="flex shrink-0 items-center gap-1 text-[11px] font-semibold text-muted-foreground transition-colors group-hover:text-brand-primary">
                  <span className="max-md:hidden">{done ? "Review" : "Start"}</span>
                  <ArrowRight size={14} weight="bold" className="transition-transform group-hover:translate-x-0.5" />
                </span>
              </Link>
            );
          })}
        </div>
      </main>
    </div>
  );
}
