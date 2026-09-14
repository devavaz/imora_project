"use client";

/**
 * A course's curriculum page — the screen a reader decides on.
 *
 * The decision it has to support is not "which lesson next" (that is the
 * lesson path's job, and the path was already good at it) but "is this worth
 * my next fifteen sittings, and who wrote it?" The redesign answers the second
 * half with counted facts rather than adjectives:
 *
 * - the masthead states the course's real size — lessons, reading time, XP —
 *   so nothing about the commitment is a surprise;
 * - a strip under it counts source coverage, and opens onto the works
 *   themselves, the method and the limits (`CourseSources`);
 * - each lesson row carries how many works stand behind it.
 *
 * Nothing on this page asserts quality. Every trust element is a number the
 * reader can check by scrolling — which is the only kind that survives being
 * doubted.
 */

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
  BookOpen,
} from "@phosphor-icons/react";
import { ProPaywall } from "@/components/ProPaywall";
import CourseSources, { LessonSourceCount } from "@/components/lesson/CourseSources";
import coverPlates from "@/data/courses/cover-plates.json";
import { buildBibliography } from "@/lib/courses/bibliography";
import type { LessonSource } from "@/data/courses/sources";
import { findCourse, SKILL_META, XP_PER_LESSON, type SkillKey, type CurriculumSkill } from "@/data/courses/ielts-curriculum";
import { useCurriculum } from "@/data/courses/use-curriculum";
import { useCourseProgress, lessonKey } from "@/data/courses/progress";
import { useFreeCourses } from "@/hooks/useFreeCourses";

function pick(v: string | string[] | undefined): string {
  return Array.isArray(v) ? v[0] ?? "" : v ?? "";
}

/** Just the plate's image and ground — the card owns the full cover treatment. */
const PLATES = coverPlates as Record<string, { src: string; ground: string } | undefined>;

/**
 * The masthead's size line, in the course's own language.
 *
 * Small, but it is the line that says what the course costs the reader, and a
 * course written in Uzbek stating its length in English is exactly the seam
 * that makes a page read as assembled rather than written. Every course ships
 * `lang: "uz"` today; the English side is what makes shipping one in English a
 * data change rather than a code change.
 */
const SIZE_COPY = {
  uz: { lessons: (n: number) => `${n} ta dars`, time: (h: number, m: number) => (h ? (m ? `${h} soat ${m} daq` : `${h} soat`) : `${m} daq`) },
  en: { lessons: (n: number) => `${n} lessons`, time: (h: number, m: number) => (h ? (m ? `${h}h ${m}m` : `${h}h`) : `${m}m`) },
} as const;

