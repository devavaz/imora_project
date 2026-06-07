"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useXpPill } from "@/context/XpPillContext";
import { useProfile } from "@/hooks/useProfile";
import {
  X,
  CaretLeft,
  CaretRight,
  Lightning,
  Moon,
  Sun,
  Play,
  CheckCircle,
  Check,
} from "@phosphor-icons/react";
import { SKILL_META, XP_PER_LESSON, type SkillKey } from "@/data/courses/ielts-curriculum";
import { useCourseProgress, lessonKey } from "@/data/courses/progress";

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
  children: React.ReactNode;
}) {
  const router = useRouter();
  const { showXp } = useXpPill();
  const { progress, markDone } = useCourseProgress();
  const { data: profile } = useProfile();
  const streak = profile?.streak || 0;

  const [isDark, setIsDark] = useState(false);
  useEffect(() => {
    setIsDark(document.documentElement.classList.contains("dark"));
  }, []);
  const toggleDark = () => {
    const v = !isDark;
    document.documentElement.classList.toggle("dark", v);
    try {
      localStorage.setItem("theme", v ? "dark" : "light");
    } catch {
      /* ignore */
    }
    setIsDark(v);
  };

  const meta = SKILL_META[skill];
  const done = progress[lessonKey(skill, courseId, lessonId)] === true;
  const isLast = !next;
  const coursePath = `/courses/${skill}/${courseId}`;

  const complete = () => {
    if (!done) showXp(XP_PER_LESSON, "Lesson complete");
    markDone(skill, courseId, lessonId);
    router.push(next ? `${coursePath}/${next.slug}` : coursePath);
  };

  return (
    <div className="min-h-screen w-screen bg-background min-[901px]:-ml-[184px]">
      {/* ── Sticky shell header ── */}
      <header className="sticky top-0 z-50 flex h-14 items-center gap-2 border-b border-border/50 bg-background px-4">
        <Link href={coursePath} className="flex h-9 w-9 flex-none items-center justify-center rounded-lg text-foreground transition-colors hover:bg-surface">
          <X size={20} weight="bold" />
        </Link>

        <div className="mx-1 flex flex-1 items-center justify-center gap-2 max-sm:mx-0 max-sm:gap-1">
          <Link
            href={prev ? `${coursePath}/${prev.slug}` : "#"}
            aria-disabled={!prev}
            className={`flex h-7 w-7 flex-none items-center justify-center rounded-full text-muted transition-colors hover:bg-surface ${!prev ? "pointer-events-none opacity-30" : ""}`}
          >
            <CaretLeft size={16} weight="bold" />
          </Link>

          <div className="flex items-center gap-1.5 overflow-x-auto max-sm:gap-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            {lessons.map((seg, idx) => {
              const segDone = progress[lessonKey(skill, courseId, seg.slug)] === true;
              const isCurrent = idx === index;
              return (
                <Link key={seg.slug} href={`${coursePath}/${seg.slug}`} className="group relative shrink-0">
                  <div
                    className={`h-2 w-7 rounded-full transition-all duration-300 max-sm:w-4 ${
                      isCurrent ? `${meta.bar} shadow-sm` : segDone ? meta.bar : "bg-border"
                    }`}
                  />
                  <span className="absolute -bottom-7 left-1/2 z-20 -translate-x-1/2 whitespace-nowrap rounded bg-foreground px-2 py-1 text-[10px] font-medium text-white opacity-0 transition-opacity group-hover:opacity-100 max-sm:hidden">
                    {seg.title}
                  </span>
                </Link>
              );
            })}
          </div>

          <Link
            href={next ? `${coursePath}/${next.slug}` : "#"}
            aria-disabled={!next}
            className={`flex h-7 w-7 flex-none items-center justify-center rounded-full text-muted transition-colors hover:bg-surface ${!next ? "pointer-events-none opacity-30" : ""}`}
          >
            <CaretRight size={16} weight="bold" />
          </Link>
        </div>

        <div className="flex flex-none items-center gap-2">
          <div className="flex items-center gap-1 rounded-full border border-amber-200 bg-amber-50 px-2.5 py-1">
            <span className="text-sm font-black text-amber-600">{streak}</span>
            <Lightning size={16} weight="fill" className="text-amber-500" />
          </div>
          <button
            onClick={toggleDark}
            className="flex h-9 w-9 items-center justify-center rounded-lg text-muted transition-colors hover:bg-surface"
            title={isDark ? "Switch to light mode" : "Switch to dark mode"}
          >
            {isDark ? <Sun size={20} weight="duotone" /> : <Moon size={20} weight="duotone" />}
          </button>
        </div>
      </header>

      <main className="mx-auto max-w-[720px] px-6 pb-24 pt-8 max-md:px-4 max-md:pt-6">
        {/* Hero */}
        <div className="relative overflow-hidden rounded-2xl bg-gray-900">
          <div className="relative aspect-video w-full">
            <div className="absolute inset-0 bg-gradient-to-br from-gray-800 to-gray-950" />
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-3">
              <div className="flex h-16 w-16 items-center justify-center rounded-full bg-white/10 shadow-2xl backdrop-blur-sm">
                <Play size={28} weight="fill" className="ml-1 text-white/40" />
              </div>
              <p className="text-sm font-semibold text-white/60">Video explanation coming soon</p>
            </div>
            <div className="absolute right-3 bottom-3 rounded-md bg-black/70 px-2 py-0.5 text-xs font-semibold text-white backdrop-blur-sm">
              {minutes} min
            </div>
          </div>
        </div>

        {/* Article */}
        <article className="mt-10">
          <div className="mb-2 flex flex-wrap items-center gap-x-2 gap-y-1">
            <span className={`text-[11px] font-black uppercase tracking-wider ${meta.tint}`}>{skillTitle}</span>
            <span className="text-[11px] font-medium text-muted">· {courseTitle} · Lesson {index + 1} of {total}</span>
          </div>
          <h1 className="mb-6 text-2xl font-black text-foreground">{lessonTitle}</h1>

          <div className="lesson-prose">{children}</div>
        </article>

        {/* Footer */}
        <div className="mt-12 flex items-center justify-between border-t border-border/50 pt-6">
          {prev ? (
            <Link
              href={`${coursePath}/${prev.slug}`}
              className="flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold text-muted transition-all hover:bg-surface hover:text-foreground"
            >
              <CaretLeft size={14} weight="bold" className="opacity-60" />
              Previous
            </Link>
          ) : (
            <div />
          )}

          <button
            onClick={complete}
            className={`flex items-center gap-2 rounded-xl px-6 py-3 text-sm font-bold shadow-sm transition-all hover:brightness-105 active:scale-[0.98] ${
              done ? "bg-primary/10 text-primary ring-1 ring-primary/20" : "bg-primary text-white"
            }`}
          >
            {done ? <CheckCircle size={18} weight="fill" /> : <Check size={18} weight="bold" />}
            {isLast ? (done ? "Finish" : "Complete & Finish") : "Complete & Continue"}
            {!isLast && <CaretRight size={14} weight="bold" />}
          </button>
        </div>
      </main>
    </div>
  );
}
