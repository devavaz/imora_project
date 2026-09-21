"use client";

import { useEffect } from "react";
import Link from "next/link";
import { ArrowRight, DeviceMobile, Megaphone } from "@phosphor-icons/react";
import { NEWS } from "@/data/news";
import { formatNewsDate } from "@/lib/news-core";
import { markNewsRead, useNewsArrival } from "@/lib/news";
import { CategoryChip, categoryMeta } from "./post-parts";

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
    <div className="relative">
      {/* The timeline spine */}
      <div
        className="absolute left-[15px] top-2 hidden h-[calc(100%-16px)] w-px bg-gradient-to-b from-foreground/15 via-foreground/8 to-transparent md:block"
        aria-hidden
      />

      <div className="flex flex-col gap-0">
        {NEWS.map((post, idx) => {
          const isFresh = fresh.has(post.id);
          const screens = post.screens?.length ?? 0;
          const isLatest = idx === 0;
          const meta = categoryMeta(post.category);

          return (
            <article
              key={post.id}
              id={post.id}
              className="group relative scroll-mt-20"
            >
              {/* ── Timeline node (desktop) ── */}
              <div className="absolute left-[11px] top-7 z-10 hidden md:block">
                <span
                  className={`block h-[9px] w-[9px] rounded-full ring-[3px] ring-background transition-all duration-200 group-hover:scale-125 ${meta.dotColor}`}
                />
              </div>

              {/* ── Card ── */}
              <div
                className={`
                  relative overflow-hidden rounded-2xl border border-transparent
                  transition-all duration-200
                  hover:border-foreground/8 hover:bg-white hover:shadow-sm
                  md:ml-10
                  ${isLatest ? "bg-white border-foreground/6 shadow-sm" : ""}
                  ${isFresh ? "bg-primary/[0.02]" : ""}
                `}
              >
                {/* Colored top accent bar for latest post */}
                {isLatest && (
                  <div
                    className={`h-[3px] w-full ${meta.barColor}`}
                    aria-hidden
                  />
                )}

                <div
                  className={`px-5 pb-5 ${isLatest ? "pt-4" : "py-5"}`}
                >
                  {/* Meta row */}
                  <div className="flex flex-wrap items-center gap-2.5">
                    <CategoryChip category={post.category} />
                    <span className="text-[11px] font-medium text-foreground/40">
                      {formatNewsDate(post.date)}
                    </span>
                    {isFresh && (
                      <span className="ml-auto inline-flex items-center gap-1.5 text-[11px] font-bold text-primary">
                        <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-primary" />
                        New
                      </span>
                    )}
                  </div>

                  {/* Title */}
                  <h2
                    className={`mt-2.5 font-bold tracking-tight transition-colors ${
                      isLatest
                        ? "text-xl md:text-[22px]"
                        : "text-[17px]"
                    }`}
                  >
                    <Link
                      href={`/news/${post.id}`}
                      className="text-foreground hover:text-primary"
                    >
                      {post.title}
                    </Link>
                  </h2>

                  {/* Body */}
                  {post.body.split("\n\n").map((para, i) => (
                    <p
                      key={i}
                      className={`mt-2 leading-relaxed text-foreground/65 ${
                        isLatest ? "text-sm" : "text-[13px]"
                      }`}
                    >
                      {para}
                    </p>
                  ))}

                  {/* Actions */}
                  <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-2">
                    {post.href && (
                      <Link
                        href={post.href}
                        className="inline-flex items-center gap-1.5 text-sm font-bold text-primary transition-colors hover:text-primary-hover"
                      >
                        {post.hrefLabel ?? "Open"}
                        <ArrowRight
                          size={14}
                          weight="bold"
                          className="transition-transform group-hover:translate-x-0.5"
                        />
                      </Link>
                    )}
                    {screens > 0 ? (
                      <Link
                        href={`/news/${post.id}`}
                        className="inline-flex items-center gap-1.5 text-sm font-bold text-foreground/50 transition-colors hover:text-foreground"
                      >
                        <DeviceMobile size={15} weight="duotone" />
                        See the screens
                      </Link>
                    ) : (
                      post.detail && (
                        <Link
                          href={`/news/${post.id}`}
                          className="inline-flex items-center gap-1.5 text-sm font-bold text-foreground/50 transition-colors hover:text-foreground"
                        >
                          Read more
                          <ArrowRight size={14} weight="bold" />
                        </Link>
                      )
                    )}
                  </div>
                </div>
              </div>
            </article>
          );
        })}
      </div>
    </div>
  );
}
