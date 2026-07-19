import Link from "next/link";
import { LayoutGrid, Timer, Newspaper, Briefcase, MessagesSquare, type LucideIcon } from "lucide-react";

import Navbar from "@/components/Navbar";
import { PageHeader, PageShell } from "@/components/PageShell";
import { getListenEpisodes } from "@/data/bbc/queries";
import { SHOW_META, SHOW_KEYS, toEpisodeSummary, type ShowKey } from "@/data/bbc/meta";
import { buildPodcastListPath } from "@/lib/list-return";
import { EpisodeCard, PodcastPagination } from "./episode-card";

export const metadata = {
  title: "IELTS Listening — BBC Learning English Podcast Room",
  description:
    "Improve your IELTS Listening with authentic BBC Learning English audio. 6 Minute English, news, workplace conversations and more — with transcripts and vocabulary.",
  alternates: { canonical: "https://get9.uz/podcast" },
  openGraph: {
    title: "IELTS Listening — BBC Learning English Podcast Room | Get9",
    description:
      "Listen to BBC Learning English episodes, read transcripts, and practise IELTS Listening. Real authentic audio for Band 7+ prep.",
    url: "https://get9.uz/podcast",
  },
};

const PER_PAGE = 10;

/** Tab keys — "all" mixes every show into one newest-first feed. */
type TabKey = ShowKey | "all";
const TAB_KEYS: TabKey[] = ["all", ...SHOW_KEYS];

const SHOW_ICONS: Record<TabKey, LucideIcon> = {
  all: LayoutGrid,
  "6min": Timer,
  news: Newspaper,
  work: Briefcase,
  conversations: MessagesSquare,
};

interface Props {
  searchParams: Promise<{ page?: string; show?: string }>;
}

export default async function PodcastPage({ searchParams }: Props) {
  const { page: pageParam, show: showParam } = await searchParams;

  const activeShow: TabKey = SHOW_KEYS.includes(showParam as ShowKey)
    ? (showParam as ShowKey)
    : "all";

  const episodes = activeShow === "all"
    ? getListenEpisodes()
    : getListenEpisodes(activeShow);
  const totalPages = Math.max(1, Math.ceil(episodes.length / PER_PAGE));
  const page = Math.min(Math.max(1, parseInt(pageParam || "1", 10)), totalPages);
  const slice = episodes.slice((page - 1) * PER_PAGE, page * PER_PAGE);

  const description = activeShow === "all"
    ? "Every BBC Learning English show in one feed — 6 Minute English, news, workplace English and everyday conversations, newest first."
    : SHOW_META[activeShow].description;

  function showHref(s: TabKey) {
    return buildPodcastListPath(s, 1);
  }

  const listHref = buildPodcastListPath(activeShow, page);

  return (
    <div className="min-h-screen bg-background text-foreground flex transition-colors duration-300">
      <Navbar />
      <PageShell>
        <PageHeader
          title="Podcast Room"
          description="Authentic BBC Learning English audio — listen, read the transcript, and pick up key vocabulary."
        />

        {/* Show tabs — one bordered container, sidebar-style active color */}
        <div className="flex flex-wrap gap-1 rounded-lg border border-border p-1 w-fit">
          {TAB_KEYS.map((key) => {
            const isActive = key === activeShow;
            const Icon = SHOW_ICONS[key];
            return (
              <Link
                key={key}
                href={showHref(key)}
                className={`text-sm font-semibold tracking-tight transition-all px-4 py-2 rounded-md whitespace-nowrap flex items-center gap-2 ${
                  isActive
                    ? "bg-card text-foreground shadow-2xs ring-1 ring-black/[0.03]"
                    : "text-foreground hover:bg-surface"
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" strokeWidth={1.75} />
                <span>{key === "all" ? "All" : SHOW_META[key].shortLabel}</span>
              </Link>
            );
          })}
        </div>

        {/* Active show description + count */}
        <div className="space-y-0.5">
          <p className="text-xs text-muted-foreground leading-relaxed">{description}</p>
          <p className="text-[11px] text-muted-foreground/60">
            {episodes.length} episode{episodes.length !== 1 ? "s" : ""}{totalPages > 1 ? ` · page ${page} of ${totalPages}` : ""}
          </p>
        </div>

        {/* Episode list */}
        {slice.length > 0 ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {slice.map((ep) => (
              <EpisodeCard key={ep.id} ep={toEpisodeSummary(ep)} listHref={listHref} showBadge={activeShow === "all"} />
            ))}
          </div>
        ) : (
          <div className="py-16 text-center space-y-2">
            <p className="text-sm font-semibold text-foreground">No episodes yet</p>
            <p className="text-xs text-muted-foreground">
              Run{" "}
              <code className="bg-secondary px-1 py-0.5 rounded text-[11px]">
                npm run bbc:sync -- --show={activeShow === "all" ? "6min" : activeShow} --latest=5
              </code>{" "}
              to sync episodes.
            </p>
          </div>
        )}

        <PodcastPagination page={page} totalPages={totalPages} activeShow={activeShow} />
      </PageShell>
    </div>
  );
}
