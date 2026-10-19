/**
 * Shared constants for search metadata.
 *
 * The site has one URL per page and the reader's language is not in it, so an
 * Uzbek page cannot be told apart by an `hreflang` alternate. What it can do is
 * declare its own language: `openGraph.locale` for link previews and
 * `inLanguage` in structured data, both keyed off the page's authored language.
 */
import { appOrigin } from "./site";

/** Canonical origin for metadata, sitemap and robots — one source, `NEXT_PUBLIC_APP_URL`. */
export const SITE_URL = appOrigin();

type PageLang = "en" | "uz";

export const OG_LOCALE: Record<PageLang, string> = { en: "en_GB", uz: "uz_UZ" };

/** Search engines read `inLanguage` as a BCP 47 tag. */
export function pageLang(lang: string | undefined): PageLang {
  return lang === "uz" ? "uz" : "en";
}
