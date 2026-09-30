"use client";

import Link from "next/link";
import { ArrowLeft } from "@phosphor-icons/react";
import type { NewsCategory } from "@/data/news";

/**
 * The bits of a post that both the feed and the permalink draw.
 *
 * Client-side because of the icons: Phosphor renders through a React context,
 * so a server component cannot mount one. Everything here is still server-
 * rendered into the HTML — it is a client *boundary*, not a client-only render.
 *
 * The category is a dot and a word, not a filled pill. Four tinted pills down
 * a page read as noise; one small hue per post reads as a margin note, and the
 * label carries the meaning so colour is never the only signal.
 */

const CATEGORY: Record<NewsCategory, { label: string; dotColor: string }> = {
  feature: { label: "New", dotColor: "bg-primary" },
  content: { label: "Content", dotColor: "bg-blue" },
  improvement: { label: "Improved", dotColor: "bg-module-career" },
  fix: { label: "Fixed", dotColor: "bg-module-drill" },
};

export function categoryMeta(category: NewsCategory) {
  return CATEGORY[category];
}

export function CategoryChip({ category }: { category: NewsCategory }) {
  const meta = CATEGORY[category];
  return (
    <span className="inline-flex items-center gap-1.5 text-[13px] font-medium text-foreground/70">
      <span
        className={`h-1.5 w-1.5 rounded-full ${meta.dotColor}`}
        aria-hidden
      />
      {meta.label}
    </span>
  );
}

export function BackToNews() {
  return (
    <Link
      href="/news"
      className="group -ml-1 inline-flex items-center gap-1.5 rounded-md px-1 py-1 text-[13px] font-medium text-muted transition-colors hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-foreground/40"
    >
      <ArrowLeft
        size={14}
        weight="bold"
        className="transition-transform duration-200 group-hover:-translate-x-0.5 motion-reduce:transition-none"
      />
      All news
    </Link>
  );
}
