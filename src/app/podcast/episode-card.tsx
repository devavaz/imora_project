"use client";

import Link from "next/link";
import { Clock, CheckCircle } from "@phosphor-icons/react";

import { useCompletedEpisodes } from "@/lib/completed-episodes";
import { SHOW_META, type ListenEpisode, type ShowKey } from "@/data/bbc/queries";
import { Badge } from "@/components/ui/badge";
import { CARD_CHIP } from "@/components/ProPaywall";
import { Pagination } from "@/components/ui/pagination";
import { buildPodcastListPath, withListReturn } from "@/lib/list-return";

/** Per-show badge tint — mirrors the tests-card category chips. */
const SHOW_BADGE: Record<ShowKey, string> = {
  "6min": "border-sky-500/30 bg-sky-500/10 text-sky-700",
  news: "border-rose-500/30 bg-rose-500/10 text-rose-700",
  work: "border-violet-500/30 bg-violet-500/10 text-violet-700",
  conversations: "border-amber-500/30 bg-amber-500/10 text-amber-700",
};

export function PodcastPagination({
  page,
  totalPages,
  activeShow,
}: {
  page: number;
  totalPages: number;
  activeShow: ShowKey | "all";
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
  showBadge = false,
}: {
  ep: ListenEpisode;
  /** Hub URL (show + page) so Back restores list position. */
  listHref: string;
  /** Show the color-coded show badge (only useful in the mixed "All" feed). */
  showBadge?: boolean;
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
      <div className={`flex items-center gap-2 ${showBadge ? "justify-between" : "justify-end"}`}>
        {showBadge && (
          <Badge variant="outline" className={`${CARD_CHIP} ${SHOW_BADGE[ep.show]}`}>
            {SHOW_META[ep.show].shortLabel}
          </Badge>
        )}
        <span className="shrink-0 inline-flex items-center gap-1 text-[11px] font-mono text-muted-foreground">
          <Clock size={11} weight="regular" /> {mmss(ep.durationSec)}
        </span>
      </div>
      <div className="mt-2 flex items-center gap-2">
        <h2 className="text-sm font-semibold text-foreground truncate">{ep.title}</h2>
        {isDone && (
          <CheckCircle size={15} weight="fill" className="shrink-0 text-emerald-500" />
        )}
      </div>
      <p className="mt-0.5 text-xs text-muted-foreground leading-relaxed line-clamp-2">
        {ep.summary}
      </p>
      {ep.date && (
        <p className="mt-2 text-[11px] text-muted-foreground/60">{ep.date}</p>
      )}
    </Link>
  );
}
