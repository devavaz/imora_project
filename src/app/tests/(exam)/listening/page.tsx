import { redirect } from "next/navigation";

import { getCambridgeTest } from "@/data/cambridge/queries";

import { ListeningExam } from "./listening-exam";

interface ListeningPageProps {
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

export default async function ListeningExamPage({ searchParams }: ListeningPageProps) {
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

  if (!test || !Array.isArray(test.listening) || test.listening.length !== 4) {
    redirect("/tests");
  }

  const partParam = pick(params.part);
  let restrictToSection: 1 | 2 | 3 | 4 | undefined;
  if (partParam !== null) {
    const n = Number(partParam);
    if (n === 1 || n === 2 || n === 3 || n === 4) {
      restrictToSection = n;
    }
  }

  return <ListeningExam test={test} restrictToSection={restrictToSection} />;
}
