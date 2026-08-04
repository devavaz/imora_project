import type { MetadataRoute } from "next";
import { DRILL_TYPES, LISTENING_DRILL_TYPES } from "@/data/drills/constants";
import { getListenEpisodes } from "@/data/bbc/queries";

const siteUrl = "https://imora.uz";

export default function sitemap(): MetadataRoute.Sitemap {
  const now = new Date();

  // ── Static high-priority pages ─────────────────────────────────────────────
  const staticPages: MetadataRoute.Sitemap = [
    { url: siteUrl,                    lastModified: now, changeFrequency: "daily",   priority: 1.0 },
    { url: `${siteUrl}/pricing`,       lastModified: now, changeFrequency: "monthly", priority: 0.9 },
    { url: `${siteUrl}/admission`,     lastModified: now, changeFrequency: "monthly", priority: 0.8 },
    { url: `${siteUrl}/partners`,      lastModified: now, changeFrequency: "monthly", priority: 0.8 },
    { url: `${siteUrl}/tests`,         lastModified: now, changeFrequency: "weekly",  priority: 0.9 },
    { url: `${siteUrl}/drills`,        lastModified: now, changeFrequency: "weekly",  priority: 0.9 },
    { url: `${siteUrl}/courses`,       lastModified: now, changeFrequency: "weekly",  priority: 0.8 },
    { url: `${siteUrl}/vocabulary`,    lastModified: now, changeFrequency: "weekly",  priority: 0.7 },
    { url: `${siteUrl}/podcast`,       lastModified: now, changeFrequency: "weekly",  priority: 0.7 },
  ];

  // ── Courses by skill ────────────────────────────────────────────────────────
  const skillPages: MetadataRoute.Sitemap = ["start", "listening", "reading", "writing", "speaking"].map(
    (skill) => ({
      url: `${siteUrl}/courses/${skill}`,
      lastModified: now,
      changeFrequency: "weekly" as const,
      priority: 0.7,
    }),
  );

  // ── Reading drill type pages ─────────────────────────────────────────────────
  const readingDrillPages: MetadataRoute.Sitemap = DRILL_TYPES.map((t) => ({
    url: `${siteUrl}/drills/${t.slug}`,
    lastModified: now,
    changeFrequency: "weekly" as const,
    priority: 0.6,
  }));

  // ── Listening drill type pages ───────────────────────────────────────────────
  const listeningDrillPages: MetadataRoute.Sitemap = LISTENING_DRILL_TYPES.map((t) => ({
    url: `${siteUrl}/drills/${t.slug}?skill=listening`,
    lastModified: now,
    changeFrequency: "weekly" as const,
    priority: 0.6,
  }));

  // ── BBC podcast episode pages ────────────────────────────────────────────────
  const episodes = getListenEpisodes();
  const episodePages: MetadataRoute.Sitemap = episodes.map((ep) => ({
    url: `${siteUrl}/podcast/${ep.id}`,
    lastModified: ep.date ? new Date(ep.date) : now,
    changeFrequency: "monthly" as const,
    priority: 0.5,
  }));

  return [
    ...staticPages,
    ...skillPages,
    ...readingDrillPages,
    ...listeningDrillPages,
    ...episodePages,
  ];
}
