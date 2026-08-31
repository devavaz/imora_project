"use client";

import Link from "next/link";
import { useRef, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { CaretRight, Check, CheckCircle, Lightning, Sparkle } from "@phosphor-icons/react";

import Navbar from "@/components/Navbar";
import AnimatedNumber from "@/components/AnimatedNumber";
import { PageShell } from "@/components/PageShell";
import { LessonChrome, type LessonSegment } from "@/components/lesson/LessonChrome";
import LessonProvenance from "@/components/lesson/LessonProvenance";
import { LessonBody } from "@/components/admission/LessonBody";
import { LessonNotes } from "@/components/admission/LessonNotes";
import { LessonVideo } from "@/components/admission/LessonVideo";
import { findAdmissionLesson, isLessonPublished, packageAccent } from "@/data/admission/packages";
import { getAdmissionLessonSources } from "@/data/admission/sources";
import { useAdmissionProgress } from "@/lib/admission/lesson-notes";
import { useProfile } from "@/hooks/useProfile";
import { usePro } from "@/hooks/usePro";
import { ProExamGate } from "@/components/ProExamGate";
import { isFreeAdmissionLesson } from "@/lib/pro/access";
import { playReward } from "@/lib/sound";

function pick(v: string | string[] | undefined): string {
  return Array.isArray(v) ? v[0] ?? "" : v ?? "";
}

/**
 * Lesson shell for admission packages: watch, read, take notes.
 *
 * Same `LessonChrome` player as course lessons (`variant="split"`) so the two
 * learning surfaces are one product — reading pane on the left, a working pane
 * on the right, one forward button in the footer. Courses put a knowledge check
 * in that right pane; packages have no quiz, so it holds the note pad.
 *
 * The header counters read XP and streak like courses do, but completing a
 * package lesson awards no XP: progress here is localStorage-only (see
 * `lib/admission/lesson-notes`) and there is no server surface to score it.
 * Unwritten lessons stay inert segments rather than dead links.
 */
export default function AdmissionLessonPage() {
  const params = useParams();
  const packageId = pick(params.packageId);
  const lessonSlug = pick(params.lessonSlug);

  const router = useRouter();
  const found = findAdmissionLesson(packageId, lessonSlug);
  const { isDone, toggleDone } = useAdmissionProgress();
  const { data: profile } = useProfile();
  const { hasAdmission } = usePro();
  const [completing, setCompleting] = useState(false);
  const navigated = useRef(false);

  if (!found || !isLessonPublished(found.lesson)) {
    return (
      <div className="min-h-screen bg-background text-foreground">
        <Navbar />
        <PageShell as="main" className="pt-16 text-center">
          <p className="text-sm font-semibold text-foreground">
            {found ? "Bu dars hali chop etilmagan" : "Dars topilmadi"}
          </p>
          <Link
            href={found ? `/admission/packages/${packageId}` : "/admission"}
            className="mt-2 inline-block text-xs font-semibold text-brand-primary hover:underline"
          >
            {found ? "Paketga qaytish" : "Admission bo’limiga qaytish"}
          </Link>
        </PageShell>
      </div>
    );
  }

  const { pkg, lesson, index, prev, next } = found;
  const { lessons } = pkg;
  const accent = packageAccent(pkg);
  const packagePath = `/admission/packages/${pkg.slug}`;
  const done = isDone(pkg.slug, lesson.slug);
  const sources = getAdmissionLessonSources(pkg.slug, lesson.slug);
  const isLast = !next;
  const streak = profile?.streak || 0;
  const xp = profile?.xp || 0;
  const isFree = isFreeAdmissionLesson(pkg.slug, index);
  const prevIndex = prev ? pkg.lessons.findIndex((l) => l.slug === prev.slug) : -1;
  const nextIndex = next ? pkg.lessons.findIndex((l) => l.slug === next.slug) : -1;
  const prevOpen = Boolean(prev) && (hasAdmission || isFreeAdmissionLesson(pkg.slug, prevIndex));
  const nextOpen = Boolean(next) && (hasAdmission || isFreeAdmissionLesson(pkg.slug, nextIndex));

  const goNext = () => {
    if (navigated.current) return;
    navigated.current = true;
    router.push(nextOpen && next ? `${packagePath}/${next.slug}` : packagePath);
  };

  const complete = () => {
    if (completing) return;
    setCompleting(true);

    if (done) {
      goNext();
      return;
    }

    playReward();
    toggleDone(pkg.slug, lesson.slug, true);
    // Let the tick land before the route changes.
    window.setTimeout(goNext, 280);
  };

  const segments: LessonSegment[] = lessons.map((seg, i) => {
    const published = isLessonPublished(seg);
    const reachable = published && (hasAdmission || isFreeAdmissionLesson(pkg.slug, i));
    return {
      href: reachable ? `${packagePath}/${seg.slug}` : null,
      label: published ? seg.title : `${seg.title} — tez orada`,
      state:
        seg.slug === lesson.slug
          ? "current"
          : isDone(pkg.slug, seg.slug)
            ? "done"
            : "todo",
    };
  });

  return (
    <ProExamGate
      isFreeContent={isFree}
      allowed={isFree || hasAdmission}
      skillLabel="course"
    >
    <LessonChrome
      variant="split"
      closeHref={packagePath}
      prevHref={prevOpen && prev ? `${packagePath}/${prev.slug}` : null}
      nextHref={nextOpen && next ? `${packagePath}/${next.slug}` : null}
      segments={segments}
      barColor={accent}
      asideLabel="Qaydlar"
      headerRight={
        /* Counters, not chips — the player header carries one accent (the
           track), so pills would fight it for attention. */
        <div className="flex flex-none items-center gap-3 max-sm:gap-2">
          <div className="flex items-center gap-1" title={`${xp} XP`}>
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
          <span className="text-[11px] font-black uppercase tracking-wider" style={{ color: accent }}>
            {pkg.title}
          </span>
          <span className="text-[11px] font-medium text-muted">
            · {index + 1}-dars, jami {lessons.length} ta · {lesson.minutes} daqiqalik o&apos;qish
          </span>
          {/* Same slot as a course lesson's provenance button. These lessons
              teach figures that expire — fees, visa rules, scholarship counts —
              so the register each one came from has to be one tap away. */}
          {sources.length > 0 && (
            <LessonProvenance sources={sources} lang="uz" variant="official" />
          )}
        </>
      }
      title={lesson.title}
      aside={
        <LessonNotes packageSlug={pkg.slug} lessonSlug={lesson.slug} accent={accent} />
      }
      footer={
        <button
          type="button"
          onClick={complete}
          disabled={completing}
          data-click-sound={done ? undefined : "off"}
          className={`flex items-center gap-2 rounded-lg px-6 py-3 text-sm font-bold transition-all active:scale-[0.98] ${
            completing ? "cursor-not-allowed bg-border/60 text-muted shadow-none" : "hover:brightness-105"
          }`}
          /* Colour comes from the package accent, so it is inline rather than a
             utility — otherwise the disabled `text-muted` and a `text-white`
             class would collide on source order. */
          style={
            completing
              ? undefined
              : done
                ? {
                    backgroundColor: `color-mix(in oklab, ${accent} 12%, transparent)`,
                    color: accent,
                    boxShadow: `inset 0 0 0 1px color-mix(in oklab, ${accent} 25%, transparent)`,
                  }
                : { backgroundColor: accent, color: "#fff" }
          }
        >
          {done ? <CheckCircle size={18} weight="fill" /> : <Check size={18} weight="bold" />}
          {isLast ? (done ? "Yakunlash" : "Tugatish va yakunlash") : "Tugatish va davom etish"}
          {!isLast && <CaretRight size={14} weight="bold" />}
        </button>
      }
    >
      <div className="space-y-6">
        <LessonVideo video={lesson.video} title={lesson.title} accent={accent} />
        <LessonBody blocks={lesson.body ?? []} accent={accent} />
      </div>
    </LessonChrome>
    </ProExamGate>
  );
}
