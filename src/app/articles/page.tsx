"use client";

import Navbar from "@/components/Navbar";
import { PageHeader, PageShell } from "@/components/PageShell";
import { ArticleCard } from "./article-card";
import { SAMPLE_ARTICLES } from "./sample-articles";
import { Clock, Sparkle } from "@phosphor-icons/react";

export default function ArticlesPage() {
  return (
    <div className="min-h-screen bg-background text-foreground flex-col transition-colors duration-300">
      <Navbar />

      <PageShell as="main">
        <PageHeader
          title="Articles"
          description="Real journalism from top publications (The Economist, The Guardian, National Geographic) paired with authentic exam-style IELTS Reading questions."
          actions={
            <div className="inline-flex items-center gap-1.5 rounded-full border border-amber-500/30 bg-amber-500/10 px-3 py-1 text-xs font-semibold text-amber-600 dark:text-amber-400 shadow-sm">
              <Clock size={14} weight="bold" className="animate-pulse text-amber-600 dark:text-amber-400" />
              <span>Coming Soon</span>
            </div>
          }
        />

        <div className="flex items-center gap-2 text-xs font-medium text-muted-foreground">
          <Sparkle size={14} weight="fill" className="text-amber-500 shrink-0" />
          <span>Articles are currently undergoing curation. Preview available below — reading module launching soon!</span>
        </div>

        <div className="grid grid-cols-1 gap-x-5 gap-y-6 sm:grid-cols-2 lg:grid-cols-3 opacity-90">
          {SAMPLE_ARTICLES.map((article) => (
            <ArticleCard
              key={article.id}
              article={article}
            />
          ))}
        </div>
      </PageShell>
    </div>
  );
}

