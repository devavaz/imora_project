import Link from "next/link";
import { Headphones, CaretLeft, CaretRight } from "@phosphor-icons/react/dist/ssr";

import Navbar from "@/components/Navbar";
import { getListenEpisodes, SHOW_META, SHOW_KEYS, type ShowKey } from "@/data/bbc/queries";
import { EpisodeCard } from "./episode-card";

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

interface Props {
  searchParams: Promise<{ page?: string; show?: string }>;
}

export default async function PodcastPage({ searchParams }: Props) {
  const { page: pageParam, show: showParam } = await searchParams;

  const activeShow: ShowKey = SHOW_KEYS.includes(showParam as ShowKey)
    ? (showParam as ShowKey)
    : "6min";

  const episodes = getListenEpisodes(activeShow);
  const totalPages = Math.max(1, Math.ceil(episodes.length / PER_PAGE));
  const page = Math.min(Math.max(1, parseInt(pageParam || "1", 10)), totalPages);
  const slice = episodes.slice((page - 1) * PER_PAGE, page * PER_PAGE);

  const showMeta = SHOW_META[activeShow];

  function pageHref(p: number) {
    const sp = new URLSearchParams();
    sp.set("show", activeShow);
    if (p > 1) sp.set("page", String(p));
    return `/podcast?${sp.toString()}`;
  }

  function showHref(s: ShowKey) {
    return `/podcast?show=${s}`;
  }

  return (
    <div className="min-h-screen bg-background text-foreground flex transition-colors duration-300">
      <Navbar />
      <div className="flex-1 p-6 md:p-8 overflow-y-auto max-w-3xl mx-auto w-full space-y-6">

        {/* Header */}
        <div className="space-y-1">
          <div className="inline-flex items-center gap-2 text-brand-primary">
            <Headphones size={20} weight="duotone" />
            <h1 className="text-lg font-bold">Podcast Room</h1>
          </div>
          <p className="text-xs text-muted-foreground leading-relaxed">
            Authentic BBC Learning English audio — listen, read the transcript, and pick up key vocabulary.
          </p>
        </div>

        {/* Show tabs */}
        <div className="flex flex-wrap gap-1 bg-secondary/40 p-0.5 rounded-lg border border-border/45 w-fit">
          {SHOW_KEYS.map((key) => {
            const isActive = key === activeShow;
            return (
              <Link
                key={key}
                href={showHref(key)}
                className={`text-xs font-semibold tracking-tight transition-all px-3 py-1.5 rounded-md whitespace-nowrap ${
                  isActive
                    ? "bg-card text-brand-primary shadow-2xs ring-1 ring-black/[0.03] dark:ring-white/[0.03]"
                    : "text-muted-foreground/60 hover:text-foreground hover:bg-secondary/20"
                }`}
              >
                {SHOW_META[key].shortLabel}
              </Link>
            );
          })}
        </div>

        {/* Active show description + count */}
        <div className="space-y-0.5">
          <p className="text-xs text-muted-foreground leading-relaxed">{showMeta.description}</p>
          <p className="text-[11px] text-muted-foreground/60">
            {episodes.length} episode{episodes.length !== 1 ? "s" : ""}{totalPages > 1 ? ` · page ${page} of ${totalPages}` : ""}
          </p>
        </div>

        {/* Episode list */}
        {slice.length > 0 ? (
          <div className="space-y-3">
            {slice.map((ep) => (
              <EpisodeCard key={ep.id} ep={ep} />
            ))}
          </div>
        ) : (
          <div className="py-16 text-center space-y-2">
            <p className="text-sm font-semibold text-foreground">No episodes yet</p>
            <p className="text-xs text-muted-foreground">
              Run{" "}
              <code className="bg-secondary px-1 py-0.5 rounded text-[11px]">
                npm run bbc:sync -- --show={activeShow} --latest=5
              </code>{" "}
              to sync episodes.
            </p>
          </div>
        )}

        {/* Pagination */}
        {totalPages > 1 && (
          <div className="flex items-center justify-between pt-2">
            {page > 1 ? (
              <Link
                href={pageHref(page - 1)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-border px-3 py-2 text-xs font-semibold text-foreground hover:bg-surface transition-colors"
              >
                <CaretLeft size={13} weight="bold" /> Previous
              </Link>
            ) : (
              <span />
            )}

            <div className="flex items-center gap-1">
              {Array.from({ length: totalPages }, (_, i) => i + 1)
                .filter((p) => p === 1 || p === totalPages || Math.abs(p - page) <= 1)
                .reduce<(number | "…")[]>((acc, p, idx, arr) => {
                  if (idx > 0 && p - (arr[idx - 1] as number) > 1) acc.push("…");
                  acc.push(p);
                  return acc;
                }, [])
                .map((p, i) =>
                  p === "…" ? (
                    <span key={`ellipsis-${i}`} className="px-1 text-xs text-muted-foreground">…</span>
                  ) : (
                    <Link
                      key={p}
                      href={pageHref(p as number)}
                      className={`inline-flex h-7 w-7 items-center justify-center rounded-lg text-xs font-semibold transition-colors ${
                        p === page
                          ? "bg-primary text-white"
                          : "border border-border text-foreground hover:bg-surface"
                      }`}
                    >
                      {p}
                    </Link>
                  )
                )}
            </div>

            {page < totalPages ? (
              <Link
                href={pageHref(page + 1)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-border px-3 py-2 text-xs font-semibold text-foreground hover:bg-surface transition-colors"
              >
                Next <CaretRight size={13} weight="bold" />
              </Link>
            ) : (
              <span />
            )}
          </div>
        )}
      </div>
    </div>
  );
}
