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
import {
  splitBeats,
  COURSE_BEAT_MAX_WORDS,
  COURSE_BEAT_MIN_WORDS,
} from "@/data/curriculum/beats";
import { ogImages } from "@/lib/og";

interface LessonPageProps {
  params: Promise<{ skill: string; courseId: string; lessonId: string }>;
}

export async function generateMetadata({ params }: LessonPageProps): Promise<Metadata> {
  const { skill, courseId, lessonId } = await params;
  const found = await getViewerLesson(skill, courseId, lessonId);
  if (!found) return { title: "Lesson | Imora" };

  const { lesson } = found;
  const skillLabel = skillSeoLabel(skill);
  const title = `${lesson.title} — ${skillLabel} Lesson`;
  const description = `${lesson.title}: a structured ${skillLabel} lesson covering key strategies and examples. Part of the Imora ${skillLabel} course.`;
  const url = `https://imora.uz/courses/${skill}/${courseId}/${lessonId}`;

  return {
    title,
    description,
    alternates: { canonical: url },
    openGraph: {
      images: ogImages, title: `${title} | Imora`, description, url },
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
  const mdx =
    body ?? `${lesson.summary}\n\n> The full explanation for this lesson is being prepared — check back shortly.`;

  const SITE = "https://imora.uz";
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
        skillTitle={section.title}
        courseTitle={course.title}
        lessonTitle={lesson.title}
        minutes={lesson.minutes}
        index={index}
        total={course.lessons.length}
        lessons={course.lessons.map((l) => ({ slug: l.slug, title: l.title }))}
        prev={prev ? { slug: prev.slug, title: prev.title } : null}
        next={next ? { slug: next.slug, title: next.title } : null}
        quiz={lesson.quiz}
        sources={getLessonSources(skill, courseId, lessonId)}
        courseLang={course.lang}
        courseSubject={course.subject}
        isFreeContent={access.isFree}
        beats={splitBeats(mdx, {
          maxWords: COURSE_BEAT_MAX_WORDS,
          minWords: COURSE_BEAT_MIN_WORDS,
        }).map((beat, i) => (
          <LessonBody key={i} source={beat} />
        ))}
      />
    </>
  );
}