export default function CourseLessonsPage({
  initial,
  sources,
}: {
  initial: CurriculumSkill[];
  /** This course's citations, keyed by lesson slug. Server-supplied. */
  sources: Record<string, LessonSource[]>;
}) {
  const params = useParams();
  const skillKey = pick(params.skill) as SkillKey;
  const courseId = pick(params.courseId);

  const { data: sections = [], isLoading } = useCurriculum(initial);
  const found = findCourse(sections, skillKey, courseId);

  const { progress } = useCourseProgress();
  const { canOpenCourse, loading: accessLoading } = useFreeCourses();

  // Built once and read by both the strip and the section below — the two must
  // never be able to disagree about how many works the course cites. No
  // `useMemo`: the React Compiler memoises this, and a manual one here defeats
  // it for the whole component (`react-hooks/preserve-manual-memoization`).
  const bibliography = buildBibliography(
    (found?.course.lessons ?? []).map((l) => l.slug),
    sources,
  );

  if (isLoading || accessLoading) {
    return (
      <div className="min-h-screen bg-background text-foreground">
        <Navbar />
        <PageShell as="main">
          {/* Same blocks the route fallback draws — see loading.tsx. */}
          <div className="h-4 w-28 rounded skeleton" />
          <div className="flex gap-4">
            <div className="h-24 w-[72px] shrink-0 rounded-md skeleton max-sm:hidden" />
            <div className="flex-1 space-y-1.5">
              <div className="h-7 w-64 max-w-full rounded skeleton" />
              <div className="h-3 w-full max-w-md rounded skeleton" />
              <div className="mt-2.5 h-3 w-44 rounded skeleton" />
              <div className="mt-3 h-1.5 w-48 rounded-full skeleton max-md:w-36" />
            </div>
          </div>
          <div className="h-11 w-full rounded-xl skeleton" />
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
  const allowed = canOpenCourse(skillKey, courseId);

  if (!allowed) {
    return (
      <div className="min-h-screen bg-background text-foreground">
        <Navbar />
        <PageShell as="main">
          <Link
            href="/courses/ielts"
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

  const coursePath = `/courses/${skillKey}/${courseId}`;
  const plate = PLATES[course.slug];
  const minutes = course.lessons.reduce((sum, l) => sum + (l.minutes ?? 0), 0);
  // The chrome follows the course's own language, the same rule the lesson
  // shell's provenance modal uses — a course written in Uzbek must not have its
  // sources introduced in English.
  const lang = course.lang ?? "en";
  // The research copy promises replication status, which a course on
  // engineering practice cannot honestly claim.
  const variant = course.subject ? "engineering" : "research";

  return (
    <div className="min-h-screen bg-background text-foreground">
      <Navbar />

      <PageShell as="main">
        {/* Breadcrumb */}
        <Link href={`/courses/${skillKey}`} className="inline-flex items-center gap-1.5 text-xs font-semibold text-muted-foreground transition-colors hover:text-foreground">
          <ArrowLeft size={13} weight="bold" /> {skill.title}
        </Link>

        {/* Masthead. The plate is the same artwork the shelf shows, at thumbnail
            size — arriving on a course from `/courses` should land on the book
            the reader just picked up, not on a page of text about it. It is
            decorative (the title is set beside it in real text), so it carries
            an empty alt. */}
        <div className="flex items-start gap-4 max-sm:gap-3">
          {plate && (
            <div
              className="relative h-24 w-[72px] shrink-0 overflow-hidden rounded-md shadow-sm ring-1 ring-black/10 max-sm:h-20 max-sm:w-[60px]"
              style={{ background: plate.ground }}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={plate.src}
                alt=""
                width={72}
                height={96}
                loading="eager"
                className="h-full w-full object-cover"
              />
            </div>
          )}

          <div className="min-w-0 flex-1">
            {/* No eyebrow and no access badge here. The breadcrumb above
                already names the section, and the shelf the reader came from
                already said whether the course is free — repeating both over
                the title pushed it down the page and made a page about
                provenance open with a price. */}
            <h1 className={PAGE_TITLE_CLASS}>{course.title}</h1>
            <p className={PAGE_DESCRIPTION_CLASS}>{course.blurb}</p>

            {/* What the course actually costs the reader, stated up front. */}
            <div className="mt-2.5 flex flex-wrap items-center gap-x-2 gap-y-1 font-mono text-xsmall text-muted-foreground/70">
              <span className="inline-flex items-center gap-1">
                <BookOpen size={11} weight="duotone" />
                {SIZE_COPY[lang].lessons(total)}
              </span>
              <span aria-hidden className="text-muted-foreground/30">·</span>
              <span className="inline-flex items-center gap-1">
                <Clock size={11} weight="duotone" />
                {SIZE_COPY[lang].time(Math.floor(minutes / 60), minutes % 60)}
              </span>
              <span aria-hidden className="text-muted-foreground/30">·</span>
              <span className="inline-flex items-center gap-1">
                <Lightning size={11} weight="fill" className="text-amber-500" />
                {total * XP_PER_LESSON} XP
              </span>
            </div>

            {/* The bar alone. The lesson path below marks every finished
                lesson with a tick, so a "0/15 · 0%" beside it was the same
                fact a third time — and read as a score. */}
            <div className="mt-3 h-1.5 w-48 overflow-hidden rounded-full bg-secondary max-md:w-36">
              <div
                className={`h-full rounded-full ${meta.bar} transition-all duration-700`}
                style={{ width: `${pct}%` }}
                role="progressbar"
                aria-valuenow={pct}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-label={`${doneCount}/${total}`}
              />
            </div>
          </div>
        </div>

        {/* Counted coverage, opening onto the works themselves. Renders
            nothing for a course with no dossier. */}
        <CourseSources
          lessons={course.lessons.map((l) => ({ slug: l.slug, title: l.title }))}
          bibliography={bibliography}
          coursePath={coursePath}
          lang={lang}
          variant={variant}
        />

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
              const cited = sources[lesson.slug]?.length ?? 0;
              // Course is already free/pro-gated above; all lessons here are open.
              return (
                <Link
                  key={lesson.slug}
                  href={`${coursePath}/${lesson.slug}`}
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
                    {/* How many works stand behind this one lesson. The list is
                        in the section below, where each work also says which
                        lessons it backs. */}
                    <LessonSourceCount count={cited} lang={lang} />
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
