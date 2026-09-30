"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { ArrowRight, Megaphone } from "@phosphor-icons/react";
import { NEWS, type NewsCategory, type NewsPost } from "@/data/news";
import { formatNewsDate } from "@/lib/news-core";
import { markNewsRead, useNewsArrival } from "@/lib/news";
import { PhoneFrame } from "./phone-mockup";
import { CategoryChip, categoryMeta } from "./post-parts";

/**
 * The news feed, and the thing that clears the rail's unread dot.
 *
 * Two halves of one pass. `useNewsArrival` reads — during render, from a
 * snapshot frozen for this visit — which posts were unread when the reader
 * arrived; the effect below then marks the whole feed read. Order is what makes
 * the markers possible at all: mark first and nothing would ever be flagged as
 * the thing that brought the reader here.
 *
 * The set is empty on the server and through hydration (localStorage is a
 * client fact), so the markup React hydrates matches what was sent and the
 * markers land on the commit after.
 *
 * Layout: the newest post is a featured block; everything older is an archive
 * grouped by month, with a category filter and (from md) a sticky month index
 * beside it. The filter only narrows the archive — the featured post is
 * "the latest", whatever kind it is.
 */

type Filter = NewsCategory | "all";

const CATEGORY_ORDER: NewsCategory[] = [
  "feature",
  "content",
  "improvement",
  "fix",
];

/** "2026-08" from "2026-08-25". */
const monthKey = (date: string) => date.slice(0, 7);

/** "August 2026". Reuses the deterministic formatter and drops the day. */
const monthLabel = (key: string) =>
  formatNewsDate(`${key}-01`).replace(/^\d+ /, "");

/** "Aug 2026". */
const monthShort = (key: string) => {
  const [month, year] = monthLabel(key).split(" ");
  return `${month.slice(0, 3)} ${year}`;
};

/** Newest post is featured; the rest are the archive. Both are constants of the
 *  build (`NEWS` is a TS file), so they live outside the component. */
const LATEST: NewsPost | undefined = NEWS[0];
const ARCHIVE: NewsPost[] = NEWS.slice(1);

const COUNTS = new Map<NewsCategory, number>();
for (const p of ARCHIVE) COUNTS.set(p.category, (COUNTS.get(p.category) ?? 0) + 1);

const focusRing =
  "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-foreground/50";

function Unread() {
  return (
    <span className="inline-flex items-center gap-1.5 text-[13px] font-medium text-foreground">
      <span className="relative flex h-1.5 w-1.5" aria-hidden>
        <span className="absolute inline-flex h-full w-full rounded-full bg-primary opacity-60 motion-safe:animate-ping" />
        <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-primary" />
      </span>
      Unread
    </span>
  );
}

function Paragraphs({
  text,
  className,
}: {
  text: string;
  className: string;
}) {
  return (
    <div className="space-y-3">
      {text.split("\n\n").map((para, i) => (
        <p key={i} className={className}>
          {para}
        </p>
      ))}
    </div>
  );
}

/* ── Featured: the latest post ────────────────────────────────────────────── */

