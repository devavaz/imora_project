"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { ArrowLeft, ArrowRight, Check, CheckCircle2, Clock } from "lucide-react";

import Navbar from "@/components/Navbar";
import { PageShell } from "@/components/PageShell";
import { LessonChrome, type LessonSegment } from "@/components/lesson/LessonChrome";
import { LessonBody } from "@/components/admission/LessonBody";
import { LessonNotes } from "@/components/admission/LessonNotes";
import { LessonVideo } from "@/components/admission/LessonVideo";
import { findAdmissionLesson, isLessonPublished } from "@/data/admission/packages";
import { useAdmissionProgress } from "@/lib/admission/lesson-notes";

function pick(v: string | string[] | undefined): string {
  return Array.isArray(v) ? v[0] ?? "" : v ?? "";
}

/**
 * Lesson shell for admission packages: watch, read, take notes.
 *
 * Uses the same `LessonChrome` as course lessons — sticky header, segment bar,
 * 720px column — so the two learning surfaces read as one product. Unwritten
 * lessons stay inert segments rather than dead links.
 */
export default function AdmissionLessonPage() {
  const params = useParams();
  const packageId = pick(params.packageId);
  const lessonSlug = pick(params.lessonSlug);

  const found = findAdmissionLesson(packageId, lessonSlug);
  const { isDone, toggleDone } = useAdmissionProgress();

  if (!found || !isLessonPublished(found.lesson)) {
    return (
      <div className="min-h-screen bg-background text-foreground">
        <Navbar />
        <PageShell as="main" className="pt-16 text-center">
          <p className="text-sm font-semibold text-foreground">
            {found ? "This lesson isn't published yet" : "Lesson not found"}
          </p>
          <Link
            href={found ? `/admission/packages/${packageId}` : "/admission"}
            className="mt-2 inline-block text-xs font-semibold text-brand-primary hover:underline"
          >
            {found ? "Back to the package" : "Back to Admission"}
          </Link>
        </PageShell>
      </div>
    );
  }

  const { pkg, lesson, index, prev, next } = found;
  const { accent, lessons } = pkg;
  const packagePath = `/admission/packages/${pkg.slug}`;
  const done = isDone(pkg.slug, lesson.slug);
  const isLast = !next;

  const segments: LessonSegment[] = lessons.map((seg) => ({
    href: isLessonPublished(seg) ? `${packagePath}/${seg.slug}` : null,
    label: isLessonPublished(seg) ? seg.title : `${seg.title} — coming soon`,
    state:
      seg.slug === lesson.slug
        ? "current"
        : isDone(pkg.slug, seg.slug)
          ? "done"
          : "todo",
  }));

  return (
    <LessonChrome
      closeHref={packagePath}
      prevHref={prev ? `${packagePath}/${prev.slug}` : null}
      nextHref={next ? `${packagePath}/${next.slug}` : null}
      segments={segments}
      barColor={accent}
      headerRight={
        <span className="flex flex-none items-center gap-1 rounded-full border border-border px-2.5 py-1 font-mono text-[11px] font-semibold text-muted-foreground">
          <Clock size={12} strokeWidth={2.25} aria-hidden />
          {lesson.minutes}m
        </span>
      }
      eyebrow={
        <>
          <span className="text-[11px] font-black uppercase tracking-wider" style={{ color: accent }}>
            {pkg.title}
          </span>
          <span className="text-[11px] font-medium text-muted">
            · Lesson {index + 1} of {lessons.length} · {lesson.minutes} min
          </span>
          {done && (
            <span className="inline-flex items-center gap-1 text-[11px] font-bold text-brand-primary">
              <CheckCircle2 size={12} strokeWidth={2.5} aria-hidden /> Completed
            </span>
          )}
        </>
      }
      title={lesson.title}
      belowArticle={
        <LessonNotes
          packageSlug={pkg.slug}
          lessonSlug={lesson.slug}
          accent={accent}
          className="mt-8"
        />
      }
      footer={
        <>
          {prev ? (
            <Link
              href={`${packagePath}/${prev.slug}`}
              className="flex items-center gap-2 rounded-lg px-4 py-2.5 text-sm font-semibold text-muted transition-all hover:bg-surface hover:text-foreground"
            >
              <ArrowLeft size={14} strokeWidth={2.5} className="opacity-60" />
              Previous
            </Link>
          ) : (
            <div />
          )}

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => toggleDone(pkg.slug, lesson.slug, !done)}
              aria-pressed={done}
              className="flex items-center gap-2 rounded-lg border px-4 py-2.5 text-sm font-bold transition-all active:scale-[0.98]"
              style={
                done
                  ? {
                      borderColor: `color-mix(in oklab, ${accent} 35%, var(--color-border))`,
                      backgroundColor: `color-mix(in oklab, ${accent} 10%, transparent)`,
                      color: accent,
                    }
                  : { borderColor: "var(--color-border)" }
              }
            >
              {done ? <CheckCircle2 size={16} strokeWidth={2.5} /> : <Check size={16} strokeWidth={2.5} />}
              {done ? "Completed" : "Mark complete"}
            </button>

            {!isLast && (
              <Link
                href={`${packagePath}/${next.slug}`}
                className="flex items-center gap-2 rounded-lg px-5 py-2.5 text-sm font-bold text-white transition-all hover:brightness-105 active:scale-[0.98]"
                style={{ backgroundColor: accent }}
              >
                Next lesson
                <ArrowRight size={14} strokeWidth={2.5} />
              </Link>
            )}
          </div>
        </>
      }
    >
      <div className="space-y-6">
        <LessonVideo video={lesson.video} title={lesson.title} accent={accent} />
        <LessonBody blocks={lesson.body ?? []} accent={accent} />
      </div>
    </LessonChrome>
  );
}
