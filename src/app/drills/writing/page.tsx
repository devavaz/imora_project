import type { Metadata } from "next";
import Navbar from "@/components/Navbar";
import { ProductiveHub, type SampleLink, type WritingTab } from "../productive-hub";
import { findTaskType, TASK1_TYPES, TASK2_TYPES } from "@/data/drills/productive/task-types";
import { sessionSize } from "@/data/drills/productive/session";
import { allWritingSamples } from "@/data/writing/samples";
import { overallFromCriteria } from "@/lib/ielts-rubric";
import { ogImages } from "@/lib/og";
import { canUseProFeature } from "@/lib/pro/session";
import { freeWritingSampleIds } from "@/lib/pro/writing";

import { SITE_URL } from "@/lib/seo";
export const metadata: Metadata = {
  title: "IELTS Writing Drills",
  description:
    "Every Task 1 and Task 2 question type as a drill, each ending in the language that type actually needs — and, on Task 2, a timed introduction of your own.",
  alternates: { canonical: `${SITE_URL}/drills/writing` },
  openGraph: {
    images: ogImages,
    title: "IELTS Writing Drills | Imora",
    description: "Task 1 and Task 2 question types as instant-check drills.",
    url: `${SITE_URL}/drills/writing`,
  },
};

const TABS: WritingTab[] = ["task-1", "task-2"];

/**
 * Questions per type, counted here for the same reason the samples are
 * resolved here: `sessionSize` reads the corpus, and the hub is a client
 * component. Twelve integers travel instead of 1.1MB of charts and prompts.
 *
 * It is `async` because the corpus is now loaded through a `() => import(…)`
 * registry rather than statically — see the head of `session.ts`. The two
 * task modules load once between them, not once per type.
 */
async function typeSizes(): Promise<Record<string, number>> {
  const types = [...TASK1_TYPES, ...TASK2_TYPES];
  const sizes = await Promise.all(types.map((t) => sessionSize(t.task, t.slug)));
  return Object.fromEntries(types.map((t, i) => [`${t.task}:${t.slug}`, sizes[i]!]));
}

/**
 * The marked samples, resolved here so the corpus never reaches the browser.
 * The band is the mean of the four criteria — derived, exactly as the sample
 * page derives it, so the strip and the essay can never disagree.
 */
function sampleLinks(isPro: boolean): SampleLink[] {
  const free = freeWritingSampleIds(allWritingSamples());
  return allWritingSamples().map((s) => ({
    id: s.id,
    type: s.type,
    typeLabel: findTaskType(2, s.type)?.label ?? "Task 2",
    band: overallFromCriteria(s.criteria.map((c) => c.band)),
    isFree: free.has(s.id),
    locked: !isPro && !free.has(s.id),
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
      <ProductiveHub
        skill="writing"
        tab={active}
        samples={sampleLinks(await canUseProFeature())}
        sizes={await typeSizes()}
      />
    </div>
  );
}
