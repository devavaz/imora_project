"use client";

import { useEffect } from "react";
import Link from "next/link";
import { ArrowRight, DeviceMobile, Megaphone } from "@phosphor-icons/react";
import { NEWS } from "@/data/news";
import { formatNewsDate } from "@/lib/news-core";
import { markNewsRead, useNewsArrival } from "@/lib/news";
import { CategoryChip } from "./post-parts";

/**
 * The news feed, and the thing that clears the rail's unread dot.
 *
 * Two halves of one pass. `useNewsArrival` reads — during render, from a
 * snapshot frozen for this visit — which posts were unread when the reader
 * arrived; the effect below then marks the whole feed read. Order is what makes
 * the chips possible at all: mark first and nothing would ever be flagged as
 * the thing that brought the reader here.
 *
 * The set is empty on the server and through hydration (localStorage is a
 * client fact), so the markup React hydrates matches what was sent and the
 * chips land on the commit after.
 */
export default function NewsFeed() {
  const fresh = useNewsArrival();

  useEffect(markNewsRead, []);

  if (NEWS.length === 0) {
    return (
      <div className="pane flex flex-col items-center gap-2 px-6 py-14 text-center">
        <Megaphone size={30} weight="duotone" className="text-muted" />
        <p className="text-sm font-bold text-foreground">Nothing new yet</p>
        <p className="max-w-xs text-xs text-muted">
          Updates to Imora land here first — new rooms, new content, and the
          fixes worth knowing about.
        </p>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-3">
      {NEWS.map((post) => {
        const isFresh = fresh.has(post.id);
        const screens = post.screens?.length ?? 0;
        // The permalink link is the card's only action when a post has no
        // in-app destination, so it takes the accent rather than sitting grey
        // next to nothing.
        const moreClass = post.href
          ? "text-foreground/70 hover:text-foreground"
          : "text-primary hover:text-primary-hover";

        return (
          <article
            key={post.id}
            id={post.id}
            /* scroll-mt clears the sticky mobile top bar when a #id link lands. */
            className="pane scroll-mt-20 p-5 md:p-6"
          >
            <div className="flex flex-wrap items-center gap-2">
              <CategoryChip category={post.category} />
              <span className="tag">{formatNewsDate(post.date)}</span>
              {isFresh && (
                <span className="tag ml-auto text-primary">
                  <span className="tag-dot animate-pulse-dot" />
                  Unread
                </span>
              )}
            </div>

            <h2 className="mt-2.5 text-[17px] font-bold tracking-tight">
              {/* Every post has a page of its own — the title is how you get a
                  link worth sending someone. */}
              <Link
                href={`/news/${post.id}`}
                className="text-foreground transition-colors hover:text-primary"
              >
                {post.title}
              </Link>
            </h2>

            {post.body.split("\n\n").map((para, i) => (
              <p
                key={i}
                className="mt-2 text-sm leading-relaxed text-foreground/75"
              >
                {para}
              </p>
            ))}

            <div className="mt-3.5 flex flex-wrap items-center gap-x-5 gap-y-2">
              {post.href && (
                <Link
                  href={post.href}
                  className="inline-flex items-center gap-1.5 text-sm font-bold text-primary transition-colors hover:text-primary-hover"
                >
                  {post.hrefLabel ?? "Open"}
                  <ArrowRight size={14} weight="bold" />
                </Link>
              )}
              {screens > 0 ? (
                <Link
                  href={`/news/${post.id}`}
                  className={`inline-flex items-center gap-1.5 text-sm font-bold transition-colors ${moreClass}`}
                >
                  <DeviceMobile size={15} weight="duotone" />
                  See the screens
                </Link>
              ) : (
                post.detail && (
                  <Link
                    href={`/news/${post.id}`}
                    className={`inline-flex items-center gap-1.5 text-sm font-bold transition-colors ${moreClass}`}
                  >
                    Read more
                    <ArrowRight size={14} weight="bold" />
                  </Link>
                )
              )}
            </div>
          </article>
        );
      })}
    </div>
  );
}
