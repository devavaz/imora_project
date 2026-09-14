import { describe, expect, it } from "vitest";
import { buildBibliography, citationLead } from "./bibliography";
import type { LessonSource } from "@/data/courses/sources";
import { getCourseSources } from "@/data/courses/sources";
import curriculum from "@/data/courses/curriculum.json";

function src(p: Partial<LessonSource> & { authors: string }): LessonSource {
  return { year: null, title: "", venue: "", role: "", ...p };
}

describe("buildBibliography", () => {
  it("lists each work once, in citation order", () => {
    const bib = buildBibliography(
      ["a", "b"],
      {
        a: [src({ authors: "Field, J.", year: 2008, title: "Listening" })],
        b: [
          src({ authors: "Field, J.", year: 2008, title: "Listening" }),
          src({ authors: "Swales, J. M.", year: 1990, title: "Genre Analysis" }),
        ],
      },
    );

    expect(bib.entries).toHaveLength(2);
    expect(bib.entries[0].authors).toBe("Field, J.");
    expect(bib.entries[0].lessons).toEqual(["a", "b"]);
    expect(bib.entries[1].lessons).toEqual(["b"]);
  });

  it("treats the same work cited from two venues as one work", () => {
    // The mindset corpus cites Tversky & Kahneman 1974 from Science in one
    // lesson and from the Cambridge collected volume in another. Splitting
    // those would inflate the course's source count with a duplicate — the
    // first number a sceptical reader checks.
    const bib = buildBibliography(
      ["a", "b"],
      {
        a: [src({ authors: "Tversky, A. and Kahneman, D.", year: 1974, title: "Judgment under Uncertainty", venue: "Science" })],
        b: [src({ authors: "Tversky, A. and Kahneman, D.", year: 1974, title: "  judgment   under uncertainty ", venue: "Cambridge University Press" })],
      },
    );

    expect(bib.entries).toHaveLength(1);
    expect(bib.entries[0].lessons).toEqual(["a", "b"]);
    // The lesson that introduced the work keeps its venue.
    expect(bib.entries[0].venue).toBe("Science");
  });

  it("fills a field the first citation left blank", () => {
    const bib = buildBibliography(
      ["a", "b"],
      {
        a: [src({ authors: "Klein, R. A. et al.", year: 2014 })],
        b: [src({ authors: "Klein, R. A. et al.", year: 2014, venue: "Social Psychology" })],
      },
    );

    expect(bib.entries[0].venue).toBe("Social Psychology");
  });

  it("counts a lesson once however often it cites the same work", () => {
    const bib = buildBibliography(
      ["a"],
      { a: [src({ authors: "Field, J.", year: 2008 }), src({ authors: "Field, J.", year: 2008 })] },
    );

    expect(bib.entries[0].lessons).toEqual(["a"]);
  });

  it("counts coverage against the curriculum, not against the source file", () => {
    // A dossier may still hold a slug the course has dropped. Counting it
    // would report coverage the reader cannot see on the page.
    const bib = buildBibliography(
      ["a", "b"],
      { a: [src({ authors: "Field, J." })], gone: [src({ authors: "Ghost" })] },
    );

    expect(bib.totalLessons).toBe(2);
    expect(bib.sourcedLessons).toBe(1);
    expect(bib.entries.map((e) => e.authors)).toEqual(["Field, J."]);
  });

  it("is uniform only when every lesson cites every work", () => {
    const shared = [src({ authors: "Field, J.", year: 2008 })];
    expect(buildBibliography(["a", "b"], { a: shared, b: shared }).uniform).toBe(true);
    expect(buildBibliography(["a", "b"], { a: shared, b: [] }).uniform).toBe(false);
  });

  it("has nothing to say about a course with no dossier", () => {
    const bib = buildBibliography(["a"], {});
    expect(bib.entries).toEqual([]);
    expect(bib.uniform).toBe(false);
  });
});

describe("citationLead", () => {
  it("drops the year a dossier did not record", () => {
    expect(citationLead({ authors: "Field, J.", year: 2008 })).toBe("Field, J. (2008)");
    expect(citationLead({ authors: "Field, J.", year: null })).toBe("Field, J.");
  });
});

describe("the shipped corpora", () => {
  // The curriculum page states coverage as a fraction ("18/20 lessons name
  // their sources"), so a dossier that has drifted from its course's lesson
  // list is visible to every reader of that page. This is the check that
  // catches the drift first — it reads the authored curriculum, so a lesson
  // added without a citation list fails here rather than shipping a page that
  // quietly admits to a gap.
  const authored = curriculum.skills as {
    key: string;
    courses: { slug: string; lessons: { slug: string }[] }[];
  }[];

  for (const skill of authored) {
    for (const course of skill.courses) {
      const sources = getCourseSources(skill.key, course.slug);
      if (Object.keys(sources).length === 0) continue; // no dossier, no claim

      it(`covers every lesson of ${skill.key}/${course.slug}`, () => {
        const bib = buildBibliography(
          course.lessons.map((l) => l.slug),
          sources,
        );
        expect(bib.sourcedLessons).toBe(bib.totalLessons);
        expect(bib.entries.length).toBeGreaterThan(0);
      });
    }
  }
});
