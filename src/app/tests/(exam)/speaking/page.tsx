import { Suspense } from "react";
import { SpeakingExam } from "./speaking-exam";
import { canAccessTestPack } from "@/lib/pro/server";
import { ProExamGate } from "@/components/ProExamGate";

export const dynamic = "force-dynamic";

export default async function SpeakingExamPage({
  searchParams,
}: {
  searchParams: Promise<{ book?: string; test?: string }>;
}) {
  const sp = await searchParams;
  const book = sp.book;
  const testNumber = Number(sp.test);
  if (book && Number.isFinite(testNumber) && testNumber >= 1) {
    const access = await canAccessTestPack(book, testNumber);
    if (!access.allowed) {
      return (
        <ProExamGate isFreeContent={false} skillLabel="Speaking test">
          {null}
        </ProExamGate>
      );
    }
  }

  return (
    <Suspense fallback={null}>
      <SpeakingExam />
    </Suspense>
  );
}
