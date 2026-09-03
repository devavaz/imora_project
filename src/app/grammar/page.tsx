import type { Metadata } from "next";
import type { ReactNode } from "react";
import Navbar from "@/components/Navbar";
import { LessonBody } from "@/components/lesson/mdx-body";
import { readCurriculumBody, writtenCurriculumIds } from "@/data/curriculum/bodies.server";
import { splitBeats } from "@/data/curriculum/beats";
import { readCurriculumPractice } from "@/data/curriculum/practice.server";
import GrammarPath from "./path";
import { NODES } from "./nodes";
import type { Exercise } from "@/lib/exercises/types";

export const metadata: Metadata = {
  title: "IELTS Grammar — Imora",
  description:
    "IELTS uchun grammatika: gap qurilishidan akademik ohanggacha. Har bir dars qaysi bo'limda ball keltirishini aytadi.",
};

export default function CurriculumPage() {
  // MDX compiles on the server; the board is a client component, so the
  // rendered nodes are handed down as props. Only written lessons are here —
  // the rest fall back to the stage's placeholder.
  //
  // A body arrives already cut into beats — the pieces the read screen reveals
  // one at a time. The cut has to happen here, on the source: `LessonBody`
  // compiles to an opaque ReactNode and no client component can take one apart.
  const written = new Set(writtenCurriculumIds());
  const bodies: Record<string, ReactNode[]> = {};
  const practice: Record<string, Exercise[]> = {};
  for (const node of NODES) {
    if (!written.has(node.id)) continue;
    const source = readCurriculumBody(node.id);
    if (!source) continue;
    bodies[node.id] = splitBeats(source).map((beat, i) => (
      <LessonBody key={i} source={beat} />
    ));
    // Exercises ride down with the body: they are small, and a node with a
    // body but no practice is a valid (if weaker) lesson.
    const exercises = readCurriculumPractice(node.id);
    if (exercises.length > 0) practice[node.id] = exercises;
  }

  return (
    <div className="min-h-screen bg-background text-foreground min-[1120px]:h-dvh min-[1120px]:max-h-dvh min-[1120px]:overflow-hidden">
      <Navbar />

      <main className="flex h-full min-h-0 w-full flex-col px-3 pt-3 pb-[calc(env(safe-area-inset-bottom)+5.75rem)] min-[1120px]:p-3">
        <h1 className="sr-only">IELTS Grammar Curriculum</h1>
        <GrammarPath bodies={bodies} practice={practice} />
      </main>
    </div>
  );
}
