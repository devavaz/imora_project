import { Suspense } from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { getMiniReadingExam, listMiniReadingTests } from "@/lib/content/mini-tests";
import { forClientExam } from "@/lib/exam-client";
import ExamLoading from "@/app/tests/(exam)/loading";
import { MiniReadingExam } from "./mini-reading-exam";

import { SITE_URL } from "@/lib/seo";
type Props = { params: Promise<{ id: string }> };

// Rendered on first visit and cached, rather than ~600 pages at build time.
// An unknown id still 404s: the loader only opens ids in the index.
export function generateStaticParams() {
  return [];
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id } = await params;
  const t = listMiniReadingTests().find((r) => r.id === id);
  if (!t) return {};
  return {
    title: `${t.title} — IELTS Reading Mini Test`,
    description: `A single-passage IELTS Reading test: “${t.title}”, ${t.questionCount} questions in 20 minutes, marked the moment you submit.`,
    alternates: { canonical: `${SITE_URL}/mini-tests/reading/${t.id}` },
  };
}

/**
 * One reading mini test in the test-day reading shell. The test is a
 * one-passage `CambridgeTest`, so `ReadingExam` runs it as "Part 1" on the
 * single-passage clock, and Submit goes to `/api/exams/submit` like any paper.
 */
export default async function MiniReadingPage({ params }: Props) {
  const { id } = await params;
  const test = await getMiniReadingExam(id);
  if (!test) notFound();
  return (
    <Suspense fallback={<ExamLoading />}>
      <MiniReadingExam
        test={forClientExam(test)}
        testLabel={`Mini test · ${test.reading[0].title}`}
      />
    </Suspense>
  );
}
