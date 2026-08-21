/**
 * Shared Open Graph image for link previews (Telegram, iMessage, Slack, X…).
 *
 * Next merges metadata per-field, and `openGraph` is REPLACED, not deep-merged:
 * a route that sets `openGraph` without `images` silently drops the root
 * layout's og:image and shares with no picture. So every route that defines
 * `openGraph` must spread `images: ogImages` back in.
 *
 * The asset lives on R2, not in the repo, and is served `immutable` with a
 * one-year max-age — publish a NEW filename rather than overwriting, or CDNs
 * and social scrapers will keep the old picture for up to a year.
 */
const r2Base = (
  process.env.NEXT_PUBLIC_R2_PUBLIC_URL ?? "https://pub-8ded9935e6554ec6883dd8184b1e8e0f.r2.dev"
).replace(/\/+$/, "");

export const ogImageUrl = `${r2Base}/site/og-home-v2.jpg`;

export const ogImages = [
  {
    url: ogImageUrl,
    width: 2400,
    height: 1364,
    alt: "Imora — opens a new world",
    type: "image/jpeg",
  },
];
