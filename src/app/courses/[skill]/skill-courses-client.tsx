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
  Briefcase,
  Code,
  GraduationCap,
  type Icon as PhIcon,
} from "@phosphor-icons/react";
import { findSection, SKILL_META, type SkillKey, type CurriculumSkill } from "@/data/courses/ielts-curriculum";
import {
  CATEGORY_META,
  categorySections,
  isCategoryKey,
  sectionCategory,
  type CategoryKey,
} from "@/data/courses/categories";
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
  Stack,
  Brain,
  Briefcase,
  Code,
  GraduationCap,
};

function pick(v: string | string[] | undefined): string {
  return Array.isArray(v) ? v[0] ?? "" : v ?? "";
}

/**
 * `/courses/[skill]` in two modes, because both are the same data at two depths
 * and splitting them into routes would have meant two copies of the tab row,
 * the Pro gate and the progress read.
 *
 *   /courses/ielts     a category — every shelf in the room, with skill tabs
 *   /courses/reading   one shelf, with the room's tabs around it
 *
 * A key that is both (Mindset, Software, Career are a category of one section)
 * resolves as the category; the two render identically, so nothing is lost.
 *
 * There is no third, hub mode. `/courses` and `/courses/all` redirect here
 * (next.config.ts) and rooms are switched from the rail's Lessons flyout.
 */
