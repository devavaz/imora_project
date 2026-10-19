import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import {
  ArrowLeft,
} from "@phosphor-icons/react/dist/ssr";

import Navbar from "@/components/Navbar";
import { PageShell, PAGE_DESCRIPTION_CLASS, PAGE_TITLE_CLASS } from "@/components/PageShell";
import { SHOW_META } from "@/data/bbc/meta";
import { getListenEpisode } from "@/data/bbc/queries";
import { getEpisodeTimings } from "@/data/bbc/timings-server";
import { getPodcastTable } from "@/lib/content/podcast-table";
import { jsonLdString } from "@/lib/json-ld";
import { readListReturnPath } from "@/lib/list-return";
import { canAccessPodcast } from "@/lib/pro/podcasts";
import { ProExamGate } from "@/components/ProExamGate";

import { ListeningShell } from "./listening-shell";
import { ogImages } from "@/lib/og";

import { SITE_URL } from "@/lib/seo";
const SITE = SITE_URL;

export const dynamic = "force-dynamic";

interface Props {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ from?: string }>;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id } = await params;
  const episode = await getListenEpisode(id);
  if (!episode) return { title: "Episode Not Found" };

  const title = `${episode.title} — BBC ${SHOW_META[episode.show]?.label ?? "Learning English"}`;
  const description = episode.summary || `Listen to "${episode.title}" and practise IELTS Listening with the full transcript and vocabulary.`;
  const url = `${SITE}/podcast/${id}`;

  return {
    title,
    description,
    alternates: { canonical: url },
    openGraph: {
      images: ogImages, title: `${title} | Imora`, description, url, type: "article" },
  };
}

export default async function ListenEpisodePage({ params, searchParams }: Props) {
  const { id } = await params;
  const sp = await searchParams;
  const episode = await getListenEpisode(id);
  if (!episode) redirect("/podcast");

  const access = await canAccessPodcast(id);
  if (!access.allowed) {
    return (
      <ProExamGate
        isFreeContent={false}
        title="Unlock Podcast Room"
        description="This episode is included with Imora Pro. Free accounts get one episode from every BBC show."
        freeHint="Free: 1 episode per show · Pro: the full library"
      >
        {null}
      </ProExamGate>
    );
  }

  const [timings, table] = await Promise.all([getEpisodeTimings(id), getPodcastTable(id)]);
  const backHref = readListReturnPath(sp, "/podcast") ?? "/podcast";

  const url = `${SITE}/podcast/${id}`;
  const breadcrumbSchema = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      { "@type": "ListItem", position: 1, name: "Home", item: SITE },
      { "@type": "ListItem", position: 2, name: "Podcast", item: `${SITE}/podcast` },
      { "@type": "ListItem", position: 3, name: episode.title, item: url },
    ],
  };

  const articleSchema = {
    "@context": "https://schema.org",
    "@type": "Article",
    headline: episode.title,
    description: episode.summary,
    url,
    datePublished: episode.date,
    publisher: { "@type": "Organization", name: "BBC Learning English" },
    author: { "@type": "Organization", name: "BBC Learning English" },
  };

  return (
    <div className="min-h-screen bg-background text-foreground flex-col transition-colors duration-300">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdString(breadcrumbSchema) }} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdString(articleSchema) }} />
      <Navbar />
      {/* `overflow-y-visible` undoes PageShell's default `overflow-y-auto`: that
          auto-height scrollport never scrolls, so it would leave the player's
          `position: sticky` with nothing to stick to. */}
      <PageShell className="overflow-y-visible">
        <Link
          href={backHref}
          className="inline-flex items-center gap-1 text-xs font-semibold text-muted-foreground hover:text-brand-primary transition-colors"
        >
          <ArrowLeft className="h-3 w-3" />
          Podcast Room
        </Link>

        <div>
          <h1 className={PAGE_TITLE_CLASS}>{episode.title}</h1>
          <p className={PAGE_DESCRIPTION_CLASS}>{episode.summary}</p>
          <p className="mt-1 text-[11px] text-muted-foreground/70">{episode.source}</p>
        </div>

        <ListeningShell episode={episode} timings={timings} table={table} />
      </PageShell>
    </div>
  );
}
