"use client";

import { useQuery } from "@tanstack/react-query";

import type { KasbSource } from "@/data/kasb/sources-core";
import type { JobBody } from "@/lib/kasb/body";

type Fetched = { body: JobBody; sources: KasbSource[] };

/**
 * A job's paid half, fetched for a reader who may have it.
 *
 * A locked field's pages are built with the body stripped out (see
 * `lib/kasb/body`), so for a Pro reader it has to come back from somewhere —
 * `GET /api/kasb/job`, which applies the same gate on the server.
 *
 * `enabled` is the whole design: the request is made only when the page was
 * actually stripped *and* the account might be allowed. A free reader never
 * fires it, so the paywall costs no round trip, and the 403 that would come
 * back is never the thing the UI waits on.
 *
 * An hour of `staleTime` because a job's research does not change between two
 * plates on the same map, and the reader walks several.
 */
export function useJobBody(
  fieldSlug: string,
  jobId: string,
  enabled: boolean,
): { body: JobBody | null; sources: KasbSource[]; loading: boolean } {
  const { data, isPending } = useQuery({
    queryKey: ["kasb-job-body", fieldSlug, jobId],
    enabled,
    staleTime: 60 * 60 * 1000,
    retry: 1,
    queryFn: async (): Promise<Fetched | null> => {
      const res = await fetch(
        `/api/kasb/job?field=${encodeURIComponent(fieldSlug)}&job=${encodeURIComponent(jobId)}`,
      );
      // A 403 is the honest answer for an account that is not Pro; it is not
      // an error to retry or to surface, it is the paywall the panel is
      // already drawing.
      if (!res.ok) return null;
      const json = (await res.json()) as Partial<Fetched>;
      return json.body ? { body: json.body, sources: json.sources ?? [] } : null;
    },
  });

  return {
    body: data?.body ?? null,
    sources: data?.sources ?? [],
    loading: enabled && isPending,
  };
}
