"use client";

import Link from "next/link";
import {
  ArrowLeft,
  Books,
  Bug,
  Sparkle,
  Wrench,
  type Icon as PhIcon,
} from "@phosphor-icons/react";
import type { NewsCategory } from "@/data/news";

/**
 * The bits of a post that both the feed and the permalink draw.
 *
 * Client-side because of the icons: Phosphor renders through a React context,
 * so a server component cannot mount one. Everything here is still server-
 * rendered into the HTML — it is a client *boundary*, not a client-only render.
 */

const CATEGORY: Record<
  NewsCategory,
  { label: string; icon: PhIcon; className: string; dotColor: string; barColor: string }
> = {
  feature: {
    label: "New",
    icon: Sparkle,
    className: "bg-primary/10 text-primary",
    dotColor: "bg-primary",
    barColor: "bg-gradient-to-r from-primary to-primary/60",
  },
  content: {
    label: "Content",
    icon: Books,
    className: "bg-blue-500/10 text-blue-600",
    dotColor: "bg-blue-500",
    barColor: "bg-gradient-to-r from-blue-500 to-blue-400",
  },
  improvement: {
    label: "Improved",
    icon: Wrench,
    className: "bg-violet-500/10 text-violet-600",
    dotColor: "bg-violet-500",
    barColor: "bg-gradient-to-r from-violet-500 to-violet-400",
  },
  fix: {
    label: "Fixed",
    icon: Bug,
    className: "bg-amber-500/10 text-amber-700",
    dotColor: "bg-amber-500",
    barColor: "bg-gradient-to-r from-amber-500 to-amber-400",
  },
};

export function categoryMeta(category: NewsCategory) {
  return CATEGORY[category];
}

export function CategoryChip({ category }: { category: NewsCategory }) {
  const meta = CATEGORY[category];
  const Icon = meta.icon;
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-bold ${meta.className}`}
    >
      <Icon size={13} weight="fill" />
      {meta.label}
    </span>
  );
}

export function BackToNews() {
  return (
    <Link
      href="/news"
      className="inline-flex items-center gap-1.5 text-[13px] font-bold text-muted transition-colors hover:text-foreground"
    >
      <ArrowLeft size={14} weight="bold" />
      All news
    </Link>
  );
}
