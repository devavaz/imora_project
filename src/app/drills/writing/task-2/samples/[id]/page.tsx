import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";

import MarkedSample from "@/components/writing/marked-sample";
import { findTaskType } from "@/data/drills/productive/task-types";
import {
  allWritingSamples,
  getWritingSample,
  sampleText,
  writingSampleIds,
} from "@/data/writing/samples";
import {
  countWords,
  overallFromCriteria,
  writingWordMinimum,
} from "@/lib/ielts-rubric";
import { ogImages } from "@/lib/og";
import { canUseProFeature } from "@/lib/pro/session";
import { freeWritingSampleIds } from "@/lib/pro/writing";

import { SITE_URL } from "@/lib/seo";
type Params = { id: string };

export function generateStaticParams(): Params[] {
  return writingSampleIds().map((id) => ({ id }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<Params>;
}): Promise<Metadata> {
  const { id } = await params;
  const sample = getWritingSample(id);
  if (!sample) return {};
  const url = `${SITE_URL}/drills/writing/task-2/samples/${sample.id}`;
  const band = overallFromCriteria(sample.criteria.map((c) => c.band));
  // The root layout's template appends "| Imora" to `title`; Open Graph gets
  // no template, so it carries the suffix itself.
  const title = `Band ${band.toFixed(1)} Task 2 sample, marked`;
  return {
    title,
    description: `${sample.prompt} A model answer with every mark explained — errors, linking, paraphrase — and the grammar lesson behind each error.`,
    alternates: { canonical: url },
    openGraph: { images: ogImages, title: `${title} | Imora`, url },
  };
}

/**
 * One marked Task 2 sample.
 *
 * The essay and its marks are the page; everything the client needs beyond
 * them is resolved here and handed down as props. The word count in
 * particular is the examiner's own rule (`countWords`), not a `split(" ")` in
 * the browser.
 *
 * `task-content` was imported here once, for the band-5.5/band-7 pair the old
 * layout showed under the essay. That section is gone and so is the import:
 * it pulls in every Task 1 and Task 2 topic set, which is the barrel this
 * codebase keeps re-learning not to ship (see the barrel rule in CLAUDE.md).
 *
 * No `<Navbar />`, and no page wrapper either: `SampleShell` owns the surface
 * and escapes the sidebar gutter itself, the way the lesson and exam shells
 * do. A wrapper painting `bg-background` behind it would put the app's grey
 * back around the paper on any viewport the shell does not fill.
 */
export default async function MarkedSamplePage({
  params,
}: {
  params: Promise<Params>;
}) {
  const { id } = await params;
  const sample = getWritingSample(id);
  if (!sample) notFound();
  // The first sample of each type is free; the hub marks the rest Pro.
  if (!freeWritingSampleIds(allWritingSamples()).has(id) && !(await canUseProFeature())) {
    redirect("/drills/writing?tab=task-2");
  }

  const type = findTaskType(2, sample.type);

  return (
    <MarkedSample
      sample={sample}
      wordCount={countWords(sampleText(sample))}
      wordMinimum={writingWordMinimum("Task 2")}
      typeHref={`/drills/writing/task-2/${sample.type}`}
      typeLabel={type?.label ?? "Task 2"}
    />
  );
}
