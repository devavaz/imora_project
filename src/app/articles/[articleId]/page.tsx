"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { ARTICLE_BODIES } from "../bodies";
import { SAMPLE_ARTICLES } from "../sample-articles";
import { ArticleReader } from "./article-reader";

export default function ArticlePage() {
  const params = useParams();
  const raw = params.articleId;
  const articleId = Array.isArray(raw) ? raw[0] : raw;

  const article = SAMPLE_ARTICLES.find((a) => a.id === articleId);
  const body = articleId ? ARTICLE_BODIES[articleId] : undefined;

  // Only one article has a body while the sourcing question is open.
  if (!article || !body) {
    return (
      <div className="flex min-h-screen w-full items-center justify-center bg-paper px-6 text-center min-[901px]:-ml-[180px] min-[901px]:w-screen">
        <div className="max-w-sm space-y-2">
          <p className="font-display text-[18px] font-bold text-ink">
            No text for this article yet
          </p>
          <p className="font-reading text-[14px] leading-relaxed text-ink-soft">
            Only “Why the world&apos;s great rivers are running dry” has a body while we settle
            how article text is sourced.
          </p>
          <Link
            href="/articles"
            className="inline-block pt-1 text-[13px] font-semibold text-brand-primary hover:underline"
          >
            Back to Articles
          </Link>
        </div>
      </div>
    );
  }

  return <ArticleReader article={article} body={body} />;
}
