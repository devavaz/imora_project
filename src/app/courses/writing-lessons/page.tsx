import type { Metadata } from "next";
import { getWritingBook, VARAQ_MOUNT } from "@/lib/content/varaq";
import WritingLessonsShelf, { type WritingBook } from "./writing-lessons-client";

import { SITE_URL } from "@/lib/seo";
export const metadata: Metadata = {
  title: "Writing Lessons — IELTS Writing Task 1 and Task 2",
  description:
    "Animated, narrated IELTS Writing lessons: seven on Task 1 charts, maps and processes, eight on Task 2 essays.",
  alternates: { canonical: `${SITE_URL}/courses/writing-lessons` },
};

/**
 * The Writing Lessons shelf: the Varaq book's two units stood up as two books.
 *
 * The lessons themselves are Varaq's (docs/courses-and-lessons.md); this page
 * is only the door. Each cover opens Varaq's own contents page at that unit's
 * first chapter — `index.html#ch08` shows the contents scrolled to chapter 8 —
 * so the reader lands on the list they are about to pick from, and everything
 * past the click is unchanged.
 *
 * The books are derived from the pulled manifest, never listed here: a unit
 * added in Varaq is a third cover after the next `npm run varaq:pull`.
 */
export default async function Page() {
  const book = await getWritingBook();
  const byId = new Map(book.chapters.map((c) => [c.id, c]));

  const books: WritingBook[] = book.units.map((unit, i) => {
    const chapters = unit.chapters.flatMap((id) => byId.get(id) ?? []);
    return {
      slug: `writing-lessons-${i + 1}`,
      title: unit.title,
      href: `${VARAQ_MOUNT}/index.html?intro#${unit.chapters[0]}`,
      chapters: chapters.map((c) => c.number),
      minutes: chapters.reduce((n, c) => n + c.minutes, 0),
    };
  });

  return <WritingLessonsShelf books={books} progressKey={`varaq:progress:${VARAQ_MOUNT}/`} />;
}