export default function SkillCoursesPage({ initial }: { initial: CurriculumSkill[] }) {
  const params = useParams();
  const pathname = usePathname();
  const routeKey = pick(params.skill);

  const { data: sections = [], isLoading } = useCurriculum(initial);

  const categoryKey: CategoryKey | null = isCategoryKey(routeKey)
    ? routeKey
    : sectionCategory(routeKey);
  const categoryMode = isCategoryKey(routeKey);
  const section = categoryMode ? null : findSection(sections, routeKey);

  const { progress } = useCourseProgress();
  const { isPro } = usePro();

  // Compute free keys inline — React Compiler cannot preserve useMemo when
  // `sections` from react-query is treated as a mutable dependency.
  const freeCourseKeys = selectFreeCourseKeys(sections);
  const unlockHref = pricingHref(pathname || "/courses/ielts");

  // The shelf: every section in the room, or just the one asked for.
  const shelf = categoryMode
    ? categorySections(sections, routeKey as CategoryKey)
    : section
      ? [section]
      : [];
  const items = shelf.flatMap((s) => s.courses.map((c, i) => ({ skill: s, course: c, index: i })));

  const notFound = !isLoading && !categoryMode && !section;

  // ── Tabs ──────────────────────────────────────────────────────────────────
  //
  // **There is no category switcher here, on purpose.** Rooms are switched
  // from the rail: the Lessons row is a `NavGroup` whose flyout names every
  // category (`src/lib/tracks.ts`), and it is on screen on every page of the
  // app rather than only on this one. A segmented row repeating those names
  // under the page title was the same four links printed twice, 200px apart,
  // and it pushed the shelf down by two rows of chrome on the surface whose
  // whole job is showing covers. The hub page that drew those four as cards
  // went for the same reason.
  //
  // What is left is the shelf row, and only IELTS is large enough to have one:
  // the rail names the room, this names the shelf inside it.
  //
  // It is the page's original `SegmentedTabs` — icon, label, per-skill tint on
  // the active pill — not the hairline `UnderlineTabs` that `PageTabs` reserves
  // for a second level. There is no first level on this page any more, so the
  // rule that put underlines below pills has nothing left to rank against, and
  // the row that survives should be the one readers already know.
  const shelfTabs: TabItem[] =
    categoryKey && CATEGORY_META[categoryKey].tabs.length
      ? [
          {
            key: "all",
            label: "All",
            icon: Stack,
            href: `/courses/${categoryKey}`,
          },
          ...CATEGORY_META[categoryKey].tabs
            .filter((k) => findSection(sections, k))
            .map((k) => {
              const m = SKILL_META[k];
              return {
                key: k,
                label: m.label,
                icon: (ICONS[m.icon] ?? Compass) as TabItem["icon"],
                href: `/courses/${k}`,
                activeTint: m.tint,
              };
            }),
        ]
      : [];

  const activeShelf = categoryMode ? "all" : routeKey;

  const title = categoryMode
    ? CATEGORY_META[routeKey as CategoryKey].label
    : section?.title ?? "Courses";
  const description = categoryMode
    ? CATEGORY_META[routeKey as CategoryKey].blurb
    : section?.blurb;

  return (
    <div className="min-h-screen bg-background text-foreground">
      <Navbar />

      <PageShell as="main">
        <PageHeader title={title} description={description} />

        {shelfTabs.length > 0 && (
          <SegmentedTabs items={shelfTabs} active={activeShelf} />
        )}

        {notFound ? (
          <NotFound />
        ) : isLoading ? (
          <ShelfSkeleton />
        ) : items.length === 0 ? (
          <EmptyRoom categoryKey={categoryKey} />
        ) : (
          <div className="grid grid-cols-2 gap-x-5 gap-y-8 sm:gap-x-7 sm:gap-y-10 md:grid-cols-3 lg:grid-cols-4">
            {items.map(({ skill, course, index }, gridIndex) => {
              const rawKey = skill.key;
              const sKey = (rawKey in SKILL_META ? rawKey : "start") as SkillKey;
              const meta = SKILL_META[sKey];
              const SkillIcon = ICONS[meta.icon] ?? Compass;
              const lessons = Array.isArray(course.lessons) ? course.lessons : [];
              const keys = lessons.map((l) => lessonKey(sKey, course.slug, l.slug));
              const total = keys.length;
              const done = keys.filter((k) => progress[k]).length;
              const isFree = freeCourseKeys.has(`${sKey}/${course.slug}`);
              const locked = !canAccess(isPro, isFree);
              const href = locked ? unlockHref : `/courses/${sKey}/${course.slug}`;

              return (
                <CourseBookCard
                  key={`${sKey}/${course.slug}`}
                  skillKey={sKey}
                  course={course}
                  SkillIcon={SkillIcon}
                  href={href}
                  index={index}
                  gridIndex={gridIndex}
                  // The label answers "which shelf is this from?", so it earns
                  // its place on a room that holds more than one.
                  showSkillLabel={shelf.length > 1}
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

function NotFound() {
  return (
    <div className="py-16 text-center">
      <p className="text-sm font-semibold text-foreground">Section not found</p>
      <Link
        href="/courses/ielts"
        className="mt-2 inline-block text-xs font-semibold text-brand-primary hover:underline"
      >
        Back to courses
      </Link>
    </div>
  );
}

/**
 * A room that exists in the product before its courses do. It sends the reader
 * to the half that IS built rather than apologising — Career has a live map of
 * 50 fields behind it and had no door from here.
 */
function EmptyRoom({ categoryKey }: { categoryKey: CategoryKey | null }) {
  const soon = categoryKey ? CATEGORY_META[categoryKey].soon : undefined;
  return (
    <div className="mx-auto max-w-md space-y-3 py-16 text-center">
      <h3 className="text-sm font-semibold text-foreground">Courses are being written</h3>
      <p className="text-xs leading-relaxed text-muted-foreground">
        {soon
          ? "Nothing to read here yet — but the tool this track is built around is already live."
          : "Nothing here yet. Check back soon."}
      </p>
      {soon && (
        <Link
          href={soon.href}
          className="inline-block text-xs font-semibold text-brand-primary hover:underline"
        >
          {soon.label} →
        </Link>
      )}
    </div>
  );
}

function ShelfSkeleton() {
  return (
    <div className="grid grid-cols-2 gap-x-5 gap-y-8 sm:gap-x-7 sm:gap-y-10 md:grid-cols-3 lg:grid-cols-4">
      {Array.from({ length: 8 }).map((_, i) => (
        <div key={i} className="aspect-[3/4] rounded-l-[3px] rounded-r-[7px] skeleton" />
      ))}
    </div>
  );
}