function Featured({ post, isFresh }: { post: NewsPost; isFresh: boolean }) {
  const screens = post.screens ?? [];
  const hasVisual = screens.length > 0;
  const hasMore = hasVisual || Boolean(post.detail);

  return (
    <article
      id={post.id}
      className="pane group/post relative scroll-mt-20 overflow-hidden !rounded-3xl motion-safe:animate-in motion-safe:fade-in motion-safe:slide-in-from-bottom-2 motion-safe:duration-700 motion-safe:fill-mode-backwards"
    >
      {/* One soft wash of the brand green, top-right. Enough to say "this one
          is current"; not a gradient the eye stops on. */}
      <div
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(60%_80%_at_100%_0%,rgb(109_184_2/0.10),transparent_70%)]"
        aria-hidden
      />

      <div
        className={`relative grid ${
          hasVisual ? "md:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]" : ""
        }`}
      >
        <div className="flex flex-col p-6 pb-8 sm:p-8 md:p-10 md:pb-10">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <span className="inline-flex items-center rounded-full bg-foreground px-2.5 py-1 text-[11px] font-medium leading-none tracking-wide text-background">
              Latest
            </span>
            <time
              dateTime={post.date}
              className="text-[13px] tabular-nums text-muted"
            >
              {formatNewsDate(post.date)}
            </time>
            <CategoryChip category={post.category} />
            {isFresh && <Unread />}
          </div>

          <h2 className="mt-6 text-balance text-[32px] font-semibold leading-[1.08] tracking-tight text-foreground md:text-[44px]">
            <Link
              href={`/news/${post.id}`}
              className={`rounded-sm after:absolute after:inset-0 after:z-0 after:content-[''] ${focusRing}`}
            >
              {post.title}
            </Link>
          </h2>

          <div className="mt-5 max-w-[52ch]">
            <Paragraphs
              text={post.body}
              className="text-base leading-relaxed text-foreground/70 md:text-[17px]"
            />
          </div>

          <div className="relative mt-8 flex flex-wrap items-center gap-x-6 gap-y-3">
            {post.href && (
              <Link
                href={post.href}
                className="btn-solid relative z-10 inline-flex items-center px-5 text-sm font-semibold"
              >
                {post.hrefLabel ?? "Open"}
              </Link>
            )}
            {hasMore && (
              <span className="pointer-events-none inline-flex min-h-9 items-center gap-1.5 text-sm font-medium text-foreground/70 transition-colors group-hover/post:text-foreground">
                {hasVisual
                  ? `See the screens (${screens.length})`
                  : "Read more"}
                <ArrowRight
                  size={14}
                  weight="bold"
                  className="transition-transform duration-200 group-hover/post:translate-x-0.5 motion-reduce:transition-none"
                />
              </span>
            )}
          </div>
        </div>

        {hasVisual && (
          <div
            className="pointer-events-none relative h-[250px] overflow-hidden md:h-auto md:min-h-[380px]"
            aria-hidden
          >
            {/* Three frames, cropped by the card's edge: the phones are
                "coming up" out of the bottom of the block. */}
            <div className="absolute inset-x-0 top-0 mx-auto h-full w-[348px] md:left-1/2 md:mx-0 md:w-[388px] md:-translate-x-1/2">
              {screens.slice(0, 3).map((screen, i) => (
                <PhoneFrame
                  key={screen.label}
                  screen={screen}
                  index={i}
                  className={`absolute w-[148px] transition-transform duration-500 ease-out motion-reduce:transition-none ${
                    [
                      "left-0 top-10 md:left-0 md:top-20 group-hover/post:md:-translate-y-1",
                      "left-[100px] top-2 z-10 md:left-[120px] md:top-9 group-hover/post:md:-translate-y-2",
                      "left-[200px] top-10 md:left-[240px] md:top-20 group-hover/post:md:-translate-y-1",
                    ][i]
                  }`}
                />
              ))}
            </div>
          </div>
        )}
      </div>
    </article>
  );
}

/* ── Archive row ──────────────────────────────────────────────────────────── */

