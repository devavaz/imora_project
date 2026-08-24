"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { useProfile } from "@/hooks/useProfile";
import { CaretRight, Lightning, CheckCircle, Check, Sparkle } from "@phosphor-icons/react";
import Navbar from "@/components/Navbar";
import AnimatedNumber from "@/components/AnimatedNumber";
import { LessonChrome, type LessonSegment } from "@/components/lesson/LessonChrome";
import { ProPaywall } from "@/components/ProPaywall";
import { flyXpToPill } from "@/components/XpFlyIn";
import { SKILL_META, XP_PER_LESSON, type SkillKey } from "@/data/courses/ielts-curriculum";
import { useCourseProgress, lessonKey } from "@/data/courses/progress";
import type { LessonQuizQuestion } from "@/data/courses/types";
import { useFreeCourses } from "@/hooks/useFreeCourses";
import { playReward } from "@/lib/sound";
import LessonProvenance from "@/components/lesson/LessonProvenance";
import type { LessonSource } from "@/data/courses/sources";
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
  sources = [],
  courseLang,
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
  /** Citations behind this lesson, shown in the provenance modal. */
  sources?: LessonSource[];
  courseLang?: "uz";
  isFreeContent?: boolean;
  children: React.ReactNode;
}) {
  const router = useRouter();
  const qc = useQueryClient();
  const { progress, markDone } = useCourseProgress();
  const { data: profile } = useProfile();
  const streak = profile?.streak || 0;
  const xp = profile?.xp || 0;
  const { canOpenCourse, loading: accessLoading } = useFreeCourses();

  const meta = SKILL_META[skill];
  const done = progress[lessonKey(skill, courseId, lessonId)] === true;
  const isLast = !next;
  const coursePath = `/courses/${skill}/${courseId}`;
  const courseAllowed = isFreeContent || canOpenCourse(skill, courseId);

  const quizQuestions = quiz ?? [];
  const hasQuiz = quizQuestions.length > 0;
  const [quizCorrect, setQuizCorrect] = useState<number | null>(null);
  const [completing, setCompleting] = useState(false);
  const navigated = useRef(false);
  const passedQuiz = !hasQuiz || quizCorrect !== null;
  const quizLocked = hasQuiz && !passedQuiz && !done;

  const goNext = () => {
    if (navigated.current) return;
    navigated.current = true;
    router.push(next ? `${coursePath}/${next.slug}` : coursePath);
  };

  const complete = (source: HTMLElement) => {
    if (quizLocked || completing) return;
    setCompleting(true);

    if (done) {
      goNext();
      return;
    }

    playReward();
    qc.setQueryData<{ xp?: number }>(["profile"], (old) =>
      old ? { ...old, xp: (old.xp || 0) + XP_PER_LESSON } : old,
    );
    markDone(skill, courseId, lessonId);

    const flew = flyXpToPill(XP_PER_LESSON, source, () => {
      window.setTimeout(goNext, 280);
    });
    // Safety: flyXp no-ops if the overlay isn't mounted.
    window.setTimeout(goNext, flew ? 1200 : 0);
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
          secondaryHref="/courses"
          secondaryLabel="Browse free courses"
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
      variant="split"
      closeHref={coursePath}
      prevHref={prev ? `${coursePath}/${prev.slug}` : null}
      nextHref={quizLocked ? null : next ? `${coursePath}/${next.slug}` : null}
      segments={segments}
      barClass={meta.bar}
      asideLabel="Check"
      headerRight={
        /* Counters, not chips — the player header carries one accent (the
           track), so the amber pills would fight it for attention. */
        <div className="flex flex-none items-center gap-3 max-sm:gap-2">
          <div id="xp-pill" className="flex items-center gap-1" title={`${xp} XP`}>
            <AnimatedNumber value={xp} className="text-sm font-bold tabular-nums text-muted" />
            <Sparkle size={18} className="text-muted" />
          </div>
          <div className="flex items-center gap-1" title={`${streak}-day streak`}>
            {streak > 0 && (
              <span className="text-sm font-bold tabular-nums text-muted">{streak}</span>
            )}
            <Lightning size={18} weight="fill" className="text-brand-primary" />
          </div>
        </div>
      }
      eyebrow={
        <>
          <span className={`text-[11px] font-black uppercase tracking-wider ${meta.tint}`}>{skillTitle}</span>
          <span className="text-[11px] font-medium text-muted">
            · {courseTitle} · Lesson {index + 1} of {total} · {minutes} min read
          </span>
          {sources.length > 0 && (
            <LessonProvenance sources={sources} lang={courseLang ?? "en"} />
          )}
        </>
      }
      title={lessonTitle}
      aside={
        hasQuiz ? (
          <LessonQuiz
            questions={quizQuestions}
            barClass={meta.bar}
            tintClass={meta.tint}
            onResult={setQuizCorrect}
          />
        ) : (
          <div>
            <p className="text-[11px] font-black uppercase tracking-wider text-muted">Ready to continue</p>
            <h2 className="mt-2 text-lg font-semibold tracking-tight text-foreground">
              {done ? "Lesson complete" : "No knowledge check on this lesson"}
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-muted">
              {done
                ? "You can jump to the next lesson whenever you're ready."
                : "Mark it complete when you’ve finished reading."}
            </p>
          </div>
        )
      }
      footer={
        <button
          onClick={(e) => complete(e.currentTarget)}
          disabled={quizLocked || completing}
          data-click-sound={done ? undefined : "off"}
          title={
            quizLocked ? "Answer the knowledge check to finish" : undefined
          }
          className={`flex items-center gap-2 rounded-lg px-6 py-3 text-sm font-bold transition-all active:scale-[0.98] ${
            quizLocked || completing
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
      }
    >
      <div className="lesson-prose">{children}</div>
    </LessonChrome>
  );
}
