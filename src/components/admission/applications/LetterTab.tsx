"use client";

import Link from "next/link";
import { ArrowRight, BookOpen, Check, Clock, Play, PencilSimpleLine } from "@phosphor-icons/react";

import { CourseBookCard } from "@/app/courses/[skill]/course-book-card";
import { COUNTRY_META, FlagChip } from "@/components/admission/country-flags";
import { FOCUS_RING } from "@/components/admission/universities-shared";
import { formatDeadline } from "@/components/admission/UniversityList";
import type { Application } from "@/lib/admission/applications";
import { LETTER_LESSONS, LETTER_MINUTES } from "@/data/admission/essay";
import { LETTER_PACKAGE } from "@/components/admission/essay/lesson/LessonView";
import { useAdmissionProgress } from "@/lib/admission/lesson-notes";
import type { CurriculumCourse } from "@/lib/curriculum-core";
import type { UniRow } from "@/lib/admission/university-row";

type Pair = { uni: UniRow; app: Application };

/**
 * The Motivation letter tab: a short course on writing one, laid out the way
 * `/courses` lays out a book — cover on the left, the lesson path beside it —
 * and, under it, the student's own letters, one per university.
 *
 * The cover is the writing series' existing plate, drawn by the same card the
 * courses shelf uses, so the two read as one family. The lessons are nine,
 * each with its own page (`/admission/applications/letter/<slug>`).
 * Completion is the same per-device store the country packages use. Under it,
 * the letters list is the door to the editor.
 */

/* The card reads its plate and its type treatment by slug. This is the writing
   series' plate, borrowed for a course that has no cover of its own yet. */
const COVER_SLUG = "academic-writing-blueprint";

const COURSE: CurriculumCourse = {
  slug: COVER_SLUG,
  title: "Motivation Letter",
  blurb: "Nine short lessons built from what universities and scholarship panels publish: real limits, real samples, exercises you do, and a mentor at the end.",
  lessons: [],
};

export function LetterTab({ pairs }: { pairs: Pair[] }) {
  const { isDone } = useAdmissionProgress();
  const doneCount = LETTER_LESSONS.filter((l) => isDone(LETTER_PACKAGE, l.slug)).length;
  const current = LETTER_LESSONS.findIndex((l) => !isDone(LETTER_PACKAGE, l.slug));

  return (
    <div className="space-y-10">
      <section aria-label="How to write a motivation letter" className="grid gap-8 md:grid-cols-[210px_minmax(0,1fr)]">
        <div className="mx-auto w-[190px] md:mx-0 md:w-full">
          <CourseBookCard
            skillKey="writing"
            course={COURSE}
            SkillIcon={PencilSimpleLine}
            href="#your-letters"
            index={0}
            gridIndex={0}
            total={LETTER_LESSONS.length}
            done={doneCount}
            locked={false}
            isFree
            hideCaption
          />
        </div>

        <div className="min-w-0">
          <h2 className="text-xl font-semibold tracking-tight text-foreground">How to write it</h2>
          <p className="mt-1 max-w-xl text-[13px] leading-relaxed text-muted-foreground">{COURSE.blurb}</p>
          <div className="mt-2.5 flex flex-wrap items-center gap-x-2 gap-y-1 font-mono text-[11px] text-muted-foreground/70">
            <span className="inline-flex items-center gap-1">
              <BookOpen size={11} weight="duotone" />
              {LETTER_LESSONS.length} lessons
            </span>
            <span aria-hidden className="text-muted-foreground/30">·</span>
            <span className="inline-flex items-center gap-1">
              <Clock size={11} weight="duotone" />
              {LETTER_MINUTES} min
            </span>
          </div>

          {/* The lesson path, in the courses page's own shape: a line behind
              the nodes, one row per lesson. */}
          <div className="relative mt-5">
            <span aria-hidden className="pointer-events-none absolute left-[27px] top-5 bottom-5 w-px bg-border" />
            <ol>
              {LETTER_LESSONS.map((lesson, i) => {
                const done = isDone(LETTER_PACKAGE, lesson.slug);
                const isCurrent = i === current;
                return (
                  <li key={lesson.slug}>
                    <Link
                      href={`/admission/applications/letter/${lesson.slug}`}
                      className={`group relative flex items-start gap-3.5 rounded-lg px-2 py-2.5 transition-colors hover:bg-secondary/30 ${FOCUS_RING}`}
                    >
                      <span
                        className={`relative z-10 flex size-10 shrink-0 items-center justify-center rounded-full border-2 transition-colors ${
                          done
                            ? "border-transparent bg-foreground text-background"
                            : isCurrent
                              ? "border-foreground bg-background text-foreground"
                              : "border-border bg-background text-muted-foreground/60 group-hover:border-muted-foreground/40"
                        }`}
                      >
                        {done ? (
                          <Check size={16} weight="bold" aria-hidden />
                        ) : isCurrent ? (
                          <Play size={13} weight="fill" aria-hidden />
                        ) : (
                          <span className="text-[12px] font-semibold tabular-nums">{i + 1}</span>
                        )}
                      </span>
                      <div className="min-w-0 flex-1 pt-1.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="truncate text-sm font-semibold tracking-tight text-foreground transition-colors group-hover:underline">
                            {lesson.title}
                          </h3>
                          {isCurrent && (
                            <span className="shrink-0 rounded-full bg-foreground px-2 py-0.5 text-[9px] font-black uppercase tracking-wider text-background">
                              {doneCount === 0 ? "Start here" : "Next"}
                            </span>
                          )}
                        </div>
                        <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground/75">{lesson.summary}</p>
                      </div>
                      <span className="inline-flex shrink-0 items-center gap-1 pt-1.5 font-mono text-[10px] font-semibold text-muted-foreground max-sm:hidden">
                        <Clock size={10} weight="duotone" />
                        {lesson.minutes}m
                        <ArrowRight
                          size={13}
                          weight="bold"
                          className="ml-1 transition-transform group-hover:translate-x-0.5"
                          aria-hidden
                        />
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ol>
          </div>
        </div>
      </section>

      <section id="your-letters" aria-label="Your letters" className="scroll-mt-6">
        <h2 className="text-base font-semibold tracking-tight text-foreground">Your letters</h2>
        <p className="mt-0.5 text-[12.5px] text-muted-foreground">One per university. Open one to write it.</p>

        {pairs.length === 0 ? (
          <p className="mt-4 rounded-2xl border border-border bg-surface/40 px-5 py-6 text-[13px] text-muted-foreground">
            Add a university to your shortlist and its letter will show up here.
          </p>
        ) : (
          <ul className="mt-4 divide-y divide-border/60 overflow-hidden rounded-2xl border border-border bg-card">
            {pairs.map(({ uni }) => (
              <li key={uni.id}>
                <Link
                  href={`/admission/applications/essay/${uni.id}`}
                  className={`flex items-center gap-3.5 px-5 py-3.5 transition-colors hover:bg-secondary/50 ${FOCUS_RING}`}
                >
                  <FlagChip code={uni.country} className="h-[17px] w-[26px] flex-none" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[14px] font-semibold text-foreground">{uni.name}</span>
                    <span className="block truncate text-[12px] text-muted-foreground">
                      {uni.city}, {COUNTRY_META[uni.country]?.name} · deadline {formatDeadline(uni.deadline)}
                    </span>
                  </span>
                  <span className="shrink-0 text-[12.5px] font-semibold text-foreground">Write</span>
                  <ArrowRight size={15} className="shrink-0 text-muted-foreground" aria-hidden />
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
