"use client";

import Link from "next/link";
import { useRef, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { CaretRight, Check, CheckCircle, Flame, Star } from "@phosphor-icons/react";

import Navbar from "@/components/Navbar";
import AnimatedNumber from "@/components/AnimatedNumber";
import { PageShell } from "@/components/PageShell";
import { LessonChrome, type LessonSegment } from "@/components/lesson/LessonChrome";
import LessonProvenance from "@/components/lesson/LessonProvenance";
import { LessonBody } from "@/components/admission/LessonBody";
import { LessonNotes } from "@/components/admission/LessonNotes";
import { LessonSteps } from "@/components/admission/LessonSteps";
import { LessonVideo } from "@/components/admission/LessonVideo";
import {
  findAdmissionLesson,
  isLessonPublished,
  packageAccent,
  type AdmissionLessonBlock,
} from "@/data/admission/packages";
import type { LessonSource } from "@/data/courses/sources";
import { useAdmissionProgress } from "@/lib/admission/lesson-notes";
import { packageLessonKey } from "@/lib/lessons/keys";
import { useLessonXp } from "@/lib/lessons/progress-client";
import { useProfile } from "@/hooks/useProfile";
import { usePro } from "@/hooks/usePro";
import { ProExamGate } from "@/components/ProExamGate";
import { isFreeAdmissionLesson } from "@/lib/pro/access";
import { playReward } from "@/lib/sound";

function pick(v: string | string[] | undefined): string {
  return Array.isArray(v) ? v[0] ?? "" : v ?? "";
}

/**
 * Lesson shell for admission packages: watch, read, tick off the steps, take
 * notes.
 *
 * Same `LessonChrome` player as course lessons (`variant="split"`) so the two
 * learning surfaces are one product — reading pane on the left, a working pane
 * on the right, one forward button in the footer. Courses put a knowledge check
 * in that right pane; a package's equivalent is its own action items, so the
 * pane holds this lesson's steps with the note pad beneath them.
 *
 * Completing a package lesson pays the same XP as a course lesson, through the
 * same server ledger (`lib/lessons/award`) — the header counters are live, not
 * decoration. The localStorage map in `lib/admission/lesson-notes` stays as the
 * instant, works-signed-out tick; the server map is what the XP is guarded by,
 * so clearing storage re-ticks the lesson but never re-pays it.
 * Unwritten lessons stay inert segments rather than dead links.
 */
export function LessonClient({
  blocks,
  sources,
}: {
  blocks: AdmissionLessonBlock[];
  /** Resolved by the server page — see the note there. */
  sources: LessonSource[];
}) {
  const params = useParams();
  const packageId = pick(params.packageId);
  const lessonSlug = pick(params.lessonSlug);

  const router = useRouter();
  const found = findAdmissionLesson(packageId, lessonSlug);
  const { isDone, toggleDone } = useAdmissionProgress();
  const { isDone: isPaidFor, complete } = useLessonXp();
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
  const lessonKeyForXp = packageLessonKey(pkg.slug, lesson.slug);
  // Either store counts as finished: the device's own tick, or the server's —
  // which is the one that survives a new phone.
  const done = isDone(pkg.slug, lesson.slug) || isPaidFor(lessonKeyForXp);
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

  const finish = (source: HTMLElement) => {
    if (completing) return;
    setCompleting(true);

    if (done) {
      goNext();
      return;
    }

    playReward();
    toggleDone(pkg.slug, lesson.slug, true);
    // The badge flies from the button the learner just pressed into the XP
    // counter in the header; `onDone` runs once it has landed.
    complete(
      {
        kind: "package",
        key: lessonKeyForXp,
        ids: { packageId: pkg.slug, lessonSlug: lesson.slug },
      },
      { source, label: lesson.title, onDone: () => window.setTimeout(goNext, 120) },
    );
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
          : isDone(pkg.slug, seg.slug) || isPaidFor(packageLessonKey(pkg.slug, seg.slug))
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
      asideLabel="Qadamlar"
      headerRight={
        /* Counters, not chips — the player header carries one accent (the
           track), so pills would fight it for attention. */
        <div className="flex flex-none items-center gap-3 max-sm:gap-2">
          <div id="xp-pill" className="flex items-center gap-1" title={`${xp} XP`}>
            <Star size={18} weight="fill" className="text-amber-500" />
            <AnimatedNumber value={xp} className="text-sm font-bold tabular-nums text-muted" />
          </div>
          <div className="flex items-center gap-1" title={`${streak}-day streak`}>
            <Flame size={18} weight="fill" className="text-orange-500" />
            {streak > 0 && (
              <span className="text-sm font-bold tabular-nums text-muted">{streak}</span>
            )}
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
        /* The working pane, in the order the reader needs it: the lesson's
           steps first — they are this surface's answer to a course lesson's
           knowledge check — and the free-text pad under them for what a
           checklist cannot hold. It used to be the pad alone. */
        <div className="space-y-3">
          <LessonSteps
            blocks={blocks}
            packageSlug={pkg.slug}
            lessonSlug={lesson.slug}
            accent={accent}
          />
          <LessonNotes packageSlug={pkg.slug} lessonSlug={lesson.slug} accent={accent} />
        </div>
      }
      footer={
        <button
          type="button"
          onClick={(e) => finish(e.currentTarget)}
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
        <LessonBody
          blocks={blocks}
          accent={accent}
          packageSlug={pkg.slug}
          lessonSlug={lesson.slug}
        />
      </div>
    </LessonChrome>
    </ProExamGate>
  );
}
