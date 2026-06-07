import { redirect } from "next/navigation";

import { getCambridgeTest } from "@/data/cambridge/queries";

import { WritingExam } from "./writing-exam";

interface WritingPageProps {
  searchParams: Promise<{
    book?: string | string[];
    test?: string | string[];
    part?: string | string[];
  }>;
}

function pick(value: string | string[] | undefined): string | null {
  if (Array.isArray(value)) return value[0] ?? null;
  return value ?? null;
}

export default async function WritingExamPage({ searchParams }: WritingPageProps) {
  const params = await searchParams;
  const bookId = pick(params.book);
  const testParam = pick(params.test);

  if (!bookId || !testParam) {
    redirect("/tests");
  }

  const testNumber = Number(testParam);
  if (!Number.isFinite(testNumber) || testNumber < 1) {
    redirect("/tests");
  }

  const test = await getCambridgeTest(bookId, testNumber);

  if (!test || !Array.isArray(test.writing) || test.writing.length !== 2) {
    redirect("/tests");
  }

  const partParam = pick(params.part);
  let restrictToTask: 1 | 2 | undefined;
  if (partParam !== null) {
    const n = Number(partParam);
    if (n === 1 || n === 2) {
      restrictToTask = n;
    }
  }

  return <WritingExam test={test} restrictToTask={restrictToTask} />;
}
