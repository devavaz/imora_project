import type { Metadata } from "next";

import Navbar from "@/components/Navbar";
import { PageShell } from "@/components/PageShell";
import { NEWS } from "@/data/news";
import { formatNewsDate } from "@/lib/news-core";
import { ogImages } from "@/lib/og";
import NewsFeed from "./news-feed";

import { SITE_URL } from "@/lib/seo";
export const metadata: Metadata = {
  title: "News",
  description:
    "What's new in Imora — new rooms, new practice content, and the changes worth knowing about.",
  alternates: { canonical: `${SITE_URL}/news` },
  openGraph: {
    images: ogImages,
    title: "News | Imora",
    description:
      "What's new in Imora — new rooms, new practice content, and the changes worth knowing about.",
    url: `${SITE_URL}/news`,
  },
};

/**
 * Product news. Public: it is the one page that answers "is this thing being
 * worked on?", which is a question a visitor asks before signing up, not after.
 *
 * Entries live in `src/data/news.ts` — add one there and it is live here, with
 * an unread dot on the sidebar's News row (`src/lib/news.ts`).
 */
export default function NewsPage() {
  const latest = NEWS[0];

  return (
    <div className="flex min-h-screen flex-col bg-background text-foreground">
      <Navbar />
      <PageShell as="main" className="space-y-0 overflow-visible">
        <header className="grid gap-8 pb-10 pt-4 md:grid-cols-[minmax(0,1fr)_auto] md:items-end md:gap-12 md:pb-14 md:pt-10">
          <div>
            <p className="text-[13px] font-medium text-muted">Changelog</p>
            <h1 className="mt-3 text-balance text-[44px] font-semibold leading-[1.02] tracking-tight text-foreground md:text-[64px]">
              What&rsquo;s new
            </h1>
            <p className="mt-5 max-w-[40ch] text-base leading-relaxed text-foreground/70 md:text-lg">
              Every feature, fix, and piece of content, as it ships.
            </p>
          </div>

          {latest && (
            <dl className="hidden text-sm md:block md:space-y-3 md:border-l md:border-border md:pl-8">
              <div>
                <dt className="text-[13px] text-muted">Latest update</dt>
                <dd className="mt-0.5 font-medium tabular-nums text-foreground">
                  <time dateTime={latest.date}>{formatNewsDate(latest.date)}</time>
                </dd>
              </div>
              <div>
                <dt className="text-[13px] text-muted">Shipped so far</dt>
                <dd className="mt-0.5 font-medium tabular-nums text-foreground">
                  {NEWS.length} {NEWS.length === 1 ? "update" : "updates"}
                </dd>
              </div>
            </dl>
          )}
        </header>
        <NewsFeed />
      </PageShell>
    </div>
  );
}