function Row({
  post,
  isFresh,
  index,
}: {
  post: NewsPost;
  isFresh: boolean;
  index: number;
}) {
  const screens = post.screens?.length ?? 0;
  const hasMore = screens > 0 || Boolean(post.detail);

  return (
    <article
      id={post.id}
      className="group/post relative scroll-mt-20 border-t border-border py-7 first:border-t-0 md:py-8 motion-safe:animate-in motion-safe:fade-in motion-safe:slide-in-from-bottom-2 motion-safe:fill-mode-backwards motion-safe:duration-500"
      style={{ animationDelay: `${Math.min(index, 5) * 60}ms` }}
    >
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <time
          dateTime={post.date}
          className="text-[13px] tabular-nums text-muted"
        >
          {formatNewsDate(post.date)}
        </time>
        <CategoryChip category={post.category} />
        {isFresh && <Unread />}
      </div>

      <h4 className="mt-3 text-balance text-xl font-semibold leading-snug tracking-tight text-foreground md:text-[22px]">
        {/* The title link stretches over the whole row, so the row is one big
            tap target; the inline link below sits above it. */}
        <Link
          href={`/news/${post.id}`}
          className={`rounded-sm transition-colors after:absolute after:inset-0 after:content-[''] group-hover/post:text-foreground/70 ${focusRing}`}
        >
          {post.title}
        </Link>
      </h4>

      <div className="mt-2.5 max-w-[60ch]">
        <Paragraphs
          text={post.body}
          className="text-[15px] leading-relaxed text-foreground/70"
        />
      </div>

      {(post.href || hasMore) && (
        <div className="relative mt-4 flex flex-wrap items-center gap-x-6 gap-y-1 text-sm font-medium">
          {post.href && (
            <Link
              href={post.href}
              className={`group/cta relative z-10 inline-flex min-h-9 items-center gap-1.5 rounded-sm text-foreground underline decoration-foreground/25 underline-offset-4 transition-colors hover:decoration-foreground ${focusRing}`}
            >
              {post.hrefLabel ?? "Open"}
              <ArrowRight
                size={14}
                weight="bold"
                className="transition-transform duration-200 group-hover/cta:translate-x-0.5 motion-reduce:transition-none"
              />
            </Link>
          )}
          {hasMore && (
            <span className="pointer-events-none inline-flex min-h-9 items-center gap-1.5 text-muted transition-colors group-hover/post:text-foreground">
              {screens > 0 ? `See the screens (${screens})` : "Read more"}
              <ArrowRight
                size={14}
                weight="bold"
                className="transition-transform duration-200 group-hover/post:translate-x-0.5 motion-reduce:transition-none"
              />
            </span>
          )}
        </div>
      )}
    </article>
  );
}

/* ── The feed ─────────────────────────────────────────────────────────────── */

