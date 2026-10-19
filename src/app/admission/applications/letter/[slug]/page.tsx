import type { Metadata } from "next";
import { notFound } from "next/navigation";

import Navbar from "@/components/Navbar";
import { PageShell } from "@/components/PageShell";
import { LessonView } from "@/components/admission/essay/lesson/LessonView";
import { LETTER_LESSONS, LETTER_LESSON_SLUGS, loadLetterLesson } from "@/data/admission/essay";

import { SITE_URL } from "@/lib/seo";
export function generateStaticParams() {
  return LETTER_LESSON_SLUGS.map((slug) => ({ slug }));
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const meta = LETTER_LESSONS.find((l) => l.slug === slug);
  return {
    title: meta ? `${meta.title} — Motivation letter` : "Motivation letter",
    description: meta?.summary,
    alternates: { canonical: `${SITE_URL}/admission/applications/letter/${slug}` },
  };
}

/**
 * A lesson in the motivation-letter course. The body is a `import()` per
 * lesson (see `data/admission/essay/index.ts`), so opening one loads one.
 */
export default async function LetterLessonPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const index = LETTER_LESSONS.findIndex((l) => l.slug === slug);
  if (index < 0) notFound();
  const lesson = await loadLetterLesson(slug);
  if (!lesson) notFound();

  return (
    <div className="min-h-screen bg-background text-foreground">
      <Navbar />
      <PageShell as="main" width="wide">
        <LessonView
          lesson={lesson}
          index={index}
          total={LETTER_LESSONS.length}
          prev={LETTER_LESSONS[index - 1] ?? null}
          next={LETTER_LESSONS[index + 1] ?? null}
        />
      </PageShell>
    </div>
  );
}
