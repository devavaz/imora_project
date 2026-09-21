import type { Metadata } from "next";
import { notFound } from "next/navigation";
import TaskTypePlayer from "@/components/drills/productive/task-player";
import { findTaskType, taskTypes } from "@/data/drills/productive/task-types";
import { taskTypeContent } from "@/data/drills/productive/session";

type Params = { type: string };

export function generateStaticParams(): Params[] {
  return taskTypes(1).map((t) => ({ type: t.slug }));
}

export async function generateMetadata({ params }: { params: Promise<Params> }): Promise<Metadata> {
  const { type } = await params;
  const def = findTaskType(1, type);
  if (!def) return {};
  return {
    title: `${def.label} — IELTS Writing Task 1 | Imora`,
    description: def.blurb,
    alternates: { canonical: `https://imora.uz/drills/writing/task-1/${def.slug}` },
  };
}

export default async function WritingTask1Page({ params }: { params: Promise<Params> }) {
  const { type } = await params;
  const def = findTaskType(1, type);
  if (!def) notFound();
  // Resolved here so the corpus never reaches the browser: `session.ts` reads
  // `task-content.ts`, which barrels every set on the paper. This page is
  // statically generated, so the slice is built once at build time.
  return <TaskTypePlayer type={def} content={await taskTypeContent(1, def.slug)} />;
}
