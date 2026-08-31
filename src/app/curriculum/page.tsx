import type { Metadata } from "next";
import Navbar from "@/components/Navbar";
import CurriculumPath from "./curriculum-path";

export const metadata: Metadata = {
  title: "IELTS Curriculum — Imora",
  description:
    "A structured IELTS path: how the exam works, then Listening, Reading, Writing and Speaking in order.",
};

export default function CurriculumPage() {
  return (
    <div className="min-h-screen bg-background text-foreground min-[1120px]:h-dvh min-[1120px]:max-h-dvh min-[1120px]:overflow-hidden">
      <Navbar />

      <main className="flex h-full min-h-0 w-full flex-col px-3 pt-3 pb-[calc(env(safe-area-inset-bottom)+5.75rem)] min-[1120px]:p-3">
        <h1 className="sr-only">IELTS Curriculum</h1>
        <CurriculumPath />
      </main>
    </div>
  );
}
