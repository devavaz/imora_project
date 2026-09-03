import type { Metadata } from "next";

import Navbar from "@/components/Navbar";
import { PageHeader, PageShell } from "@/components/PageShell";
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
        <PageHeader
          title="News"
          description="Everything we ship, as we ship it — new rooms, new practice content, and the fixes worth knowing about."
        />
        <NewsFeed />
      </PageShell>
    </div>
  );
}
