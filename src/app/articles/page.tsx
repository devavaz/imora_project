"use client";

import Navbar from "@/components/Navbar";
import { PageHeader, PageShell } from "@/components/PageShell";
import { ArticleCard } from "./article-card";
import { SAMPLE_ARTICLES } from "./sample-articles";

export default function ArticlesPage() {
  return (
    <div className="min-h-screen bg-background text-foreground flex-col transition-colors duration-300">
      <Navbar />

      <PageShell as="main">
        <PageHeader
          title="Articles"
          description="Real journalism from top publications (The Economist, The Guardian, National Geographic) paired with authentic exam-style IELTS Reading questions."
        />

        <div className="grid grid-cols-1 gap-x-5 gap-y-6 sm:grid-cols-2 lg:grid-cols-3">
          {SAMPLE_ARTICLES.map((article) => (
            <ArticleCard key={article.id} article={article} />
          ))}
        </div>
      </PageShell>
    </div>
  );
}
