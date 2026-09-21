import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import Navbar from "@/components/Navbar";
import { PageShell } from "@/components/PageShell";
import { NEWS, getNewsPost } from "@/data/news";
import { formatNewsDate } from "@/lib/news-core";
import { ogImages } from "@/lib/og";
import PhoneMockup from "../phone-mockup";
import { BackToNews, CategoryChip } from "../post-parts";

const SITE = "https://imora.uz";

interface Props {
  params: Promise<{ id: string }>;
}

/** The feed is the whole corpus, so every post can be built ahead of time. */
export function generateStaticParams() {
  return NEWS.map((post) => ({ id: post.id }));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id } = await params;
  const post = getNewsPost(id);
  if (!post) return { title: "News" };

  // First paragraph, trimmed — the card blurb is written to stand alone.
  const description = (post.detail ?? post.body).split("\n\n")[0].slice(0, 200);
  const url = `${SITE}/news/${post.id}`;

  return {
    title: post.title,
    description,
    alternates: { canonical: url },
    openGraph: {
      images: ogImages,
      title: `${post.title} | Imora`,
      description,
      url,
      type: "article",
      publishedTime: post.date,
    },
  };
}

/**
 * A single post — the link you send someone.
 *
 * It exists for every entry, not only the long ones: the feed marks the whole
 * list read on sight, so without a permalink there would be no stable address
 * for an announcement once it scrolled. `detail` is the longer body when a post
 * needs more room than a card; otherwise this shows the same text the feed did.
 */
export default async function NewsPostPage({ params }: Props) {
  const { id } = await params;
  const post = getNewsPost(id);
  if (!post) notFound();

  const paragraphs = (post.detail ?? post.body).split("\n\n");
  const screens = post.screens ?? [];
  const awaitingCaptures = screens.some((screen) => !screen.src);

  return (
    <div className="flex min-h-screen flex-col bg-background text-foreground">
      <Navbar />
      <PageShell narrow as="main">
        <BackToNews />

        <article>
          {/* Meta row */}
          <div className="flex flex-wrap items-center gap-2.5">
            <CategoryChip category={post.category} />
            <span className="text-[11px] font-medium text-foreground/40">
              {formatNewsDate(post.date)}
            </span>
          </div>

          <h1 className="mt-3 text-2xl font-extrabold tracking-tight text-foreground md:text-3xl">
            {post.title}
          </h1>

          {paragraphs.map((para, i) => (
            <p key={i} className="mt-3 text-[15px] leading-relaxed text-foreground/70">
              {para}
            </p>
          ))}

          {post.href && (
            <Link
              href={post.href}
              className="btn-solid mt-5 inline-flex items-center px-4 text-sm font-bold"
            >
              {post.hrefLabel ?? "Open"}
            </Link>
          )}

          {screens.length > 0 && (
            <section className="mt-8">
              <h2 className="text-[13px] font-black uppercase tracking-[0.14em] text-muted">
                The screens
              </h2>
              {awaitingCaptures && (
                <p className="mt-1 text-xs text-muted">
                  Placeholders while the build is in flight — real captures
                  replace them here as each one lands.
                </p>
              )}
              {/* Two up on a phone, the full row from md. Five 148px frames and
                  their gaps come to ~740px, which is what the 3xl column was
                  chosen to hold without a horizontal scroller. */}
              <div className="mt-5 grid grid-cols-2 gap-x-4 gap-y-7 sm:grid-cols-3 md:grid-cols-5">
                {screens.map((screen, i) => (
                  <PhoneMockup key={screen.label} screen={screen} index={i} />
                ))}
              </div>
            </section>
          )}
        </article>
      </PageShell>
    </div>
  );
}
