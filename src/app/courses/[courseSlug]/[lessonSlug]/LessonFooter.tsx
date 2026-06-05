"use client";

import { useState } from "react";
import Link from "next/link";
import { CaretLeft } from "@phosphor-icons/react";
import LessonQuiz from "./LessonQuiz";
import CompleteButton from "./CompleteButton";
import type { LessonQuizQuestion } from "@/data/courses/types";

export default function LessonFooter({
  quiz,
  courseSlug,
  lessonSlug,
  nextLessonSlug,
  prevLessonSlug,
  courseTitle,
}: {
  quiz?: LessonQuizQuestion[];
  courseSlug: string;
  lessonSlug: string;
  nextLessonSlug: string | null;
  prevLessonSlug: string | null;
  courseTitle: string;
}) {
  const hasQuiz = quiz && quiz.length > 0;
  const [quizPassed, setQuizPassed] = useState(false);

  return (
    <>
      {hasQuiz && (
        <LessonQuiz questions={quiz} onPass={() => setQuizPassed(true)} />
      )}

      <div className="mt-12 flex items-center justify-between border-t border-border/50 pt-6">
        {prevLessonSlug ? (
          <Link
            href={`/courses/${courseSlug}/${prevLessonSlug}`}
            className="flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold text-muted transition-all hover:bg-surface hover:text-foreground"
          >
            <CaretLeft size={14} weight="bold" className="opacity-60" />
            Previous
          </Link>
        ) : (
          <div />
        )}

        <div className={hasQuiz && !quizPassed ? "opacity-40 pointer-events-none select-none" : ""}>
          <CompleteButton
            courseSlug={courseSlug}
            lessonSlug={lessonSlug}
            nextLessonSlug={nextLessonSlug}
            courseTitle={courseTitle}
          />
        </div>
      </div>

      {hasQuiz && !quizPassed && (
        <p className="mt-2 text-right text-xs text-muted">
          Complete the quiz above to continue
        </p>
      )}
    </>
  );
}
