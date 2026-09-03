"use client";

import { useSyncExternalStore } from "react";

import type { Field, Job } from "@/data/kasb/it";
import * as intentStore from "@/lib/kasb/intent";
import { JobPanel } from "../job-panel";

/** The standalone page's client half: the same panel, wired to the intent store. */
export function JobPage({ field, job }: { field: Field; job: Job }) {
  const intents = useSyncExternalStore(
    intentStore.subscribe,
    intentStore.getSnapshot,
    intentStore.getServerSnapshot,
  );
  return (
    <JobPanel
      field={field}
      job={job}
      intent={intents[job.id] ?? null}
      onIntent={(v) => intentStore.setIntent(job.id, v)}
      variant="page"
    />
  );
}
