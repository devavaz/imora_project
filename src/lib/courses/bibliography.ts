/**
 * Turning per-lesson citation lists into a course bibliography.
 *
 * Pure — no React, no I/O — because the interesting part is a judgement call
 * about identity, and a judgement call deserves a test rather than a render.
 *
 * **Two entries are the same work when author, year and title agree.** Venue is
 * deliberately not part of the key: the same study is cited from the journal in
 * one dossier and from the collected volume in another (Tversky & Kahneman 1974
 * appears as both *Science* and *Cambridge University Press* in the mindset
 * corpus), and splitting those into two rows would inflate a course's source
 * count with duplicates — the exact number a sceptical reader would check
 * first. The first venue seen wins, since the dossiers are read in lesson
 * order and the earlier lesson is the one that introduced the work.
 *
 * Titles are compared case- and whitespace-insensitively for the same reason.
 * A work cited with no title at all keys on author and year alone, which is how
 * the dossiers cite a replication report — still a checkable reference, so it
 * belongs in the list rather than being dropped.
 */
import type { LessonSource } from "@/data/courses/sources";

export interface BibliographyEntry {
  authors: string;
  year: number | null;
  title: string;
  venue: string;
  url?: string;
  /** Lesson slugs citing this work, in course order. */
  lessons: string[];
}

export interface Bibliography {
  entries: BibliographyEntry[];
  /** Lessons that carry at least one citation. */
  sourcedLessons: number;
  /** Lessons in the course, sourced or not. */
  totalLessons: number;
  /** True when every work is cited by every lesson — see `usedInAll`. */
  uniform: boolean;
}

function keyOf(s: LessonSource): string {
  const title = s.title.trim().toLowerCase().replace(/\s+/g, " ");
  return `${s.authors.trim().toLowerCase()}|${s.year ?? ""}|${title}`;
}

/**
 * Build the course bibliography from the lessons in course order.
 *
 * `lessonSlugs` drives both the order and the denominator: a source file may
 * hold a slug the curriculum has since dropped, and counting that as a sourced
 * lesson would report coverage the reader cannot see.
 */
export function buildBibliography(
  lessonSlugs: string[],
  sources: Record<string, LessonSource[]>,
): Bibliography {
  const byKey = new Map<string, BibliographyEntry>();
  let sourcedLessons = 0;

  for (const slug of lessonSlugs) {
    const list = sources[slug] ?? [];
    if (list.length > 0) sourcedLessons += 1;

    for (const s of list) {
      const key = keyOf(s);
      const existing = byKey.get(key);
      if (existing) {
        // A lesson citing the same work twice must not be listed twice.
        if (existing.lessons[existing.lessons.length - 1] !== slug) {
          existing.lessons.push(slug);
        }
        // Fill a field the first citation happened to leave blank.
        if (!existing.venue && s.venue) existing.venue = s.venue;
        if (!existing.url && s.url) existing.url = s.url;
        continue;
      }
      byKey.set(key, {
        authors: s.authors,
        year: s.year,
        title: s.title,
        venue: s.venue,
        url: s.url,
        lessons: [slug],
      });
    }
  }

  const entries = [...byKey.values()].sort(
    (a, b) =>
      // Most-cited first: the works holding the course together lead the list.
      b.lessons.length - a.lessons.length ||
      a.authors.localeCompare(b.authors) ||
      (a.year ?? 0) - (b.year ?? 0),
  );

  return {
    entries,
    sourcedLessons,
    totalLessons: lessonSlugs.length,
    uniform:
      entries.length > 0 &&
      sourcedLessons === lessonSlugs.length &&
      entries.every((e) => e.lessons.length === lessonSlugs.length),
  };
}

/** "Field, J. (2008)" — the lead of a citation, without its title or venue. */
export function citationLead(entry: {
  authors: string;
  year: number | null;
}): string {
  return entry.year ? `${entry.authors} (${entry.year})` : entry.authors;
}
