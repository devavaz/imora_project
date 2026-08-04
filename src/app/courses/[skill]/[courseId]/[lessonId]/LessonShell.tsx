"use client";

import Link from "next/link";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { useXpPill } from "@/context/XpPillContext";
import { useProfile } from "@/hooks/useProfile";
import {
  X,
  CaretLeft,
  CaretRight,
  Lightning,
  CheckCircle,
  Check,
} from "@phosphor-icons/react";
import Navbar from "@/components/Navbar";
import { ProPaywall } from "@/components/ProPaywall";
import { SKILL_META, XP_PER_LESSON, type SkillKey } from "@/data/courses/ielts-curriculum";
import { useCourseProgress, lessonKey } from "@/data/courses/progress";
import type { LessonQuizQuestion } from "@/data/courses/types";
import { useFreeCourses } from "@/hooks/useFreeCourses";
import LessonQuiz from "./LessonQuiz";

interface NavLesson {
  slug: string;
  title: string;
}

export default function LessonShell({
  skill,
  courseId,
  lessonId,
  skillTitle,
  courseTitle,
  lessonTitle,
  minutes,
  index,
  total,
  lessons,
  prev,
  next,
  quiz,
  /** Server already gated; free sample skips client paywall flash. */
  isFreeContent = false,
  children,
}: {
  skill: SkillKey;
  courseId: string;
  lessonId: string;
  skillTitle: string;
  courseTitle: string;
  lessonTitle: string;
  minutes: number;
  index: number;
  total: number;
  lessons: NavLesson[];
  prev: NavLesson | null;
  next: NavLesson | null;
  quiz?: LessonQuizQuestion[];
  isFreeContent?: boolean;
  children: React.ReactNode;
}) {
  const router = useRouter();
  const { showXp } = useXpPill();
  const { progress, markDone } = useCourseProgress();
  const { data: profile } = useProfile();
  const streak = profile?.streak || 0;
  const { canOpenCourse, loading: accessLoading } = useFreeCourses();

  const meta = SKILL_META[skill];
  const done = progress[lessonKey(skill, courseId, lessonId)] === true;
  const isLast = !next;
  const coursePath = `/courses/${skill}/${courseId}`;
  // Server page already refuses locked MDX; this is a secondary client check.
  const courseAllowed = isFreeContent || canOpenCourse(skill, courseId);

  const quizQuestions = quiz ?? [];
  const hasQuiz = quizQuestions.length > 0;
  // Already-completed lessons aren't re-gated.
  const [quizAnswered, setQuizAnswered] = useState(false);
  const quizLocked = hasQuiz && !quizAnswered && !done;

  const complete = () => {
    if (quizLocked) return;
    if (!done) showXp(XP_PER_LESSON, "Lesson complete");
    markDone(skill, courseId, lessonId);
    router.push(next ? `${coursePath}/${next.slug}` : coursePath);
  };

  if (accessLoading) {
    return (
      <div className="min-h-screen w-full bg-background flex items-center justify-center min-[901px]:-ml-[180px] min-[901px]:w-screen">
        <div className="h-8 w-8 rounded-full border-2 border-brand-primary/30 border-t-brand-primary animate-spin" />
      </div>
    );
  }

  if (!courseAllowed) {
    return (
      <div className="min-h-screen bg-background text-foreground">
        <Navbar />
        <ProPaywall
          variant="page"
          title="Unlock this course"
          description={`${courseTitle} is included with Imora Pro. Free accounts get one course from each skill.`}
          freeHint="Free: 1 course per skill · Pro: full curriculum"
        />
      </div>
    );
  }

  return (
    <div className="min-h-screen w-screen bg-background min-[901px]:-ml-[180px]">
      {/* ── Sticky shell header ── */}
      <header className="sticky top-0 z-50 flex h-14 items-center gap-2 border-b border-border/50 bg-background px-4">
        <Link href={coursePath} className="flex h-9 w-9 flex-none items-center justify-center rounded-lg text-foreground transition-colors hover:bg-surface">
          <X size={20} weight="bold" />
        </Link>

        <div className="mx-1 flex flex-1 items-center justify-center gap-2 max-sm:mx-0 max-sm:gap-1">
          <Link
            href={prev ? `${coursePath}/${prev.slug}` : "#"}
            aria-disabled={!prev}
            className={`flex h-7 w-7 flex-none items-center justify-center rounded-full text-muted transition-colors hover:bg-surface ${!prev ? "pointer-events-none opacity-30" : ""}`}
          >
            <CaretLeft size={16} weight="bold" />
          </Link>

          <div className="flex items-center gap-1.5 overflow-x-auto max-sm:gap-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            {lessons.map((seg, idx) => {
              const segDone = progress[lessonKey(skill, courseId, seg.slug)] === true;
              const isCurrent = idx === index;
              return (
                <Link key={seg.slug} href={`${coursePath}/${seg.slug}`} className="group relative shrink-0">
                  <div
                    className={`h-2 w-7 rounded-full transition-all duration-300 max-sm:w-4 ${
                      isCurrent
                        ? `${meta.bar} lesson-progress-current`
                        : segDone
                          ? meta.bar
                          : "bg-border"
                    }`}
                  />
                  <span className="absolute -bottom-7 left-1/2 z-20 -translate-x-1/2 whitespace-nowrap rounded bg-foreground px-2 py-1 text-[10px] font-medium text-white opacity-0 transition-opacity group-hover:opacity-100 max-sm:hidden">
                    {seg.title}
                  </span>
                </Link>
              );
            })}
          </div>

          <Link
            href={next ? `${coursePath}/${next.slug}` : "#"}
            aria-disabled={!next}
            className={`flex h-7 w-7 flex-none items-center justify-center rounded-full text-muted transition-colors hover:bg-surface ${!next ? "pointer-events-none opacity-30" : ""}`}
          >
            <CaretRight size={16} weight="bold" />
          </Link>
        </div>

        <div className="flex flex-none items-center gap-1 rounded-full border border-amber-200 bg-amber-50 px-2.5 py-1">
          <span className="text-sm font-black text-amber-600">{streak}</span>
          <Lightning size={16} weight="fill" className="text-amber-500" />
        </div>
      </header>

      <main className="mx-auto max-w-[720px] px-6 pb-24 pt-8 max-md:px-4 max-md:pt-6">
        {/* Article */}
        <article className="lesson-shell-enter">
          <div className="mb-2 flex flex-wrap items-center gap-x-2 gap-y-1">
            <span className={`text-[11px] font-black uppercase tracking-wider ${meta.tint}`}>{skillTitle}</span>
            <span className="text-[11px] font-medium text-muted">· {courseTitle} · Lesson {index + 1} of {total} · {minutes} min read</span>
          </div>
          <h1 className="mb-6 text-2xl font-semibold tracking-tight text-foreground">{lessonTitle}</h1>

          <div className="lesson-prose">{children}</div>
        </article>

        {/* Knowledge-check quiz — must be answered before finishing */}
        {hasQuiz && (
          <LessonQuiz
            questions={quizQuestions}
            barClass={meta.bar}
            tintClass={meta.tint}
            onAllAnswered={setQuizAnswered}
          />
        )}

        {/* Footer */}
        <div className="mt-12 flex items-center justify-between border-t border-border/50 pt-6">
          {prev ? (
            <Link
              href={`${coursePath}/${prev.slug}`}
              className="flex items-center gap-2 rounded-lg px-4 py-2.5 text-sm font-semibold text-muted transition-all hover:bg-surface hover:text-foreground"
            >
              <CaretLeft size={14} weight="bold" className="opacity-60" />
              Previous
            </Link>
          ) : (
            <div />
          )}

          <button
            onClick={complete}
            disabled={quizLocked}
            title={quizLocked ? "Answer the knowledge check to finish" : undefined}
            className={`flex items-center gap-2 rounded-lg px-6 py-3 text-sm font-bold transition-all active:scale-[0.98] ${
              quizLocked
                ? "cursor-not-allowed bg-border/60 text-muted shadow-none"
                : done
                  ? "bg-primary/10 text-primary ring-1 ring-primary/20 hover:brightness-105"
                  : "bg-primary text-white hover:brightness-105"
            }`}
          >
            {done ? <CheckCircle size={18} weight="fill" /> : <Check size={18} weight="bold" />}
            {isLast ? (done ? "Finish" : "Complete & Finish") : "Complete & Continue"}
            {!isLast && <CaretRight size={14} weight="bold" />}
          </button>
        </div>
      </main>
    </div>
  );
}
