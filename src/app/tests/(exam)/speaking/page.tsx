import { Suspense } from "react";
import { SpeakingExam } from "./speaking-exam";

export default function SpeakingExamPage() {
  return (
    <Suspense fallback={null}>
      <SpeakingExam />
    </Suspense>
  );
}
