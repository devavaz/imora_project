"use client";

// The course's own bibliography — "why should you believe this course?"
//
// The lesson modal (`LessonProvenance`) answers that question once the reader
// is already inside a lesson. This answers it a beat earlier, where it decides
// something: a reader looking at a list of fifteen lessons is deciding whether
// the course is worth fifteen sittings, and on whose authority.
//
// It serves an admission package's curriculum page on the same argument. That
// page is the same shape, and the question there is sharper: a package is paid,
// so the reader is weighing a hundred official registers before they have
// bought anything, and the evidence has to be visible from outside the gate.
//
// The trigger is the strip itself, and the strip carries **counted facts, not
// adjectives** — "15/15 lessons name their sources", "3 cited works". Every
// value on it is derived from the citation lists, so there is nothing on the
// page to take on faith: opening it shows the works themselves. A course with
// no dossier renders no strip at all rather than an empty claim.
//
// The method and the limits inside are the same words `LessonProvenance`
// shows, read from `provenance-copy.ts` — a reader who opens both must not
// find two different promises.

import Link from "next/link";
import { useState } from "react";
import { Dialog } from "@base-ui/react/dialog";
import { BookOpen, CaretRight, ShieldCheck, X } from "@phosphor-icons/react";
import { citationLead, type Bibliography } from "@/lib/courses/bibliography";
import { COPY, type CourseVariant, type Lang } from "./provenance-copy";

/** How many lesson links an entry lists before it collapses to a count. */
const LESSON_CHIP_CAP = 4;

/**
 * How many works print before the list offers to open the rest.
 *
 * A course dossier runs from three works to a hundred and sixty. The count is
 * stated on the button, so nothing is hidden — only folded.
 */
const ENTRY_CAP = 12;

interface Lesson {
  slug: string;
  title: string;
}

interface CourseSourcesProps {
  lessons: Lesson[];
  /** Built once by the page, so the strip and the list cannot disagree. */
  bibliography: Bibliography;
  /** Where a lesson slug hangs, for the "cited by" links. */
  coursePath: string;
  lang?: Lang;
  variant?: CourseVariant;
}

/**
 * A per-lesson count, for the lesson row.
 *
 * It is a plain label rather than a control: in most courses every lesson
 * carries the same three works, so fifteen expandable panels would be the same
 * list fifteen times. The row states how many works stand behind the lesson;
 * the modal names them, and says which lessons each one backs.
 */
export function LessonSourceCount({
  count,
  lang = "en",
}: {
  count: number;
  lang?: Lang;
}) {
  if (count === 0) return null;
  return (
    <span
      className="inline-flex items-center gap-1 rounded-md border border-emerald-600/25 bg-emerald-500/[0.08] px-2 py-0.5 font-mono text-[10px] font-semibold text-emerald-700 dark:text-emerald-400"
      title={lang === "uz" ? "Shu darsning manbalari" : "Sources behind this lesson"}
    >
      <BookOpen size={10} weight="bold" />
      {count}
    </span>
  );
}

