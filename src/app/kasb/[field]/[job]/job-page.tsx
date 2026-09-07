"use client";

import { useSyncExternalStore } from "react";

import type { Edge, Field } from "@/data/kasb/layout";
import type { TeaserJob } from "@/lib/kasb/body";
import type { KasbSource } from "@/data/kasb/sources-core";
import * as intentStore from "@/lib/kasb/intent";
import { JobPanel } from "../job-panel";

/** The standalone page's client half: the same panel, wired to the intent store. */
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
  const intents = useSyncExternalStore(
    intentStore.subscribe,
    intentStore.getSnapshot,
    intentStore.getServerSnapshot,
  );
  return (
    <JobPanel
      field={field}
      job={job}
      jobs={jobs}
      edges={edges}
      sources={sources}
      intent={intents[job.id] ?? null}
      onIntent={(v) => intentStore.setIntent(job.id, v)}
      variant="page"
    />
  );
}
