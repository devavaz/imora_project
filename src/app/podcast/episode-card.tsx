"use client";

import Link from "next/link";
import { useEffect } from "react";
import { Clock, CheckCircle } from "@phosphor-icons/react";

import { syncCompletedEpisodes, useCompletedEpisodes } from "@/lib/completed-episodes";
import { SHOW_META, type ListenEpisodeSummary, type ShowKey } from "@/data/bbc/meta";
import { Badge } from "@/components/ui/badge";
import { CARD_CHIP, FreeBadge, ProBadge } from "@/components/ProPaywall";
import { Pagination } from "@/components/ui/pagination";
import { buildPodcastListPath, withListReturn } from "@/lib/list-return";
import { pricingHref } from "@/lib/pro/return-path";
import { canAccess } from "@/lib/pro/access";
import { usePro } from "@/hooks/usePro";
import { usePathname } from "next/navigation";

/**
 * Per-show identity. The hue rides on the text and a leading dot only — the
 * filled+bordered chips this replaced put four saturated blocks in a grid.
 */
const SHOW_BADGE: Record<ShowKey, string> = {
  "6min": "text-sky-600",
  news: "text-rose-600",
  work: "text-violet-600",
  conversations: "text-amber-600",
  easy: "text-emerald-600",
  vocab: "text-teal-600",
};

/**
 * Pull the account's finished episodes into this device, once per hub paint
 * (TTL-guarded inside the store, so a second render costs nothing).
 *
 * A component rather than an effect inside `EpisodeCard`: the hub is a server
 * component and the reconcile is one request for the whole page, not one per
 * card. Renders nothing.
 */
export function EpisodeCompletionSync() {
  useEffect(() => {
    void syncCompletedEpisodes();
  }, []);
  return null;
}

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
  isFree = false,
}: {
  ep: ListenEpisodeSummary;
  /** Hub URL (show + page) so Back restores list position. */
  listHref: string;
  /** Show the color-coded show badge (only useful in the mixed "All" feed). */
  showBadge?: boolean;
  isFree?: boolean;
}) {
  const done = useCompletedEpisodes();
  const isDone = done.has(ep.id);
  const { isPro } = usePro();
  const locked = !canAccess(isPro, isFree);
  const pathname = usePathname();
  const href = locked
    ? pricingHref(pathname || "/podcast")
    : withListReturn(`/podcast/${ep.id}`, listHref);

  return (
    <Link
      href={href}
      className={`block rounded-lg border border-l-2 bg-card p-4 transition-colors hover:bg-surface/60 ${
        isDone ? "border-black/[0.06] border-l-emerald-500/70" : "border-black/[0.06] border-l-transparent"
      } ${locked ? "opacity-90" : ""}`}
    >
      <div className={`flex items-center gap-2 ${showBadge ? "justify-between" : "justify-end"}`}>
        {showBadge && (
          <Badge variant="outline" className={`${CARD_CHIP} ${SHOW_BADGE[ep.show]}`}>
            {SHOW_META[ep.show].shortLabel}
          </Badge>
        )}
        <span className="flex shrink-0 items-center gap-1.5">
          {locked ? <ProBadge /> : isFree ? <FreeBadge /> : null}
          <span className="inline-flex items-center gap-1 text-[11px] font-mono text-muted-foreground">
            <Clock size={11} weight="regular" /> {mmss(ep.durationSec)}
          </span>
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
