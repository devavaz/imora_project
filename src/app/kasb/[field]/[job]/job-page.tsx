"use client";

import type { Edge, Field } from "@/data/kasb/layout";
import type { TeaserJob } from "@/lib/kasb/body";
import type { KasbSource } from "@/data/kasb/sources-core";
import { useKasbIntent } from "@/hooks/useKasbIntent";
import { JobPanel } from "../job-panel";

/** The standalone page's client half: the same panel, wired to the shortlist. */
export function JobPage({
  field,
  job,
  jobs,
  edges,
  sources,
}: {
  field: Field;
  job: TeaserJob;
  jobs: TeaserJob[];
  edges: Edge[];
  sources: KasbSource[];
}) {
  const { intents, setIntent } = useKasbIntent();
  return (
    <JobPanel
      field={field}
      job={job}
      jobs={jobs}
      edges={edges}
      sources={sources}
      intent={intents[job.id] ?? null}
      onIntent={(v) => setIntent(job.id, v)}
      variant="page"
    />
  );
}
