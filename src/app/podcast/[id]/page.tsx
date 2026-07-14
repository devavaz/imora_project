import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowLeft } from "lucide-react";

import Navbar from "@/components/Navbar";
import { getListenEpisode } from "@/data/bbc/queries";
import { readListReturnPath } from "@/lib/list-return";

import { ListeningShell } from "./listening-shell";

const SITE = "https://get9.uz";

interface Props {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ from?: string }>;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id } = await params;
  const episode = getListenEpisode(id);
  if (!episode) return { title: "Episode Not Found" };

  const title = `${episode.title} — BBC 6 Minute English`;
  const description = episode.summary || `Listen to "${episode.title}" and practise IELTS Listening with the full transcript and vocabulary.`;
  const url = `${SITE}/podcast/${id}`;

  return {
    title,
    description,
    alternates: { canonical: url },
    openGraph: { title: `${title} | Get9`, description, url, type: "article" },
  };
}

export default async function ListenEpisodePage({ params, searchParams }: Props) {
  const { id } = await params;
  const sp = await searchParams;
  const episode = getListenEpisode(id);
  if (!episode) redirect("/podcast");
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
    <div className="min-h-screen bg-background text-foreground flex transition-colors duration-300">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbSchema) }} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(articleSchema) }} />
      <Navbar />
      <div className="flex-1 p-6 md:p-8 overflow-y-auto max-w-3xl mx-auto w-full space-y-6">
        <Link
          href={backHref}
          className="inline-flex items-center gap-1 text-xs font-semibold text-muted-foreground hover:text-brand-primary transition-colors"
        >
          <ArrowLeft className="h-3 w-3" />
          Podcast Room
        </Link>

        <div className="space-y-1">
          <h1 className="text-lg font-bold text-foreground">{episode.title}</h1>
          <p className="text-xs text-muted-foreground leading-relaxed">{episode.summary}</p>
          <p className="text-[11px] text-muted-foreground/70">{episode.source}</p>
        </div>

        <ListeningShell episode={episode} />
      </div>
    </div>
  );
}
