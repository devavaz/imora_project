"use client";

import { useQuery } from "@tanstack/react-query";

import { ProPreviewLock } from "@/components/ProPreviewLock";
import { UniversityList } from "@/components/admission/UniversityList";
import { UniversityListSkeleton } from "@/components/admission/university-list-skeleton";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/context/AuthContext";
import { usePro } from "@/hooks/usePro";
import type { UniListRow } from "@/lib/admission/university-row";
import {
  LockedError,
  fetchUniversities,
  universitiesUrl,
} from "@/components/admission/universities-api";

type ListResponse = { rows: UniListRow[]; sample: boolean; today: string };

const PAYWALL = {
  title: "The universities list is Pro",
  description:
    "Entry band, tuition and the next application deadline for every university, in one comparable list.",
};

/**
 * The list half of `/admission/universities`, decided in the browser.
 *
 * The page is static (ISR), so it cannot know who is looking: it renders the
 * six-row free preview for everyone, and this swaps it for the full list once
 * the reader is known to be Pro. The rows come from `/api/admission/universities`,
 * which runs the same `canUseProFeature()` the page used to run on every
 * request — the client's Pro flag only decides whether to ask, the server
 * decides whether to answer, and a 403 lands on the paywall.
 *
 * Why this is fast to re-open: the page itself is prefetched static bytes,
 * and the rows sit in react-query's memory under a long `staleTime`, so a
 * second visit in the same session renders the full list on its first frame
 * with no request at all; across reloads the browser's `max-age` copy answers.
 *
 * States, in order a Pro reader meets them on a cold load:
 *   access unknown → the blurred preview with no paywall card (this is also
 *                    the static HTML, so crawlers get the hero and six rows)
 *   Pro, fetching  → the list skeleton, the same one `loading.tsx` shows
 *   Pro, loaded    → the full list
 * A free or signed-out reader goes from "unknown" to the paywall over the
 * preview that was already on screen — nothing moves.
 */
export function UniversitiesGate({
  preview,
  sample,
  today,
}: {
  /** The first rows of the list, trimmed — all a static page may carry. */
  preview: UniListRow[];
  sample: boolean;
  /** For the preview only; the full list uses the `today` the API sends. */
  today: string;
}) {
  const { user } = useAuth();
  const { isPro, loading, failed } = usePro();
  const uid = user?.uid ?? "";
  /* Ask when the profile says Pro, when the profile read failed (this reader
     may well be Pro — let the server say), and always in development, where
     `canUseProFeature()` lets everyone in. */
  const mayAsk = !loading && (isPro || failed || process.env.NODE_ENV === "development");

  const list = useQuery({
    queryKey: ["admission-universities", uid],
    queryFn: ({ signal }) => fetchUniversities<ListResponse>(universitiesUrl(uid), signal),
    enabled: mayAsk,
    // The corpus changes with a deploy; a deadline override is the only
    // runtime change and the route's `max-age` already bounds it at 5 minutes.
    staleTime: 30 * 60 * 1000,
    gcTime: 60 * 60 * 1000,
    retry: (count, err) => !(err instanceof LockedError) && count < 1,
  });

  if (list.data) {
    return <UniversityList universities={list.data.rows} sample={list.data.sample} today={list.data.today} />;
  }

  const previewList = <UniversityList universities={preview} sample={sample} today={today} />;

  if (loading) {
    return (
      <ProPreviewLock {...PAYWALL} checking>
        {previewList}
      </ProPreviewLock>
    );
  }

  if (mayAsk && list.isPending) return <UniversityListSkeleton />;

  if (list.isError && !(list.error instanceof LockedError)) {
    return (
      <div className="pane px-6 py-16 text-center">
        <p className="text-sm text-muted-foreground">We couldn&rsquo;t load the universities.</p>
        <Button variant="outline" className="mt-4" onClick={() => void list.refetch()}>
          Try again
        </Button>
      </div>
    );
  }

  return <ProPreviewLock {...PAYWALL}>{previewList}</ProPreviewLock>;
}
