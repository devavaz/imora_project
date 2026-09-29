"use client";

import Link from "next/link";
import { ArrowLeft, ArrowRight, ArrowSquareOut, CheckCircle, Clock } from "@phosphor-icons/react";

import { useAdmissionProgress } from "@/lib/admission/lesson-notes";
import type { LessonMeta, LetterLesson } from "@/data/admission/essay/types";
import { cn } from "@/lib/utils";

import { BlockView } from "./LessonBlocks";

/** The lesson's completion key. Same store as the country packages, its own package slug. */
export const LETTER_PACKAGE = "letter";

/**
 * One lesson of the motivation-letter course: the blocks in order, the sources
 * that stand behind them, and a way on. The page is a column, not a card,
 * because the exercises are the lesson and they need the width.
 */
export function LessonView({
  lesson,
  index,
  total,
  prev,
  next,
}: {
  lesson: LetterLesson;
  index: number;
  total: number;
  prev: LessonMeta | null;
  next: LessonMeta | null;
}) {
  const { isDone, toggleDone } = useAdmissionProgress();
  const done = isDone(LETTER_PACKAGE, lesson.slug);

  return (
    <article className="mx-auto w-full max-w-3xl">
      <Link
        href="/admission/applications?tab=letter"
        className="inline-flex items-center gap-1.5 text-[13px] font-medium text-muted-foreground transition-colors hover:text-foreground"
      >
        <ArrowLeft size={14} aria-hidden />
        My Applications
      </Link>

      <header className="mt-4">
        <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-muted-foreground">
          Motivation letter · Lesson {index + 1} of {total}
        </p>
        <h1 className="mt-1.5 text-[1.7rem] font-semibold leading-tight tracking-tight text-foreground">
          {lesson.title}
        </h1>
        <p className="mt-2 max-w-[60ch] text-[14px] leading-relaxed text-muted-foreground">{lesson.summary}</p>
        <p className="mt-2.5 inline-flex items-center gap-1 font-mono text-[11px] text-muted-foreground/70">
          <Clock size={11} weight="duotone" /> {lesson.minutes} min
        </p>
      </header>

      <div className="mt-8 space-y-6">
        {lesson.blocks.map((b, i) => (
          <BlockView key={i} block={b} />
        ))}
      </div>

      <section aria-label="Sources" className="mt-14 border-t border-border pt-6">
        <h2 className="text-[15px] font-semibold tracking-tight text-foreground">Where this comes from</h2>
        <p className="mt-1 max-w-[60ch] text-[12.5px] leading-relaxed text-muted-foreground">
          Every page below is the publisher&apos;s own. Limits and policies change each cycle, so open the page before you rely on a number.
        </p>
        <ul className="mt-4 divide-y divide-border/60">
          {lesson.sources.map((s) => (
            <li key={s.url} className="py-2.5">
              <a
                href={s.url}
                target="_blank"
                rel="noopener noreferrer"
                className="group flex items-start justify-between gap-3"
              >
                <span className="min-w-0">
                  <span className="block text-[13.5px] font-semibold text-foreground group-hover:underline">{s.title}</span>
                  <span className="block text-[12px] text-muted-foreground">{s.publisher}</span>
                  <span className="mt-0.5 block text-[12.5px] leading-relaxed text-muted-foreground">{s.why}</span>
                </span>
                <ArrowSquareOut size={13} className="mt-1 shrink-0 text-muted-foreground" aria-hidden />
              </a>
            </li>
          ))}
        </ul>
      </section>

      <footer className="mt-10 flex flex-wrap items-center justify-between gap-4 border-t border-border pt-5">
        <button
          type="button"
          onClick={() => toggleDone(LETTER_PACKAGE, lesson.slug, !done)}
          aria-pressed={done}
          className={cn(
            "inline-flex items-center gap-2 rounded-lg border px-3.5 py-2 text-[13px] font-semibold transition-colors",
            done ? "border-foreground bg-foreground/[0.04] text-foreground" : "border-border text-muted-foreground hover:text-foreground",
          )}
        >
          <CheckCircle size={16} weight={done ? "fill" : "regular"} aria-hidden />
          {done ? "Lesson done" : "Mark lesson done"}
        </button>

        <div className="flex items-center gap-3">
          {prev && (
            <Link
              href={`/admission/applications/letter/${prev.slug}`}
              className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-2 text-[13px] font-semibold text-muted-foreground hover:text-foreground"
            >
              <ArrowLeft size={14} aria-hidden /> Back
            </Link>
          )}
          {next && (
            <Link
              href={`/admission/applications/letter/${next.slug}`}
              className="btn-solid inline-flex items-center gap-2 px-5 text-sm font-bold"
            >
              Next: {next.title}
              <ArrowRight size={16} aria-hidden />
            </Link>
          )}
        </div>
      </footer>
    </article>
  );
}
