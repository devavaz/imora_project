"use client";

import { useSyncExternalStore } from "react";
import { PencilLine } from "@phosphor-icons/react";
import Navbar from "@/components/Navbar";
import { PageHeader, PageShell } from "@/components/PageShell";
import { usePro } from "@/hooks/usePro";
import { pricingHref } from "@/lib/pro/return-path";
import { CourseBookCard } from "../[skill]/course-book-card";

export interface WritingBook {
  /** Cover-plate key (`src/data/courses/cover-plates.json`). */
  slug: string;
  title: string;
  href: string;
  /** Chapter numbers in this book, as the lesson player records them. */
  chapters: number[];
  minutes: number;
}

/**
 * Finished chapters, read from where the lesson player writes them:
 * `localStorage[progressKey]` is `{ done: number[], last?: number }`. Nothing
 * syncs it to the account yet, so this is per-browser, the same as the ticks on
 * Varaq's own contents page.
 */
function readDone(raw: string | null): number[] {
  try {
    const saved = JSON.parse(raw || "{}");
    return Array.isArray(saved?.done) ? saved.done.filter((n: unknown) => Number.isInteger(n)) : [];
  } catch {
    return [];
  }
}

const subscribe = (onChange: () => void) => {
  window.addEventListener("storage", onChange);
  return () => window.removeEventListener("storage", onChange);
};

export default function WritingLessonsShelf({
  books,
  progressKey,
}: {
  books: WritingBook[];
  progressKey: string;
}) {
  // The raw string is the snapshot — parsing here would hand React a new array
  // every read and loop the store.
  const raw = useSyncExternalStore(
    subscribe,
    () => {
      try {
        return localStorage.getItem(progressKey);
      } catch {
        return null;
      }
    },
    () => null,
  );
  const done = new Set(readDone(raw));
  // Pro-only, no free book. While Pro is resolving the covers stay open rather
  // than flash a lock at a paying user; the route handler is the real gate.
  const { isPro, loading } = usePro();
  const locked = !isPro && !loading;

  return (
    <div className="min-h-screen bg-background text-foreground">
      <Navbar />

      <PageShell as="main">
        <PageHeader
          title="Writing Lessons"
          description="Animated, narrated lessons for IELTS Writing. Listen in English, read the subtitles, and practise as you go."
        />

        <div className="grid grid-cols-2 gap-x-5 gap-y-8 sm:gap-x-7 sm:gap-y-10 md:grid-cols-3 lg:grid-cols-4">
          {books.map((book, i) => (
            <CourseBookCard
              key={book.slug}
              skillKey="writing"
              course={{ slug: book.slug, title: book.title, blurb: "", lessons: [] }}
              SkillIcon={PencilLine}
              href={locked ? pricingHref("/courses/writing-lessons") : book.href}
              // Varaq's page is a static document behind a route handler, not
              // an App Router page: a soft navigation has nothing to fetch.
              document
              index={i}
              gridIndex={i}
              total={book.chapters.length}
              done={book.chapters.filter((n) => done.has(n)).length}
              locked={locked}
              isFree={false}
            />
          ))}
        </div>
      </PageShell>
    </div>
  );
}
