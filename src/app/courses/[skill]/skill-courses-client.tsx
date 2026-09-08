"use client";

import Link from "next/link";
import { useParams, usePathname } from "next/navigation";
import Navbar from "@/components/Navbar";
import { PageHeader, PageShell } from "@/components/PageShell";
import { SegmentedTabs, type TabItem } from "@/components/PageTabs";
import {
  Compass,
  Headphones,
  BookOpen,
  PencilLine,
  Microphone,
  Stack,
  Brain,
  Code,
  type Icon as PhIcon,
} from "@phosphor-icons/react";
import { findSection, SKILL_META, SKILL_ORDER, type SkillKey, type CurriculumSkill } from "@/data/courses/ielts-curriculum";
import { useCurriculum } from "@/data/courses/use-curriculum";
import { useCourseProgress, lessonKey } from "@/data/courses/progress";
import { usePro } from "@/hooks/usePro";
import { canAccess, selectFreeCourseKeys } from "@/lib/pro/access";
import { pricingHref } from "@/lib/pro/return-path";
import { CourseBookCard } from "./course-book-card";

const ICONS: Record<string, PhIcon> = {
  Compass,
  Headphones,
  BookOpen,
  PencilLine,
  Microphone,
  Brain,
  Code,
};

const ALL_BLURB =
  "Listening, Reading, Writing yoki Speaking — istagan yo'nalishni tanlab, dars ketma-ket o'rganib boring.";

function pick(v: string | string[] | undefined): string {
  return Array.isArray(v) ? v[0] ?? "" : v ?? "";
}

export default function SkillCoursesPage({ initial }: { initial: CurriculumSkill[] }) {
  const params = useParams();
  const pathname = usePathname();
  const skillKey = pick(params.skill);
  const allMode = skillKey === "all";

  const { data: sections = [], isLoading } = useCurriculum(initial);
  const section = allMode ? null : findSection(sections, skillKey);

  const { progress } = useCourseProgress();
  const { isPro } = usePro();

  // Compute free keys inline — React Compiler cannot preserve useMemo when
  // `sections` from react-query is treated as a mutable dependency.
  const freeCourseKeys = selectFreeCourseKeys(sections);
  const unlockHref = pricingHref(pathname || "/courses/all");

  // Flattened course list: all sections in order, or just the active section.
  const items = allMode
    ? sections.flatMap((s) => s.courses.map((c, i) => ({ skill: s, course: c, index: i })))
    : section
      ? section.courses.map((c, i) => ({ skill: section, course: c, index: i }))
      : [];

  const notFound = !isLoading && !allMode && !section;

  // Sections outside SKILL_ORDER that the server actually served us. An
  // unpublished section reaches only an admin session (the curriculum loaders
  // add it for nobody else), so its presence in `sections` IS the permission —
  // there is no second admin check to keep in step with the first.
  const extraTabs = sections
    .filter((s) => s.internal && !SKILL_ORDER.includes(s.key))
    .map((s) => s.key);

  const tabs: TabItem[] = [
    { key: "all", label: "All", icon: Stack, href: "/courses/all" },
    ...[...SKILL_ORDER, ...extraTabs].map((k) => {
      const m = SKILL_META[k];
      return {
        key: k,
        label: m.label,
        icon: (ICONS[m.icon] ?? Compass) as TabItem["icon"],
        href: `/courses/${k}`,
        activeTint: m.tint,
      };
    }),
  ];

  return (
    <div className="min-h-screen bg-background text-foreground">
      <Navbar />

      <PageShell as="main">
        <PageHeader
          title={allMode ? "Barcha kurslar" : section?.title ?? "Kurslar"}
          description={allMode ? ALL_BLURB : section?.blurb}
          descriptionClassName={allMode ? "max-w-none whitespace-nowrap" : undefined}
        />

        {/* Tabs: All + each skill */}
        <SegmentedTabs items={tabs} active={allMode ? "all" : skillKey} />

        {notFound ? (
          <div className="py-16 text-center">
            <p className="text-sm font-semibold text-foreground">Bo&apos;lim topilmadi</p>
            <Link href="/courses" className="mt-2 inline-block text-xs font-semibold text-brand-primary hover:underline">Kurslarga qaytish</Link>
          </div>
        ) : isLoading ? (
          <div className="grid grid-cols-2 gap-x-5 gap-y-8 sm:gap-x-7 sm:gap-y-10 md:grid-cols-3 lg:grid-cols-4">
            {Array.from({ length: 8 }).map((_, i) => (
              <div key={i} className="aspect-[3/4] rounded-l-[3px] rounded-r-[7px] skeleton" />
            ))}
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-x-5 gap-y-8 sm:gap-x-7 sm:gap-y-10 md:grid-cols-3 lg:grid-cols-4">
            {items.map(({ skill, course, index }, gridIndex) => {
              const rawKey = skill.key;
              const sKey = (
                rawKey in SKILL_META ? rawKey : "start"
              ) as SkillKey;
              const meta = SKILL_META[sKey];
              const SkillIcon = ICONS[meta.icon] ?? Compass;
              const lessons = Array.isArray(course.lessons) ? course.lessons : [];
              const keys = lessons.map((l) => lessonKey(sKey, course.slug, l.slug));
              const total = keys.length;
              const done = keys.filter((k) => progress[k]).length;
              const isFree = freeCourseKeys.has(`${sKey}/${course.slug}`);
              const locked = !canAccess(isPro, isFree);
              const href = locked
                ? unlockHref
                : `/courses/${sKey}/${course.slug}`;

              return (
                <CourseBookCard
                  key={`${sKey}/${course.slug}`}
                  skillKey={sKey}
                  course={course}
                  SkillIcon={SkillIcon}
                  href={href}
                  index={index}
                  gridIndex={gridIndex}
                  showSkillLabel={allMode}
                  total={total}
                  done={done}
                  locked={locked}
                  isFree={isFree}
                />
              );
            })}
          </div>
        )}
      </PageShell>
    </div>
  );
}