export default function NewsFeed() {
  const fresh = useNewsArrival();
  const [filter, setFilter] = useState<Filter>("all");
  const [activeMonth, setActiveMonth] = useState<string | null>(null);

  useEffect(markNewsRead, []);

  const latest = LATEST;
  const archive = ARCHIVE;

  const groups = useMemo(() => {
    const visible = ARCHIVE.filter((p) => filter === "all" || p.category === filter);
    const out: { key: string; posts: NewsPost[] }[] = [];
    for (const post of visible) {
      const key = monthKey(post.date);
      const last = out[out.length - 1];
      if (last && last.key === key) last.posts.push(post);
      else out.push({ key, posts: [post] });
    }
    return out;
  }, [filter]);

  // Which month heading is under the reader's eye, for the sticky index.
  const groupKeys = groups.map((g) => g.key).join(",");
  useEffect(() => {
    if (!groupKeys) return;
    const targets = groupKeys
      .split(",")
      .map((k) => document.getElementById(`month-${k}`))
      .filter((el): el is HTMLElement => el !== null);
    // The active month is the last heading that has passed 30% of the way down
    // the viewport (or the first, before any has).
    const update = () => {
      const line = window.innerHeight * 0.3;
      let current = targets[0];
      for (const t of targets) {
        if (t.getBoundingClientRect().top <= line) current = t;
      }
      setActiveMonth(current?.dataset.key ?? null);
    };
    update();
    window.addEventListener("scroll", update, { passive: true });
    window.addEventListener("resize", update);
    return () => {
      window.removeEventListener("scroll", update);
      window.removeEventListener("resize", update);
    };
  }, [groupKeys]);

  if (!latest) {
    return (
      <div className="flex flex-col items-center gap-2 rounded-3xl border border-dashed border-border px-6 py-20 text-center">
        <Megaphone size={28} weight="regular" className="text-muted" />
        <p className="mt-1 text-base font-medium text-foreground">
          Nothing new yet
        </p>
        <p className="max-w-xs text-sm leading-relaxed text-muted">
          Updates to Imora land here first: new rooms, new content, and the
          fixes worth knowing about.
        </p>
      </div>
    );
  }

  const filterOptions: { value: Filter; label: string; count: number }[] = [
    { value: "all", label: "All", count: archive.length },
    ...CATEGORY_ORDER.filter((c) => COUNTS.has(c)).map((c) => ({
      value: c as Filter,
      label: categoryMeta(c).label,
      count: COUNTS.get(c) ?? 0,
    })),
  ];

  return (
    <div className="space-y-14 md:space-y-20">
      <Featured post={latest} isFresh={fresh.has(latest.id)} />

      {archive.length > 0 && (
        <section
          aria-labelledby="earlier-heading"
          className="md:grid md:grid-cols-[10.5rem_minmax(0,1fr)] md:gap-x-12 lg:grid-cols-[12rem_minmax(0,1fr)] lg:gap-x-16"
        >
          <h2 id="earlier-heading" className="sr-only">
            Earlier updates
          </h2>

          {/* Index: a filter, and from md a month list that follows the page.
              On a phone the filter is a single row that scrolls sideways. */}
          <aside className="mb-6 md:sticky md:top-8 md:mb-0 md:self-start">
            <p className="mb-3 hidden text-[13px] font-medium text-muted md:block">
              Show
            </p>
            <div
              role="group"
              aria-label="Filter updates by kind"
              className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none] md:mx-0 md:flex-col md:gap-0.5 md:overflow-visible md:px-0 md:pb-0 [&::-webkit-scrollbar]:hidden"
            >
              {filterOptions.map((opt) => {
                const on = filter === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    aria-pressed={on}
                    onClick={() => setFilter(opt.value)}
                    className={`flex min-h-10 shrink-0 items-center justify-between gap-3 rounded-full border px-4 text-sm font-medium transition-colors md:min-h-9 md:rounded-lg md:border-transparent md:px-3 md:-mx-3 ${focusRing} ${
                      on
                        ? "border-foreground bg-foreground text-background md:bg-foreground/[0.06] md:text-foreground"
                        : "border-border text-foreground/70 hover:text-foreground md:hover:bg-foreground/[0.04]"
                    }`}
                  >
                    {opt.label}
                    <span
                      className={`text-xs tabular-nums ${
                        on ? "opacity-70" : "text-muted"
                      }`}
                    >
                      {opt.count}
                    </span>
                  </button>
                );
              })}
            </div>

            {groups.length > 0 && (
              <nav
                aria-label="Jump to month"
                className="mt-10 hidden md:block"
              >
                <p className="mb-3 text-[13px] font-medium text-muted">
                  Timeline
                </p>
                <ul className="border-l border-border">
                  {groups.map((g) => {
                    const on = activeMonth === g.key;
                    return (
                      <li key={g.key}>
                        <a
                          href={`#month-${g.key}`}
                          aria-current={on ? "location" : undefined}
                          className={`-ml-px block border-l py-1.5 pl-4 text-sm tabular-nums transition-colors ${focusRing} ${
                            on
                              ? "border-foreground font-medium text-foreground"
                              : "border-transparent text-muted hover:text-foreground"
                          }`}
                        >
                          {monthShort(g.key)}
                        </a>
                      </li>
                    );
                  })}
                </ul>
              </nav>
            )}
          </aside>

          <div className="min-w-0">
            {groups.length === 0 ? (
              <div className="flex flex-col items-center gap-3 rounded-3xl border border-dashed border-border px-6 py-16 text-center">
                <p className="text-base font-medium text-foreground">
                  Nothing under this filter yet
                </p>
                <button
                  type="button"
                  onClick={() => setFilter("all")}
                  className={`min-h-10 rounded-full border border-border px-4 text-sm font-medium text-foreground/80 transition-colors hover:text-foreground ${focusRing}`}
                >
                  Show everything
                </button>
              </div>
            ) : (
              groups.map((g, gi) => (
                <div key={g.key} className={gi > 0 ? "mt-10 md:mt-14" : ""}>
                  <h3
                    id={`month-${g.key}`}
                    data-key={g.key}
                    className="scroll-mt-20 border-b border-border pb-3 text-[13px] font-medium text-muted"
                  >
                    {monthLabel(g.key)}
                  </h3>
                  <div>
                    {g.posts.map((post, i) => (
                      <Row
                        key={post.id}
                        post={post}
                        isFresh={fresh.has(post.id)}
                        index={i}
                      />
                    ))}
                  </div>
                </div>
              ))
            )}
          </div>
        </section>
      )}
    </div>
  );
}