export default function CourseSources({
  lessons,
  bibliography: bib,
  coursePath,
  lang = "en",
  variant = "research",
}: CourseSourcesProps) {
  const copy = COPY[variant][lang];
  const t = copy.course;
  const [expanded, setExpanded] = useState(false);

  // No dossier, no strip. A "Sources" affordance over an empty list is a
  // stronger claim than saying nothing, and a false one. It is also what an
  // admission package whose citation file is not written yet renders.
  if (!t || bib.entries.length === 0) return null;

  const titleOf = new Map(lessons.map((l) => [l.slug, l.title]));
  const capped = !expanded && bib.entries.length > ENTRY_CAP;
  const visible = capped ? bib.entries.slice(0, ENTRY_CAP) : bib.entries;

  const facts = [
    t.facts.lessons(bib.sourcedLessons, bib.totalLessons),
    t.facts.works(bib.entries.length),
    t.facts.check,
  ];

  return (
    <Dialog.Root>
      {/* The strip is the trigger. It states the three counts on the page, so a
          reader who never opens it has still been told something checkable. */}
      <Dialog.Trigger className="group flex w-full items-center gap-3 rounded-xl border border-emerald-600/20 bg-emerald-500/[0.06] px-3.5 py-2.5 text-left transition-colors hover:bg-emerald-500/[0.1] max-sm:items-start">
        <ShieldCheck
          size={17}
          weight="fill"
          className="flex-none text-emerald-600 dark:text-emerald-400 max-sm:mt-0.5"
        />
        <ul className="flex min-w-0 flex-1 flex-wrap items-center gap-x-2 gap-y-1">
          {facts.map((fact, i) => (
            <li key={fact} className="flex items-center gap-2">
              {i > 0 && (
                <span aria-hidden className="h-1 w-1 rounded-full bg-emerald-600/40" />
              )}
              <span className="text-xs font-semibold text-emerald-900 dark:text-emerald-200">
                {fact}
              </span>
            </li>
          ))}
        </ul>
        <span className="flex flex-none items-center gap-0.5 text-xs font-bold text-emerald-700 dark:text-emerald-400 max-sm:hidden">
          {t.head}
          <CaretRight
            size={12}
            weight="bold"
            className="transition-transform group-hover:translate-x-0.5"
          />
        </span>
      </Dialog.Trigger>

      <Dialog.Portal>
        <Dialog.Backdrop className="fixed inset-0 z-[100] bg-black/45 backdrop-blur-md duration-300 animate-in fade-in" />
        <Dialog.Popup className="fixed left-1/2 top-1/2 z-[110] flex max-h-[90vh] w-[calc(100%-2rem)] max-w-2xl -translate-x-1/2 -translate-y-1/2 flex-col overflow-hidden rounded-3xl bg-background shadow-2xl outline-none duration-300 animate-in fade-in zoom-in-95 max-md:rounded-2xl">
          <Dialog.Close className="absolute right-4 top-4 z-20 flex h-8 w-8 items-center justify-center rounded-full bg-background text-muted ring-1 ring-black/[0.05] transition-colors hover:text-foreground">
            <X size={15} weight="bold" />
          </Dialog.Close>

          <div className="overflow-y-auto p-6 max-md:p-4">
            <div className="flex items-center gap-2 text-emerald-600 dark:text-emerald-400">
              <ShieldCheck size={18} weight="fill" />
              <span className="text-[11px] font-black uppercase tracking-wider">
                {copy.button}
              </span>
            </div>
            <Dialog.Title className="mt-2 text-xl font-semibold tracking-tight text-foreground">
              {t.how}
            </Dialog.Title>
            <Dialog.Description className="mt-2 text-sm leading-relaxed text-muted">
              {copy.intro}
            </Dialog.Description>

            {/* The works first. They are what the strip promised, and a reader
                who opened this to check a claim should not have to scroll past
                five paragraphs of method to reach the evidence. */}
            <h3 className="mt-6 flex items-center gap-1.5 text-[11px] font-black uppercase tracking-wider text-muted">
              <BookOpen size={13} weight="bold" />
              {t.head}
              <span className="ml-auto font-mono tabular-nums text-muted/70">
                {bib.entries.length}
              </span>
            </h3>
            <p className="mt-2 text-sm leading-relaxed text-muted">
              {t.note}
              {/* Said once, at the top, when it is true of every entry.
                  Repeating "All 15 lessons" on each of three works is noise,
                  and noise is what a reader skims past — including the part
                  that mattered. */}
              {bib.uniform ? ` ${t.usedInAll(bib.totalLessons)}.` : null}
            </p>

            <ol className="mt-3 space-y-3">
              {visible.map((entry, i) => {
                const cited = entry.lessons;
                const shown = cited.slice(0, LESSON_CHIP_CAP);
                return (
                  <li
                    key={`${entry.authors}-${entry.year}-${i}`}
                    className="border-l-2 border-border pl-3"
                  >
                    <p className="text-sm leading-relaxed text-foreground">
                      {/* A dossier sometimes cites a work by author and year
                          with no title. That is still a checkable reference, so
                          it renders short rather than being hidden. */}
                      <span className="font-semibold">{citationLead(entry)}</span>
                      {entry.title ? <span className="italic"> {entry.title}</span> : null}
                      {entry.venue ? <span className="text-muted">. {entry.venue}</span> : null}
                    </p>
                    {/* Only the admission packages set `url`, and there it is
                        the point: the reader opens the register and checks
                        whether the figure has expired. */}
                    {entry.url ? (
                      <a
                        href={entry.url}
                        target="_blank"
                        rel="noopener noreferrer nofollow"
                        className="mt-0.5 block break-all text-[12px] font-medium text-emerald-700 hover:underline dark:text-emerald-400"
                      >
                        {entry.url.replace(/^https?:\/\//, "").replace(/\/$/, "")}
                      </a>
                    ) : null}

                    {!bib.uniform && (
                      <p className="mt-1 flex flex-wrap items-center gap-1.5">
                        <span className="text-[10px] font-bold uppercase tracking-wider text-muted/70">
                          {t.usedIn}
                        </span>
                        {shown.map((slug) => (
                          <Link
                            key={slug}
                            href={`${coursePath}/${slug}`}
                            className="max-w-[13rem] truncate rounded-md bg-secondary px-1.5 py-0.5 text-[11px] font-medium text-muted transition-colors hover:text-foreground"
                          >
                            {titleOf.get(slug) ?? slug}
                          </Link>
                        ))}
                        {cited.length > shown.length && (
                          <span className="text-[11px] font-medium text-muted/70">
                            +{cited.length - shown.length}
                          </span>
                        )}
                      </p>
                    )}
                  </li>
                );
              })}
            </ol>

            {capped && (
              <button
                type="button"
                onClick={() => setExpanded(true)}
                className="mt-3 w-full rounded-lg border border-border bg-secondary/30 px-3 py-2 text-xs font-semibold text-muted transition-colors hover:bg-secondary/60 hover:text-foreground"
              >
                {t.showAll(bib.entries.length)}
              </button>
            )}

            <h3 className="mt-6 text-[11px] font-black uppercase tracking-wider text-muted">
              {copy.how}
            </h3>
            <ol className="mt-3 space-y-3">
              {copy.steps.map((step, i) => (
                <li key={step.head} className="flex gap-3">
                  <span className="mt-0.5 flex h-5 w-5 flex-none items-center justify-center rounded-full bg-emerald-500/10 text-[11px] font-black tabular-nums text-emerald-700 dark:text-emerald-400">
                    {i + 1}
                  </span>
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-foreground">{step.head}</p>
                    <p className="mt-0.5 text-sm leading-relaxed text-muted">{step.body}</p>
                  </div>
                </li>
              ))}
            </ol>

            {copy.limitsHead && copy.limits?.length ? (
              <>
                <h3 className="mt-6 text-[11px] font-black uppercase tracking-wider text-muted">
                  {copy.limitsHead}
                </h3>
                <ul className="mt-3 space-y-2 rounded-2xl bg-amber-500/[0.07] p-4 ring-1 ring-amber-600/15">
                  {copy.limits.map((line) => (
                    <li key={line} className="flex gap-2 text-sm leading-relaxed text-foreground/90">
                      <span
                        aria-hidden
                        className="mt-[7px] h-1.5 w-1.5 flex-none rounded-full bg-amber-500"
                      />
                      {line}
                    </li>
                  ))}
                </ul>
              </>
            ) : null}
          </div>
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
