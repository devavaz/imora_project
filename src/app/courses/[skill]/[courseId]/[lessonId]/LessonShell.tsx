"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useProfile } from "@/hooks/useProfile";
import { ArrowDown, CaretRight, Flame, CheckCircle, Check, Star } from "@phosphor-icons/react";
import Navbar from "@/components/Navbar";
import AnimatedNumber from "@/components/AnimatedNumber";
import { LessonChrome, type LessonSegment } from "@/components/lesson/LessonChrome";
import { ReaderScaleControl, useReaderScale } from "@/components/lesson/reader-scale";
import {
  ProseHighlightControls,
  useProseHighlights,
} from "@/components/lesson/prose-highlights";
import { ProPaywall } from "@/components/ProPaywall";
import { SKILL_META, type SkillKey } from "@/data/courses/ielts-curriculum";
import { useCourseProgress, lessonKey } from "@/data/courses/progress";
import type { LessonQuizQuestion } from "@/data/courses/types";
import { useFreeCourses } from "@/hooks/useFreeCourses";
import { glideIntoView } from "@/lib/scroll-reveal";
import { readPlanReturn } from "@/lib/plan-return";
import { playReward } from "@/lib/sound";
import LessonProvenance from "@/components/lesson/LessonProvenance";
import { LoadingPane } from "@/components/ui/spinner";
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
  courseTitle,
  lessonTitle,
  index,
  lessons,
  prev,
  next,
  quiz,
  sources = [],
  courseLang,
  courseSubject,
  /** Server already gated; free sample skips client paywall flash. */
  isFreeContent = false,
  beats,
}: {
  skill: SkillKey;
  courseId: string;
  lessonId: string;
  courseTitle: string;
  lessonTitle: string;
  index: number;
  lessons: NavLesson[];
  prev: NavLesson | null;
  next: NavLesson | null;
  quiz?: LessonQuizQuestion[];
  /** Citations behind this lesson, shown in the provenance modal. */
  sources?: LessonSource[];
  courseLang?: "uz";
  /** Set when the course is not an IELTS course — see curriculum-core. */
  courseSubject?: string;
  isFreeContent?: boolean;
  /**
   * The lesson, in the order it is revealed. Cut from the MDX source on the
   * server (`data/curriculum/beats.ts`) and compiled one beat at a time,
   * because `LessonBody` returns an opaque ReactNode that no client component
   * can take apart.
   */
  beats: ReactNode[];
}) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { progress, markDone } = useCourseProgress();
  const { data: profile } = useProfile();
  const streak = profile?.streak || 0;
  const xp = profile?.xp || 0;
  const { canOpenCourse, loading: accessLoading } = useFreeCourses();

  const meta = SKILL_META[skill];
  const done = progress[lessonKey(skill, courseId, lessonId)] === true;
  const isLast = !next;
  const coursePath = `/courses/${skill}/${courseId}`;
  /**
   * The study plan sent the reader here, and it is where they go back to.
   *
   * Without this a planned lesson behaves like the middle of a course: finish
   * it and the page advances to the next lesson of a course the reader never
   * chose, and the close button lands them in its curriculum. The plan has
   * already decided what comes next — one lesson is what it asked for.
   */
  const planReturn = readPlanReturn(searchParams);
  const courseAllowed = isFreeContent || canOpenCourse(skill, courseId);

  /**
   * Beats on screen. The lesson opens with its first section showing and the
   * footer button adds the next — the same curtain `/grammar` draws, for the
   * same reason: a page of a foreign language arriving all at once reads as
   * *how much is left* before it reads as a lesson.
   *
   * Revealed beats stay. The lesson builds into exactly the article it always
   * was, so re-reading costs a scroll and not a rewind.
   */
  const [shown, setShown] = useState(1);
  const readAll = shown >= beats.length;

  // Reading controls, the pair the exam player carries: text size and
  // highlighting. A course lesson is read the same way a passage is — long
  // prose in a fixed pane — and a reader who needs 19px or a marked sentence
  // needs them here too.
  const { size, scale, setSize } = useReaderScale();
  const proseRef = useRef<HTMLDivElement>(null);
  // `shown` is what changes when the prose does: a beat is revealed by mounting
  // it after the ones already on screen, so the repaint has to follow it.
  const marks = useProseHighlights(proseRef, shown);

  // Park each new beat's top at the top of the pane, so Continue always puts
  // the new text in the same place — and *travel* there rather than cutting.
  // The jump this replaces was not a preference: a native smooth scroll is
  // refused outright on a masked pane, so `glideIntoView` drives `scrollTop`
  // on rAF instead, which nothing refuses. It cancels itself the moment the
  // reader touches the wheel, and honours reduced motion by jumping, which is
  // what this always did. (`src/lib/scroll-reveal.ts`.)
  useEffect(() => {
    if (shown < 2) return;
    const beat = document.querySelector<HTMLElement>(`[data-beat="${shown - 1}"]`);
    if (!beat) return;
    return glideIntoView(beat);
  }, [shown]);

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
    if (planReturn) {
      router.push(planReturn);
      return;
    }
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
    // The write, the optimistic XP bump and the flying badge are one call now —
    // the same one the package, curriculum and grammar boards make.
    markDone(skill, courseId, lessonId, {
      source,
      label: lessonTitle,
      onDone: () => window.setTimeout(goNext, 280),
    });
  };

  if (accessLoading) {
    return (
      <div className="pane-full min-h-screen w-full bg-background">
        <LoadingPane className="min-h-screen" message="Ruxsatingiz tekshirilmoqda…" />
      </div>
    );
  }

  if (!courseAllowed) {
    return (
      <div className="min-h-screen bg-background text-foreground">
        <Navbar />
        <ProPaywall
          variant="page"
          title="Bu kursni oching"
          description={`${courseTitle} — Imora Pro tarkibida. Bepul hisob har bir ko'nikma bo'yicha bitta kursni ochadi.`}
          freeHint="Bepul: har ko'nikmaga 1 kurs · Pro: to'liq dastur"
          secondaryHref="/courses"
          secondaryLabel="Bepul kurslarni ko'rish"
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
      closeHref={planReturn ?? coursePath}
      prevHref={prev ? `${coursePath}/${prev.slug}` : null}
      nextHref={quizLocked ? null : next ? `${coursePath}/${next.slug}` : null}
      segments={segments}
      barClass={meta.bar}
      asideLabel="Tekshiruv"
      // Beats revealed, not pixels scrolled. Until the revealed part overflows
      // the pane there is nothing to scroll, so the scroll measure would call
      // the lesson finished the moment it opened.
      readPercent={beats.length > 0 ? (shown / beats.length) * 100 : 100}
      readerScale={scale}
      headerRight={
        /* Counters, not chips — the player header carries one accent (the
           track), so the amber pills would fight it for attention. */
        <div className="flex flex-none items-center gap-3 max-sm:gap-2">
          <ReaderScaleControl value={size} onChange={setSize} />
          <div id="xp-pill" className="flex items-center gap-1" title={`${xp} XP`}>
            <Star size={18} weight="fill" className="text-amber-500" />
            <AnimatedNumber value={xp} className="text-sm font-bold tabular-nums text-muted" />
          </div>
          <div className="flex items-center gap-1" title={`${streak} kunlik seriya`}>
            <Flame size={18} weight="fill" className="text-orange-500" />
            {streak > 0 && (
              <span className="text-sm font-bold tabular-nums text-muted">{streak}</span>
            )}
          </div>
        </div>
      }
      title={lessonTitle}
      // The lesson's provenance rides beside its title. The meta line that used
      // to sit above it (skill · course · n-dars · reading time) said nothing
      // the header rail and the segment track were not already saying.
      titleAfter={
        sources.length > 0 ? (
          <LessonProvenance
            sources={sources}
            lang={courseLang ?? "en"}
            // The research copy promises replication status, which a course
            // on engineering practice cannot honestly claim.
            variant={courseSubject ? "engineering" : "research"}
          />
        ) : null
      }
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
            <p className="text-[11px] font-black uppercase tracking-wider text-muted">Davom etishga tayyor</p>
            <h2 className="mt-2 text-lg font-semibold tracking-tight text-foreground">
              {done ? "Dars yakunlandi" : "Bu darsda bilim testi yo'q"}
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-muted">
              {done
                ? "Tayyor bo'lganingizda keyingi darsga o'tishingiz mumkin."
                : "O'qib bo'lgach, darsni yakunlangan deb belgilang."}
            </p>
          </div>
        )
      }
      footer={
        // One screen, one job, one button. While the lesson is still arriving,
        // the only thing to press is the reveal — which lives under the text in
        // the left pane, where the reader's eye already is. A "mark complete"
        // sitting in the right pane at the same time would be a second live
        // primary action for a lesson that has not been read yet.
        !readAll ? null : (
        <button
          onClick={(e) => complete(e.currentTarget)}
          disabled={quizLocked || completing}
          data-click-sound={done ? undefined : "off"}
          title={
            quizLocked ? "Yakunlash uchun bilim testini yeching" : undefined
          }
          className={`inline-flex items-center gap-2 px-6 text-sm font-bold ${
            done ? "btn-ghost text-primary" : "btn-solid"
          }`}
        >
          {done ? <CheckCircle size={18} weight="fill" /> : <Check size={18} weight="bold" />}
          {isLast ? (done ? "Yakunlash" : "Belgilash va yakunlash") : "Belgilash va davom etish"}
          {!isLast && <CaretRight size={14} weight="bold" />}
        </button>
        )
      }
      belowArticle={
        !readAll ? (
          <div className="mt-8 flex justify-center">
            <button
              type="button"
              onClick={() => setShown((n) => n + 1)}
              className="btn-solid inline-flex items-center gap-2 px-6 text-sm font-bold"
            >
              Davom etish
              <ArrowDown size={15} weight="bold" />
            </button>
          </div>
        ) : null
      }
    >
      {/* Unrevealed beats are not mounted. A `hidden` beat is still in the
          document, which is a screen reader and a find-on-page reading straight
          past the curtain. */}
      <div
        ref={proseRef}
        className="lesson-prose"
        onMouseUp={marks.onMouseUp}
        onClick={marks.onClick}
      >
        {beats.slice(0, shown).map((beat, i) => (
          <div
            key={i}
            data-beat={i}
            className={[
              "gp-beat",
              // No rail on a lesson still showing only its opening section —
              // a mark down the one thing on screen marks nothing.
              shown > 1 && i === shown - 1 ? "gp-beat-new" : "",
              i > 0 ? "animate-in fade-in slide-in-from-bottom-3 duration-500" : "",
            ]
              .filter(Boolean)
              .join(" ")}
          >
            {beat}
          </div>
        ))}
      </div>
      <ProseHighlightControls api={marks} />
    </LessonChrome>
  );
}
