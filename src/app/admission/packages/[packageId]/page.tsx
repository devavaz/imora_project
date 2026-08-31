"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import Navbar from "@/components/Navbar";
import { PageShell, PAGE_DESCRIPTION_CLASS, PAGE_TITLE_CLASS } from "@/components/PageShell";
import { ArrowLeft, ArrowRight, CaretRight, CheckCircle, Clock, Lock, Play } from "@phosphor-icons/react";
import { findAdmissionPackage, isLessonPublished, packageAccent } from "@/data/admission/packages";
import { FlagChip } from "@/components/admission/country-flags";
import { useAdmissionProgress } from "@/lib/admission/lesson-notes";

function pick(v: string | string[] | undefined): string {
  return Array.isArray(v) ? v[0] ?? "" : v ?? "";
}

export default function PackageLessonsPage() {
  const params = useParams();
  const packageId = pick(params.packageId);
  const pkg = findAdmissionPackage(packageId);
  // Before the not-found return: hooks can't sit behind a conditional.
  const { isDone } = useAdmissionProgress();

  if (!pkg) {
    return (
      <div className="min-h-screen bg-background text-foreground">
        <Navbar />
        <PageShell as="main" className="pt-16 text-center">
          <p className="text-sm font-semibold text-foreground">Package not found</p>
          <Link href="/admission" className="mt-2 inline-block text-xs font-semibold text-brand-primary hover:underline">
            Back to Admission
          </Link>
        </PageShell>
      </div>
    );
  }

  const { title, tagline, icon: Icon, country, lessons } = pkg;
  const accent = packageAccent(pkg);
  const published = lessons.filter(isLessonPublished);
  const doneCount = published.filter((l) => isDone(pkg.slug, l.slug)).length;
  /** First unfinished lesson — the one that expands and reads "Start here". */
  const nextUpSlug = published.find((l) => !isDone(pkg.slug, l.slug))?.slug ?? null;

  return (
    <div className="min-h-screen bg-background text-foreground">
      <Navbar />

      <PageShell as="main">
        <Link
          href="/admission"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-muted-foreground transition-colors hover:text-foreground"
        >
          <ArrowLeft size={13} weight="bold" /> Admission
        </Link>

        {/* Header */}
        <div className="flex items-start gap-3.5">
          {country ? (
            /* Same chip, same tilt as the card it was opened from — the flag
               is what the reader clicked, so it has to still be here. */
            <FlagChip code={country} className="mt-1 h-[30px] w-[45px] shrink-0 rotate-[3.5deg]" />
          ) : (
            <span
              className="flex size-11 shrink-0 items-center justify-center rounded-xl"
              style={{ backgroundColor: `color-mix(in oklab, ${accent} 14%, transparent)`, color: accent }}
            >
              <Icon size={21} strokeWidth={2.25} />
            </span>
          )}
          <div className="min-w-0">
            <h1 className={PAGE_TITLE_CLASS}>{title}</h1>
            <p className={PAGE_DESCRIPTION_CLASS}>{tagline}</p>
          </div>
        </div>

        {/* Section heading */}
        <div className="flex items-center justify-between pt-1">
          <h2 className="text-base font-semibold tracking-tight text-foreground">Lessons</h2>
          <span
            className="rounded-full px-2 py-0.5 text-[9px] font-black uppercase tracking-wider"
            style={{ backgroundColor: `color-mix(in oklab, ${accent} 12%, transparent)`, color: accent }}
          >
            {published.length === 0
              ? "Coming soon"
              : `${doneCount} of ${published.length} done`}
          </span>
        </div>

        {/* Lessons path — mirrors the course lesson timeline: a connecting
            line behind each node. Published lessons open the lesson shell;
            the rest stay inert until their body is written. The first
            unfinished lesson expands to preview its summary. */}
        <div className="relative">
          <span aria-hidden className="pointer-events-none absolute left-7 top-5 bottom-5 w-px bg-border" />

          <div>
            {lessons.map((lesson) => {
              const open = isLessonPublished(lesson);
              const done = open && isDone(pkg.slug, lesson.slug);
              const expanded = lesson.slug === nextUpSlug;
              const highlight = expanded || done;

              const inner = (
                <>
                  <span
                    className={`relative z-10 flex h-10 w-10 shrink-0 items-center justify-center rounded-full border-2 transition-colors ${
                      highlight ? "" : "bg-background text-muted-foreground/60 border-border"
                    }`}
                    style={
                      highlight
                        ? { backgroundColor: `color-mix(in oklab, ${accent} 14%, transparent)`, color: accent, borderColor: "currentColor" }
                        : undefined
                    }
                  >
                    {done ? (
                      <CheckCircle size={16} weight="fill" />
                    ) : expanded ? (
                      <Play size={13} weight="fill" />
                    ) : open ? (
                      <CaretRight size={14} weight="bold" />
                    ) : (
                      <Lock size={13} weight="bold" />
                    )}
                  </span>

                  <div className="min-w-0 flex-1 pt-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <h4 className="text-sm font-semibold tracking-tight text-foreground">{lesson.title}</h4>
                      {expanded && (
                        <span
                          className="shrink-0 rounded-full px-2 py-0.5 text-[9px] font-black uppercase tracking-wider"
                          style={{ backgroundColor: `color-mix(in oklab, ${accent} 12%, transparent)`, color: accent }}
                        >
                          Start here
                        </span>
                      )}
                      {!open && (
                        <span className="shrink-0 rounded-full bg-surface px-2 py-0.5 text-[9px] font-black uppercase tracking-wider text-muted-foreground">
                          Coming soon
                        </span>
                      )}
                    </div>
                    {expanded ? (
                      <p className="mt-1 max-w-md text-xs leading-relaxed text-muted-foreground/80">{lesson.summary}</p>
                    ) : (
                      <p className="mt-0.5 truncate text-xs text-muted-foreground/60 max-sm:hidden">{lesson.summary}</p>
                    )}
                  </div>

                  <span className="inline-flex shrink-0 items-center gap-1 self-start rounded-md border border-border px-2 py-0.5 font-mono text-[10px] font-semibold text-muted-foreground max-sm:hidden">
                    <Clock size={10} weight="duotone" />
                    {lesson.minutes}m
                  </span>
                </>
              );

              return open ? (
                <Link
                  key={lesson.slug}
                  href={`/admission/packages/${pkg.slug}/${lesson.slug}`}
                  className="relative flex items-start gap-3.5 rounded-lg px-2 py-2.5 transition-colors hover:bg-surface"
                >
                  {inner}
                </Link>
              ) : (
                <div key={lesson.slug} className="relative flex items-start gap-3.5 rounded-lg px-2 py-2.5 opacity-60">
                  {inner}
                </div>
              );
            })}
          </div>
        </div>

        {/* CTA */}
        <div
          className="flex flex-wrap items-center justify-between gap-3 rounded-xl border px-5 py-4"
          style={{ borderColor: `color-mix(in oklab, ${accent} 25%, var(--color-border))`, backgroundColor: `color-mix(in oklab, ${accent} 6%, transparent)` }}
        >
          <div>
            <p className="text-sm font-bold text-foreground">Want this package?</p>
            <p className="mt-0.5 text-xs text-muted-foreground">
              The lessons are free to read — enrolling adds {pkg.mentorRole.toLowerCase()}, feedback on your work, and 1-on-1 sessions.
            </p>
          </div>
          <Link
            href="/pricing"
            className="inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-xs font-bold text-white transition-transform hover:scale-[1.02]"
            style={{ backgroundColor: accent }}
          >
            Get in touch
            <ArrowRight size={13} weight="bold" />
          </Link>
        </div>
      </PageShell>
    </div>
  );
}
