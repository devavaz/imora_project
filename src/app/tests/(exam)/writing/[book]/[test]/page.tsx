import { Suspense } from "react";
import { notFound } from "next/navigation";

import { getCambridgeCatalog, getCambridgeTest } from "@/data/cambridge/queries";

import { WritingExamFromQuery } from "./exam-from-query";

// Statically generated per book/test at build, revalidated hourly. Navigating
// here from /tests is a prefetched CDN hit — no server render, no skeleton.
export const revalidate = 3600;

export async function generateStaticParams() {
  try {
    const { tests } = await getCambridgeCatalog();
    return tests
      .filter((t) => Array.isArray(t.data.writing) && t.data.writing.length === 2)
      .map((t) => ({ book: t.book_id, test: String(t.test_number) }));
  } catch {
    return [];
  }
}

interface Props {
  params: Promise<{ book: string; test: string }>;
}

export default async function WritingExamPage({ params }: Props) {
  const { book, test } = await params;
  const testNumber = Number(test);
  if (!Number.isFinite(testNumber) || testNumber < 1) notFound();

  const data = await getCambridgeTest(book, testNumber);
  if (!data || !Array.isArray(data.writing) || data.writing.length !== 2) notFound();

  return (
    <Suspense fallback={null}>
      <WritingExamFromQuery test={data} />
    </Suspense>
  );
}
