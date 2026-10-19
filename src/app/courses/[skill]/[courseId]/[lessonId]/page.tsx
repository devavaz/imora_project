import { Fragment } from "react";

import { jsonLdString } from "@/lib/json-ld";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { type SkillKey, skillSeoLabel } from "@/data/courses/ielts-curriculum";
import { getViewerLesson, getLessonBody } from "@/data/courses/ielts-curriculum.server";
import { getLessonSources } from "@/data/courses/sources";
import { canAccessCourse } from "@/lib/pro/courses";
import { ProExamGate } from "@/components/ProExamGate";
import LessonShell from "./LessonShell";
import { LessonBody } from "@/components/lesson/mdx-body";
import { splitLessonBeats } from "@/lib/lessons/beats";
import { getChapterCorpus } from "@/data/books/corpus.server";
import { ogImages } from "@/lib/og";
import { OG_LOCALE, pageLang } from "@/lib/seo";

import { SITE_URL } from "@/lib/seo";
interface LessonPageProps {
  params: Promise<{ skill: string; courseId: string; lessonId: string }>;
}

export async function generateMetadata({ params }: LessonPageProps): Promise<Metadata> {
  const { skill, courseId, lessonId } = await params;
  const found = await getViewerLesson(skill, courseId, lessonId);
  if (!found) return { title: "Lesson | Imora" };

  const { lesson, course } = found;
  const skillLabel = skillSeoLabel(skill);
  const lang = pageLang(course.lang);
  // The lesson's own summary is unique per page; the old boilerplate sentence
  // gave every lesson the same snippet. Courses written in Uzbek say so.
  const title = lang === "uz" ? `${lesson.title} — ${skillLabel} darsi` : `${lesson.title} — ${skillLabel} Lesson`;
  const description =
    lesson.summary?.trim().slice(0, 200) ||
    (lang === "uz"
      ? `${lesson.title}: ${skillLabel} boʻyicha dars. Imora kursining bir qismi.`
      : `${lesson.title}: a structured ${skillLabel} lesson covering key strategies and examples. Part of the Imora ${skillLabel} course.`);
  const url = `${SITE_URL}/courses/${skill}/${courseId}/${lessonId}`;

  return {
    title,
    description,
    alternates: { canonical: url },
    openGraph: {
      images: ogImages, title: `${title} | Imora`, description, url, locale: OG_LOCALE[lang] },
  };
}

// Auth-aware freemium: paid courses call cookies() via canAccessCourse.
// Must be force-dynamic — with `revalidate` (ISR) Next 16 throws
// DYNAMIC_SERVER_USAGE when cookies() runs during static generation, and
// caching locked lesson HTML would also leak Pro content via CDN.
export const dynamic = "force-dynamic";

interface Params {
  params: Promise<{ skill: string; courseId: string; lessonId: string }>;
}

export default async function LessonPage({ params }: Params) {
  const { skill, courseId, lessonId } = await params;
  const found = await getViewerLesson(skill, courseId, lessonId);
  if (!found) notFound();

  // Gate before loading MDX body — locked courses never pay for lesson fetch
  // and never ship Pro content in the HTML payload.
  const access = await canAccessCourse(skill, courseId);
  if (!access.allowed) {
    return (
      <ProExamGate isFreeContent={false} skillLabel="course lesson">
        {null}
      </ProExamGate>
    );
  }

  const { skill: section, course, lesson, index, prev, next } = found;

  const body = await getLessonBody(skill, courseId, lessonId);
  // Null for every lesson that is not a book chapter, which is almost all of
  // them. When it is set, `<Worked>` and `<Problems>` resolve their citations
  // against it — see `src/components/book/blocks.tsx`.
  const corpus = await getChapterCorpus(courseId, lessonId);
  const mdx =
    body ?? `${lesson.summary}\n\n> The full explanation for this lesson is being prepared — check back shortly.`;

  const SITE = SITE_URL;
  const breadcrumbSchema = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      { "@type": "ListItem", position: 1, name: "Home", item: SITE },
      { "@type": "ListItem", position: 2, name: "Courses", item: `${SITE}/courses` },
      { "@type": "ListItem", position: 3, name: section.title, item: `${SITE}/courses/${skill}` },
      { "@type": "ListItem", position: 4, name: course.title, item: `${SITE}/courses/${skill}/${courseId}` },
      { "@type": "ListItem", position: 5, name: lesson.title, item: `${SITE}/courses/${skill}/${courseId}/${lessonId}` },
    ],
  };

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdString(breadcrumbSchema) }} />
      <LessonShell
        skill={skill as SkillKey}
        courseId={courseId}
        lessonId={lessonId}
        courseTitle={course.title}
        lessonTitle={lesson.title}
        index={index}
        lessons={course.lessons.map((l) => ({ slug: l.slug, title: l.title }))}
        prev={prev ? { slug: prev.slug, title: prev.title } : null}
        next={next ? { slug: next.slug, title: next.title } : null}
        quiz={lesson.quiz}
        sources={getLessonSources(skill, courseId, lessonId)}
        courseLang={course.lang}
        courseSubject={course.subject}
        isFreeContent={access.isFree}
        beats={splitLessonBeats(mdx).map((beat, i) => (
          <Fragment key={i}>
            {/* A beat is one titled section, so it introduces itself. The one
                exception is a section too long to hand over whole: that
                continuation opens with no heading of its own, and without this
                line the reader presses Continue and lands mid-idea on "Also,
                …". It names the section they are still inside. */}
            {beat.continued && (
              <p className="lesson-continued">
                {beat.heading} <span>{course.lang ? "davomi" : "continued"}</span>
              </p>
            )}
            <LessonBody source={beat.mdx} corpus={corpus ?? undefined} />
          </Fragment>
        ))}
      />
    </>
  );
}
