import { redirect } from "next/navigation";

import { getCambridgeTest } from "@/data/cambridge/queries";

import { ReadingExam } from "./reading-exam";

interface ReadingPageProps {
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

export default async function ReadingExamPage({ searchParams }: ReadingPageProps) {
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

  if (!test || !Array.isArray(test.reading) || test.reading.length !== 3) {
    redirect("/tests");
  }

  const partParam = pick(params.part);
  let restrictToPart: 1 | 2 | 3 | undefined;
  if (partParam !== null) {
    const n = Number(partParam);
    if (n === 1 || n === 2 || n === 3) {
      restrictToPart = n;
    }
  }

  return <ReadingExam test={test} restrictToPart={restrictToPart} />;
}
