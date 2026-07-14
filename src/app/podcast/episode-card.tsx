"use client";

import Link from "next/link";
import { Clock, CheckCircle } from "@phosphor-icons/react";

import { useCompletedEpisodes } from "@/lib/completed-episodes";
import type { ListenEpisode, ShowKey } from "@/data/bbc/queries";
import { Pagination } from "@/components/ui/pagination";
import { buildPodcastListPath, withListReturn } from "@/lib/list-return";

export function PodcastPagination({
  page,
  totalPages,
  activeShow,
}: {
  page: number;
  totalPages: number;
  activeShow: ShowKey;
}) {
  function pageHref(p: number) {
    return buildPodcastListPath(activeShow, p);
  }
  return <Pagination page={page} totalPages={totalPages} getHref={pageHref} />;
}

function mmss(s: number) {
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${m}:${String(r).padStart(2, "0")}`;
}

export function EpisodeCard({
  ep,
  listHref,
}: {
  ep: ListenEpisode;
  /** Hub URL (show + page) so Back restores list position. */
  listHref: string;
}) {
  const done = useCompletedEpisodes();
  const isDone = done.has(ep.id);

  return (
    <Link
      href={withListReturn(`/podcast/${ep.id}`, listHref)}
      className={`block rounded-xl border bg-card hover:border-brand-primary/40 hover:shadow-sm transition-all p-4 ${
        isDone ? "border-emerald-300 bg-emerald-50/40 dark:bg-emerald-950/20" : "border-border"
      }`}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <h2 className="text-sm font-semibold text-foreground truncate">{ep.title}</h2>
            {isDone && (
              <CheckCircle size={15} weight="fill" className="shrink-0 text-emerald-500" />
            )}
          </div>
          <p className="mt-0.5 text-xs text-muted-foreground leading-relaxed line-clamp-2">
            {ep.summary}
          </p>
        </div>
        <span className="shrink-0 inline-flex items-center gap-1 text-[11px] font-mono text-muted-foreground mt-0.5">
          <Clock size={11} weight="regular" /> {mmss(ep.durationSec)}
        </span>
      </div>
      {ep.date && (
        <p className="mt-2 text-[11px] text-muted-foreground/60">{ep.date}</p>
      )}
    </Link>
  );
}
