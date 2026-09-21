import type { Metadata } from "next";

import Navbar from "@/components/Navbar";
import { PageShell } from "@/components/PageShell";
import { ogImages } from "@/lib/og";
import NewsFeed from "./news-feed";

export const metadata: Metadata = {
  title: "News",
  description:
    "What's new in Imora — new rooms, new practice content, and the changes worth knowing about.",
  alternates: { canonical: "https://imora.uz/news" },
  openGraph: {
    images: ogImages,
    title: "News | Imora",
    description:
      "What's new in Imora — new rooms, new practice content, and the changes worth knowing about.",
    url: "https://imora.uz/news",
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
  return (
    <div className="flex min-h-screen flex-col bg-background text-foreground">
      <Navbar />
      <PageShell narrow>
        {/* Hero header — big, bold, no description clutter */}
        <div className="pb-2 pt-2 md:pt-4">
          <p className="text-xs font-bold uppercase tracking-[0.2em] text-primary">
            Changelog
          </p>
          <h1 className="mt-2 text-3xl font-extrabold tracking-tight text-foreground md:text-4xl">
            What&rsquo;s new
          </h1>
          <p className="mt-2 max-w-md text-sm leading-relaxed text-muted-foreground">
            Every feature, fix, and piece of content — as it ships.
          </p>
        </div>
        <NewsFeed />
      </PageShell>
    </div>
  );
}
