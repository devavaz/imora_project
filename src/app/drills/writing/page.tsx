import type { Metadata } from "next";
import Navbar from "@/components/Navbar";
import { ProductiveHub, type SampleLink, type WritingTab } from "../productive-hub";
import { findTaskType, TASK1_TYPES, TASK2_TYPES } from "@/data/drills/productive/task-types";
import { sessionSize } from "@/data/drills/productive/session";
import { allWritingSamples } from "@/data/writing/samples";
import { overallFromCriteria } from "@/lib/ielts-rubric";
import { ogImages } from "@/lib/og";

export const metadata: Metadata = {
  title: "IELTS Writing Drills | Imora",
  description:
    "Every Task 1 and Task 2 question type as a drill, each ending in the language that type actually needs — and, on Task 2, a timed introduction of your own.",
  alternates: { canonical: "https://imora.uz/drills/writing" },
  openGraph: {
    images: ogImages,
    title: "IELTS Writing Drills | Imora",
    description: "Task 1 and Task 2 question types as instant-check drills.",
    url: "https://imora.uz/drills/writing",
  },
};

const TABS: WritingTab[] = ["task-1", "task-2"];

/**
 * Questions per type, counted here for the same reason the samples are
 * resolved here: `sessionSize` reads `task-content.ts`, and the hub is a
 * client component. Fourteen integers travel instead of the corpus.
 */
function typeSizes(): Record<string, number> {
  const out: Record<string, number> = {};
  for (const t of [...TASK1_TYPES, ...TASK2_TYPES]) {
    out[`${t.task}:${t.slug}`] = sessionSize(t.task, t.slug);
  }
  return out;
}

/**
 * The marked samples, resolved here so the corpus never reaches the browser.
 * The band is the mean of the four criteria — derived, exactly as the sample
 * page derives it, so the strip and the essay can never disagree.
 */
function sampleLinks(): SampleLink[] {
  return allWritingSamples().map((s) => ({
    id: s.id,
    type: s.type,
    typeLabel: findTaskType(2, s.type)?.label ?? "Task 2",
    band: overallFromCriteria(s.criteria.map((c) => c.band)),
  }));
}

export default async function WritingDrillsPage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string }>;
}) {
  const { tab } = await searchParams;
  const active: WritingTab = TABS.includes(tab as WritingTab) ? (tab as WritingTab) : "task-1";
  return (
    <div className="min-h-screen bg-background text-foreground flex-col transition-colors duration-300">
      <Navbar />
      <ProductiveHub skill="writing" tab={active} samples={sampleLinks()} sizes={typeSizes()} />
    </div>
  );
}
