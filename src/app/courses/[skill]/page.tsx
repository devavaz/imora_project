"use client";

import { useMemo } from "react";
import Link from "next/link";
import { useParams, usePathname } from "next/navigation";
import Navbar from "@/components/Navbar";
import {
  Headphones,
  BookOpen,
  PencilLine,
  Microphone,
  Stack,
  ArrowRight,
  CheckCircle,
  type Icon as PhIcon,
} from "@phosphor-icons/react";
import { FreeBadge, ProBadge } from "@/components/ProPaywall";
import { findSection, SKILL_META, SKILL_ORDER, type SkillKey } from "@/data/courses/ielts-curriculum";
import { useCurriculum } from "@/data/courses/use-curriculum";
import { useCourseProgress, lessonKey } from "@/data/courses/progress";
import { usePro } from "@/hooks/usePro";
import { canAccess, selectFreeCourseKeys } from "@/lib/pro/access";
import { pricingHref } from "@/lib/pro/return-path";
import { cn } from "@/lib/utils";

const ICONS: Record<string, PhIcon> = { Headphones, BookOpen, PencilLine, Microphone };

function pick(v: string | string[] | undefined): string {
  return Array.isArray(v) ? v[0] ?? "" : v ?? "";
}

export default function SkillCoursesPage() {
  const params = useParams();
  const pathname = usePathname();
  const skillKey = pick(params.skill);
  const allMode = skillKey === "all";

  const { data: sections = [], isLoading } = useCurriculum();
  const section = allMode ? null : findSection(sections, skillKey);

  const { progress } = useCourseProgress();
  const { isPro } = usePro();

  const freeCourseKeys = useMemo(
    () => selectFreeCourseKeys(sections),
    [sections],
  );
  const unlockHref = pricingHref(pathname || "/courses/all");

  // Flattened course list: all sections in order, or just the active section.
  const items = allMode
    ? sections.flatMap((s) => s.courses.map((c) => ({ skill: s, course: c, index: -1 })))
    : section
      ? section.courses.map((c, i) => ({ skill: section, course: c, index: i }))
      : [];

  const notFound = !isLoading && !allMode && !section;

  return (
    <div className="min-h-screen bg-background text-foreground">
      <Navbar />

      <main className="mx-auto w-full max-w-5xl space-y-6 p-6 pb-24 md:p-8 max-md:p-4 max-md:pb-28">
        {/* Header */}
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-foreground">
            {allMode ? "All Courses" : section?.title ?? "Courses"}
          </h1>
          <p className="mt-0.5 max-w-xl text-xs text-muted-foreground">
            {allMode
              ? "Every course across all four skills, in order. Free includes 1 course per skill."
              : section?.blurb}
          </p>
        </div>

        {/* Tabs: All + each skill */}
        <div className="flex items-center gap-6 overflow-x-auto border-b border-border/50 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          <Link
            href="/courses/all"
            className={`relative -mb-px flex shrink-0 items-center gap-1.5 pb-2.5 text-sm font-semibold tracking-tight transition-colors ${allMode ? "text-brand-primary" : "text-muted-foreground/60 hover:text-foreground"}`}
          >
            <Stack size={15} weight="duotone" />
            All
            {allMode && <span className="absolute -bottom-px left-0 right-0 h-0.5 rounded-full bg-brand-primary" />}
          </Link>
          {SKILL_ORDER.map((k) => {
            const m = SKILL_META[k];
            const Icon = ICONS[m.icon];
            const active = k === skillKey;
            return (
              <Link
                key={k}
                href={`/courses/${k}`}
                className={`relative -mb-px flex shrink-0 items-center gap-1.5 pb-2.5 text-sm font-semibold tracking-tight transition-colors ${active ? m.tint : "text-muted-foreground/60 hover:text-foreground"}`}
              >
                <Icon size={15} weight="duotone" />
                {m.label}
                {active && <span className={`absolute -bottom-px left-0 right-0 h-0.5 rounded-full ${m.bar}`} />}
              </Link>
            );
          })}
        </div>

        {notFound ? (
          <div className="py-16 text-center">
            <p className="text-sm font-semibold text-foreground">Section not found</p>
            <Link href="/courses" className="mt-2 inline-block text-xs font-semibold text-brand-primary hover:underline">Back to Courses</Link>
          </div>
        ) : isLoading ? (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {Array.from({ length: 6 }).map((_, i) => <div key={i} className="h-44 rounded-xl skeleton" />)}
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {items.map(({ skill, course, index }) => {
              const sKey = skill.key as SkillKey;
              const meta = SKILL_META[sKey];
              const SkillIcon = ICONS[meta.icon];
              const keys = course.lessons.map((l) => lessonKey(sKey, course.slug, l.slug));
              const total = keys.length;
              const done = keys.filter((k) => progress[k]).length;
              const pct = total ? Math.round((done / total) * 100) : 0;
              const complete = done === total && total > 0;
              const isFree = freeCourseKeys.has(`${sKey}/${course.slug}`);
              const locked = !canAccess(isPro, isFree);
              const href = locked
                ? unlockHref
                : `/courses/${sKey}/${course.slug}`;

              return (
                <Link
                  key={`${sKey}/${course.slug}`}
                  href={href}
                  className={cn(
                    "group relative flex flex-col justify-between overflow-hidden rounded-xl border border-border bg-card transition-all duration-200 hover:border-brand-primary/15 hover:shadow-md hover:ring-1 hover:ring-brand-primary/25",
                    locked && "opacity-90",
                  )}
                >
                  <div className="flex flex-col gap-3 p-4">
                    <div className="flex items-start justify-between gap-2">
                      <div className={`flex h-9 w-9 items-center justify-center rounded-lg text-sm font-black ${complete ? "bg-primary/10 text-primary" : `${meta.surface} ${meta.tint}`}`}>
                        {complete ? <CheckCircle size={18} weight="fill" /> : allMode ? <SkillIcon size={18} weight="duotone" /> : index + 1}
                      </div>
                      <div className="flex items-center gap-1">
                        {locked ? (
                          <ProBadge />
                        ) : isFree ? (
                          <FreeBadge />
                        ) : null}
                        {allMode && (
                          <span className={`rounded-full px-1.5 py-0.5 text-xsmall font-bold ${meta.surface} ${meta.tint}`}>{meta.label}</span>
                        )}
                        <span className="rounded-full border border-border/70 bg-background/50 px-1.5 py-0.5 font-mono text-xsmall font-medium text-muted-foreground">
                          {total} lessons
                        </span>
                      </div>
                    </div>
                    <div className="space-y-1">
                      <h4 className="text-sm font-semibold leading-snug tracking-tight text-foreground transition-colors group-hover:text-brand-primary">{course.title}</h4>
                      <p className="line-clamp-2 text-xs leading-relaxed text-muted-foreground/75">{course.blurb}</p>
                    </div>
                    <div className="mt-1 flex items-center gap-2">
                      <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-secondary">
                        <div className={`h-full rounded-full ${meta.bar} transition-all duration-700`} style={{ width: `${pct}%` }} />
                      </div>
                      <span className="font-mono text-xsmall text-muted-foreground/70">{done}/{total}</span>
                    </div>
                  </div>
                  <div className="flex items-center justify-between border-t border-border/30 bg-secondary/25 px-4 py-2.5 text-[11px]">
                    <span className="font-mono text-xsmall uppercase tracking-wider text-muted-foreground/55">{complete ? "completed" : `${pct}% complete`}</span>
                    <span className="flex items-center gap-1 text-[11px] font-semibold text-muted-foreground transition-colors group-hover:text-brand-primary">
                      {locked ? "Unlock" : done > 0 ? "Continue" : "Start"}{" "}
                      <ArrowRight size={12} weight="bold" />
                    </span>
                  </div>
                </Link>
              );
            })}
          </div>
        )}
      </main>
    </div>
  );
}
