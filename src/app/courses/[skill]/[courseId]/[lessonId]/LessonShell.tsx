"use client";

import Link from "next/link";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { useXpPill } from "@/context/XpPillContext";
import { useProfile } from "@/hooks/useProfile";
import {
  CaretLeft,
  CaretRight,
  Lightning,
  CheckCircle,
  Check,
} from "@phosphor-icons/react";
import Navbar from "@/components/Navbar";
import { LessonChrome, type LessonSegment } from "@/components/lesson/LessonChrome";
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

  const segments: LessonSegment[] = lessons.map((seg, idx) => ({
    href: `${coursePath}/${seg.slug}`,
    label: seg.title,
    state:
      idx === index
        ? "current"
        : progress[lessonKey(skill, courseId, seg.slug)] === true
          ? "done"
          : "todo",
  }));

  return (
    <LessonChrome
      closeHref={coursePath}
      prevHref={prev ? `${coursePath}/${prev.slug}` : null}
      nextHref={next ? `${coursePath}/${next.slug}` : null}
      segments={segments}
      barClass={meta.bar}
      headerRight={
        <div className="flex flex-none items-center gap-1 rounded-full border border-amber-200 bg-amber-50 px-2.5 py-1">
          <span className="text-sm font-black text-amber-600">{streak}</span>
          <Lightning size={16} weight="fill" className="text-amber-500" />
        </div>
      }
      eyebrow={
        <>
          <span className={`text-[11px] font-black uppercase tracking-wider ${meta.tint}`}>{skillTitle}</span>
          <span className="text-[11px] font-medium text-muted">· {courseTitle} · Lesson {index + 1} of {total} · {minutes} min read</span>
        </>
      }
      title={lessonTitle}
      /* Knowledge-check quiz — must be answered before finishing */
      belowArticle={
        hasQuiz ? (
          <LessonQuiz
            questions={quizQuestions}
            barClass={meta.bar}
            tintClass={meta.tint}
            onAllAnswered={setQuizAnswered}
          />
        ) : null
      }
      footer={
        <>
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
        </>
      }
    >
      <div className="lesson-prose">{children}</div>
    </LessonChrome>
  );
}
