"use client";

import Link from "next/link";
import { ArrowRight, Signpost, Target } from "@phosphor-icons/react";
import { useQuery } from "@tanstack/react-query";
import { useSyncExternalStore } from "react";

import { say } from "@/data/kasb/layout";
import type { Bilingual, JobKind, Lang } from "@/data/kasb/layout";
import * as langStore from "@/lib/kasb/lang";

/** Mirrors `ShortlistEntry` in `lib/kasb/shortlist`, which is server-only. */
type ShortlistJob = {
  id: string;
  name: Bilingual;
  kind: JobKind;
  fieldSlug: string;
  fieldLabel: string;
  href: string;
  intent: "goal" | "interested";
};

type Shortlist = { jobs: ShortlistJob[]; total: number };

const SHOWN = 4;

/**
 * The jobs this reader marked on the career map, on their dashboard.
 *
 * `/kasb` is 52 fields and 823 plates, and until now a reader who found the
 * two they cared about had nowhere to put them — the marks sat in one device's
 * localStorage and no other screen in the product knew they existed. This is
 * the other end of that: the shelf, where the marks are worth something.
 *
 * Fetched after paint rather than awaited in the page. It is one document read
 * on the server, but the dashboard's first frame should not wait on a card that
 * most accounts have nothing in yet — and an account with no marks renders
 * nothing at all, so `/home` is unchanged for everyone who has not been to the
 * map. That is deliberate: an empty "you have not saved anything" card is a
 * permanent advertisement occupying a column.
 */
export default function ShortlistCard({ signedIn }: { signedIn: boolean }) {
  const { data } = useQuery<Shortlist>({
    queryKey: ["kasb-shortlist"],
    enabled: signedIn,
    staleTime: 60_000,
    queryFn: async () => {
      const res = await fetch("/api/kasb/shortlist", { credentials: "same-origin" });
      if (!res.ok) throw new Error("shortlist");
      return (await res.json()) as Shortlist;
    },
  });

  // The map's own language choice follows the reader here — these are the same
  // job names, and reading them in Uzbek on one screen and English on the next
  // would look like two different lists.
  const lang = useSyncExternalStore(
    langStore.subscribe,
    langStore.getSnapshot,
    langStore.getServerSnapshot,
  ) as Lang;

  const jobs = data?.jobs ?? [];
  if (jobs.length === 0) return null;

  const shown = jobs.slice(0, SHOWN);
  const more = (data?.total ?? jobs.length) - shown.length;

  return (
    <div className="pane overflow-hidden">
      <div className="flex items-center justify-between px-6 pt-6 pb-4 max-md:px-3.5 max-md:pt-3.5 max-md:pb-3">
        <div className="flex items-center gap-2">
          <Signpost size={15} weight="duotone" className="text-primary max-md:size-[13px]" />
          <span className="text-[10px] font-bold uppercase tracking-wider text-muted max-md:text-[9px]">
            Your shortlist
          </span>
        </div>
        <span className="tag">{data?.total ?? jobs.length}</span>
      </div>

      <ul className="flex flex-col">
        {shown.map((job) => (
          <li key={job.id}>
            <Link
              href={job.href}
              className="flex items-center gap-3 border-t border-border/30 px-6 py-3 transition-colors hover:bg-surface max-md:px-3.5 max-md:py-2.5"
            >
              <span className="min-w-0 flex-1">
                <span className="flex items-center gap-1.5">
                  {job.intent === "goal" && (
                    <Target
                      size={12}
                      weight="fill"
                      className="shrink-0 text-primary"
                      aria-label="Goal"
                    />
                  )}
                  <span className="truncate text-[13px] font-bold text-foreground max-md:text-xs">
                    {say(job.name, lang)}
                  </span>
                </span>
                <span className="mt-0.5 block truncate text-[11px] text-muted">
                  {job.fieldLabel}
                </span>
              </span>
              <ArrowRight size={12} weight="bold" className="shrink-0 text-muted" />
            </Link>
          </li>
        ))}
      </ul>

      <Link
        href="/kasb"
        className="flex items-center justify-between border-t border-border/30 px-6 py-3 text-xs font-bold text-foreground transition-colors hover:bg-surface max-md:px-3.5 max-md:py-2.5"
      >
        {more > 0 ? `${more} more on the map` : "Back to the map"}
        <ArrowRight size={12} weight="bold" />
      </Link>
    </div>
  );
}
