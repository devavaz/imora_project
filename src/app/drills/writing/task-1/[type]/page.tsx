import type { Metadata } from "next";
import { notFound } from "next/navigation";
import TaskTypePlayer from "@/components/drills/productive/task-player";
import { findTaskType, taskTypes } from "@/data/drills/productive/task-types";
import { taskTypeContent } from "@/data/drills/productive/session";
import { canUseProFeature } from "@/lib/pro/session";
import { freeWritingContent } from "@/lib/pro/writing";

import { SITE_URL } from "@/lib/seo";
type Params = { type: string };

export function generateStaticParams(): Params[] {
  return taskTypes(1).map((t) => ({ type: t.slug }));
}

export async function generateMetadata({ params }: { params: Promise<Params> }): Promise<Metadata> {
  const { type } = await params;
  const def = findTaskType(1, type);
  if (!def) return {};
  return {
    title: `${def.label} — IELTS Writing Task 1`,
    description: def.blurb,
    alternates: { canonical: `${SITE_URL}/drills/writing/task-1/${def.slug}` },
  };
}

export default async function WritingTask1Page({ params }: { params: Promise<Params> }) {
  const { type } = await params;
  const def = findTaskType(1, type);
  if (!def) notFound();
  // Resolved here so the corpus never reaches the browser: `session.ts` reads
  // `task-content.ts`, which barrels every set on the paper. The page reads
  // the session for the Pro gate, so it renders per request.
  // Free readers get the type's first topic; the rest arrive emptied.
  const content = await taskTypeContent(1, def.slug);
  const isPro = await canUseProFeature();
  return <TaskTypePlayer type={def} content={isPro ? content : freeWritingContent(content)} isPro={isPro} />;
}
