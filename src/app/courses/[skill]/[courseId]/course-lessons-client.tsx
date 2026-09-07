"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import Navbar from "@/components/Navbar";
import { PageShell, PAGE_DESCRIPTION_CLASS, PAGE_TITLE_CLASS } from "@/components/PageShell";
import { LessonPathSkeleton } from "@/components/lesson/lesson-path-skeleton";
import {
  Check,
  CaretRight,
  Play,
  Clock,
  Lightning,
  ArrowRight,
  ArrowLeft,
} from "@phosphor-icons/react";
import { FreeBadge, ProBadge, ProPaywall } from "@/components/ProPaywall";
import { findCourse, SKILL_META, XP_PER_LESSON, type SkillKey, type CurriculumSkill } from "@/data/courses/ielts-curriculum";
import { useCurriculum } from "@/data/courses/use-curriculum";
import { useCourseProgress, lessonKey } from "@/data/courses/progress";
import { useFreeCourses } from "@/hooks/useFreeCourses";

function pick(v: string | string[] | undefined): string {
  return Array.isArray(v) ? v[0] ?? "" : v ?? "";
}

export default function CourseLessonsPage({ initial }: { initial: CurriculumSkill[] }) {
  const params = useParams();
  const skillKey = pick(params.skill) as SkillKey;
  const courseId = pick(params.courseId);

  const { data: sections = [], isLoading } = useCurriculum(initial);
  const found = findCourse(sections, skillKey, courseId);

  const { progress } = useCourseProgress();
  const { canOpenCourse, isFree, loading: accessLoading } = useFreeCourses();

  if (isLoading || accessLoading) {
    return (
      <div className="min-h-screen bg-background text-foreground">
        <Navbar />
        <PageShell as="main">
          {/* Same blocks the route fallback draws — see loading.tsx. */}
          <div className="h-4 w-28 rounded skeleton" />
          <div className="space-y-1.5">
            <div className="h-3 w-24 rounded skeleton" />
            <div className="h-7 w-64 max-w-full rounded skeleton" />
            <div className="h-3 w-full max-w-md rounded skeleton" />
            <div className="mt-3 flex items-center gap-3">
              <div className="h-1.5 w-48 rounded-full skeleton max-md:w-36" />
              <div className="h-3 w-32 rounded skeleton" />
            </div>
          </div>
          <div className="flex items-center justify-between pt-1">
            <div className="h-5 w-20 rounded skeleton" />
            <div className="h-3 w-10 rounded skeleton" />
          </div>
          <LessonPathSkeleton rows={6} />
        </PageShell>
      </div>
    );
  }

  if (!found) {
    return (
      <div className="min-h-screen bg-background text-foreground">
        <Navbar />
        <PageShell as="main" className="pt-16 text-center">
          <p className="text-sm font-semibold text-foreground">Kurs topilmadi</p>
          <Link href="/courses" className="mt-2 inline-block text-xs font-semibold text-brand-primary hover:underline">Kurslarga qaytish</Link>
        </PageShell>
      </div>
    );
  }

  const { skill, course } = found;
  const meta = SKILL_META[skill.key as SkillKey] ?? SKILL_META.start;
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
        <PageShell as="main">
          <Link
            href="/courses/all"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-muted-foreground transition-colors hover:text-foreground"
          >
            <ArrowLeft size={13} weight="bold" /> All Courses
          </Link>
          <ProPaywall
            variant="page"
            title="Bu kursni oching"
            description={`${course.title} — Imora Pro tarkibida. Bepul hisob har bir ko'nikma bo'yicha bitta kursni ochadi.`}
            freeHint="Bepul: har ko'nikmaga 1 kurs · Pro: to'liq dastur"
            secondaryHref="/courses"
            secondaryLabel="Bepul kurslarni ko'rish"
          />
        </PageShell>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background text-foreground">
      <Navbar />

      <PageShell as="main">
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
          <h1 className={`${PAGE_TITLE_CLASS} mt-0.5`}>{course.title}</h1>
          <p className={PAGE_DESCRIPTION_CLASS}>{course.blurb}</p>
          <div className="mt-3 flex items-center gap-3">
            <div className="h-1.5 w-48 overflow-hidden rounded-full bg-secondary max-md:w-36">
              <div className={`h-full rounded-full ${meta.bar} transition-all duration-700`} style={{ width: `${pct}%` }} />
            </div>
            <span className="font-mono text-xsmall text-muted-foreground/70">{doneCount}/{total} lessons · {pct}%</span>
          </div>

        </div>

        {/* Section heading */}
        <div className="flex items-center justify-between pt-1">
          <h2 className="text-base font-semibold tracking-tight text-foreground">Darslar</h2>
          <span className="text-xsmall font-medium text-muted-foreground/55">{total} ta</span>
        </div>

        {/* Lessons path — a connecting line runs behind each node; the node
            shape communicates state (done / start-here / upcoming), and only
            the current lesson expands to show its summary. */}
        <div className="relative">
          <span aria-hidden className="pointer-events-none absolute left-7 top-5 bottom-5 w-px bg-border" />

          <div>
            {course.lessons.map((lesson, i) => {
              const done = progress[lessonKey(skillKey, courseId, lesson.slug)] === true;
              const isCurrent = i === currentIndex;
              const expanded = isCurrent && !done;
              // Course is already free/pro-gated above; all lessons here are open.
              return (
                <Link
                  key={lesson.slug}
                  href={`/courses/${skillKey}/${courseId}/${lesson.slug}`}
                  className="group relative flex items-start gap-3.5 rounded-lg px-2 py-2.5 transition-colors hover:bg-secondary/30 max-md:gap-3"
                >
                  <span
                    className={`relative z-10 flex h-10 w-10 shrink-0 items-center justify-center rounded-full border-2 transition-colors ${
                      done
                        ? `${meta.dot} border-transparent text-white`
                        : expanded
                          ? `${meta.surface} ${meta.tint}`
                          : "bg-background text-muted-foreground/60 border-border group-hover:border-muted-foreground/40"
                    }`}
                    style={expanded ? { borderColor: "currentColor" } : undefined}
                  >
                    {done ? (
                      <Check size={16} weight="bold" />
                    ) : expanded ? (
                      <Play size={13} weight="fill" />
                    ) : (
                      <CaretRight size={14} weight="bold" />
                    )}
                  </span>

                  <div className="min-w-0 flex-1 pt-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <h4 className="truncate text-sm font-semibold tracking-tight text-foreground transition-colors group-hover:text-brand-primary">
                        {lesson.title}
                      </h4>
                      {expanded && (
                        <span className={`shrink-0 rounded-full px-2 py-0.5 text-[9px] font-black uppercase tracking-wider ${meta.surface} ${meta.tint}`}>
                          Start here
                        </span>
                      )}
                    </div>
                    {expanded ? (
                      <p className="mt-1 max-w-md text-xs leading-relaxed text-muted-foreground/80">{lesson.summary}</p>
                    ) : (
                      <p className="mt-0.5 truncate text-xs text-muted-foreground/60 max-sm:hidden">{lesson.summary}</p>
                    )}
                  </div>

                  <div className="flex shrink-0 items-center gap-1.5 pt-1.5 max-sm:hidden">
                    <span className="inline-flex items-center gap-1 rounded-md border border-border px-2 py-0.5 font-mono text-[10px] font-semibold text-muted-foreground">
                      <Clock size={10} weight="duotone" />
                      {lesson.minutes}m
                    </span>
                    <span className="inline-flex items-center gap-1 rounded-md border border-amber-500/30 bg-amber-500/10 px-2 py-0.5 font-mono text-[10px] font-semibold text-amber-600">
                      <Lightning size={10} weight="fill" />
                      +{XP_PER_LESSON}
                    </span>
                    <ArrowRight
                      size={14}
                      weight="bold"
                      className="ml-0.5 text-muted-foreground transition-transform group-hover:translate-x-0.5 group-hover:text-brand-primary"
                    />
                  </div>
                </Link>
              );
            })}
          </div>
        </div>
      </PageShell>
    </div>
  );
}
