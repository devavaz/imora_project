import {
  BookOpenText,
  Plant,
  SquaresFour,
  Timer,
  Newspaper,
  Briefcase,
  Chats,
} from "@phosphor-icons/react/dist/ssr";
import type { Icon as PhIcon } from "@phosphor-icons/react";

import Navbar from "@/components/Navbar";
import { PageHeader, PageShell } from "@/components/PageShell";
import { SegmentedTabs } from "@/components/PageTabs";
import { getListenEpisodes } from "@/data/bbc/queries";
import { SHOW_META, SHOW_KEYS, type ShowKey } from "@/data/bbc/meta";
import { buildPodcastListPath } from "@/lib/list-return";
import { selectFreePodcastIds } from "@/lib/pro/access";
import { EpisodeCard, EpisodeCompletionSync, PodcastPagination } from "./episode-card";
import { ogImages } from "@/lib/og";

import { SITE_URL } from "@/lib/seo";
export const metadata = {
  title: "IELTS Listening — BBC Learning English Podcast Room",
  description:
    "Improve your IELTS Listening with authentic BBC Learning English audio. 6 Minute English, news, workplace conversations and more — with transcripts and vocabulary.",
  alternates: { canonical: `${SITE_URL}/podcast` },
  openGraph: {
    images: ogImages,
    title: "IELTS Listening — BBC Learning English Podcast Room | Imora",
    description:
      "Listen to BBC Learning English episodes, read transcripts, and practise IELTS Listening. Real authentic audio for Band 7+ prep.",
    url: `${SITE_URL}/podcast`,
  },
};

const PER_PAGE = 10;

/** Tab keys — "all" mixes every show into one newest-first feed. */
type TabKey = ShowKey | "all";
const TAB_KEYS: TabKey[] = ["all", ...SHOW_KEYS];

const SHOW_ICONS: Record<TabKey, PhIcon> = {
  all: SquaresFour,
  "6min": Timer,
  news: Newspaper,
  work: Briefcase,
  conversations: Chats,
  easy: Plant,
  vocab: BookOpenText,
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
  const freeIds = selectFreePodcastIds(
    getListenEpisodes().map((e) => ({ id: e.id, show: e.show })),
  );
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
    <div className="min-h-screen bg-background text-foreground flex-col transition-colors duration-300">
      <Navbar />
      <PageShell>
        <PageHeader
          title="Podcast Room"
          description="Authentic BBC Learning English audio — listen, read the transcript, and pick up key vocabulary."
        />

        {/* Show tabs — one bordered container, sidebar-style active color */}
        <SegmentedTabs
          items={TAB_KEYS.map((key) => ({
            key,
            label: key === "all" ? "All" : SHOW_META[key].shortLabel,
            icon: SHOW_ICONS[key],
            href: showHref(key),
          }))}
          active={activeShow}
        />

        {/* Active show description + count */}
        <div className="space-y-0.5">
          <p className="text-xs text-muted-foreground leading-relaxed">{description}</p>
          <p className="text-[11px] text-muted-foreground/60">
            {episodes.length} episode{episodes.length !== 1 ? "s" : ""}{totalPages > 1 ? ` · page ${page} of ${totalPages}` : ""}
          </p>
        </div>

        {/* Episode list */}
        <EpisodeCompletionSync />
        {slice.length > 0 ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {slice.map((ep) => (
              <EpisodeCard
                key={ep.id}
                ep={ep}
                listHref={listHref}
                showBadge={activeShow === "all"}
                isFree={freeIds.has(ep.id)}
              />
            ))}
          </div>
        ) : (
          <div className="py-16 text-center space-y-2">
            <p className="text-sm font-semibold text-foreground">No episodes yet</p>
            <p className="text-xs text-muted-foreground">
              New episodes land weekly. Try another show, or check back soon.
            </p>
          </div>
        )}

        <PodcastPagination page={page} totalPages={totalPages} activeShow={activeShow} />
      </PageShell>
    </div>
  );
}
