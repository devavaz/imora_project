import type { MetadataRoute } from "next";
import { DRILL_TYPES, LISTENING_DRILL_TYPES } from "@/data/drills/constants";
import { getListenEpisodes } from "@/data/bbc/queries";
import { NEWS } from "@/data/news";
import { FIELDS, fieldJobsBare } from "@/data/kasb/it";
import { NODES } from "@/app/grammar/nodes";
import { writingSampleIds } from "@/data/writing/samples";

const siteUrl = "https://imora.uz";

export default function sitemap(): MetadataRoute.Sitemap {
  const now = new Date();

  // ── Static high-priority pages ─────────────────────────────────────────────
  const staticPages: MetadataRoute.Sitemap = [
    { url: siteUrl,                    lastModified: now, changeFrequency: "daily",   priority: 1.0 },
    { url: `${siteUrl}/pricing`,       lastModified: now, changeFrequency: "monthly", priority: 0.9 },
    { url: `${siteUrl}/admission`,     lastModified: now, changeFrequency: "monthly", priority: 0.8 },
    /* Was a pane behind `useState` on /admission and so had no URL to list.
       /admission/universities is still absent on purpose — it is noindex. */
    { url: `${siteUrl}/admission/strategy`, lastModified: now, changeFrequency: "monthly", priority: 0.7 },
    { url: `${siteUrl}/general`,         lastModified: now, changeFrequency: "monthly", priority: 0.7 },
    { url: `${siteUrl}/general/grammar`, lastModified: now, changeFrequency: "weekly",  priority: 0.8 },
    { url: `${siteUrl}/partners`,      lastModified: now, changeFrequency: "monthly", priority: 0.8 },
    { url: `${siteUrl}/learn`,         lastModified: now, changeFrequency: "monthly", priority: 0.7 },
    { url: `${siteUrl}/tests`,         lastModified: now, changeFrequency: "weekly",  priority: 0.9 },
    { url: `${siteUrl}/drills`,           lastModified: now, changeFrequency: "weekly",  priority: 0.9 },
    { url: `${siteUrl}/drills/reading`,   lastModified: now, changeFrequency: "weekly",  priority: 0.8 },
    { url: `${siteUrl}/drills/listening`, lastModified: now, changeFrequency: "weekly",  priority: 0.8 },
    { url: `${siteUrl}/drills/writing`, lastModified: now, changeFrequency: "weekly",  priority: 0.8 },
    { url: `${siteUrl}/drills/speaking`, lastModified: now, changeFrequency: "weekly",  priority: 0.8 },
    { url: `${siteUrl}/courses`,       lastModified: now, changeFrequency: "weekly",  priority: 0.8 },
    { url: `${siteUrl}/grammar`,       lastModified: now, changeFrequency: "weekly",  priority: 0.7 },
    { url: `${siteUrl}/vocabulary`,    lastModified: now, changeFrequency: "weekly",  priority: 0.7 },
    { url: `${siteUrl}/podcast`,       lastModified: now, changeFrequency: "weekly",  priority: 0.7 },
    { url: `${siteUrl}/news`,          lastModified: now, changeFrequency: "weekly",  priority: 0.5 },
    { url: `${siteUrl}/privacy`,       lastModified: now, changeFrequency: "yearly",  priority: 0.3 },
    { url: `${siteUrl}/terms`,         lastModified: now, changeFrequency: "yearly",  priority: 0.3 },
    { url: `${siteUrl}/refund-policy`, lastModified: now, changeFrequency: "yearly",  priority: 0.3 },
    { url: `${siteUrl}/profile/about`, lastModified: now, changeFrequency: "monthly", priority: 0.4 },
  ];

  // ── Courses: the category hub, then each shelf ──────────────────────────────
  // `career` is a published category with its own shelf (the `yonalish-tanlash`
  // course), so it is listed like any other. `software` is internal — it must
  // never be listed.
  const skillPages: MetadataRoute.Sitemap = ["ielts", "career", "start", "mindset", "listening", "reading", "writing", "speaking"].map(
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

  // ── News posts ───────────────────────────────────────────────────────────────
  // `lastModified` is the publish day: a post is edited for typos, not rewritten.
  const newsPages: MetadataRoute.Sitemap = NEWS.map((post) => ({
    url: `${siteUrl}/news/${post.id}`,
    lastModified: new Date(post.date),
    changeFrequency: "yearly" as const,
    priority: 0.4,
  }));

  // ── Grammar lessons — one page per written node ─────────────────────────────
  // Checkpoints are rail rows, not articles; they have nothing to index.
  const grammarPages: MetadataRoute.Sitemap = NODES.filter((n) => n.kind !== "checkpoint").map(
    (n) => ({
      url: `${siteUrl}/grammar/${n.id}`,
      lastModified: now,
      changeFrequency: "monthly" as const,
      priority: 0.6,
    }),
  );

  // ── Marked Task 2 samples ───────────────────────────────────────────────────
  // A full marked answer is the page a candidate searches for by name
  // ("band 7 sample essay"), so it is listed above the drill type pages.
  const writingSamplePages: MetadataRoute.Sitemap = writingSampleIds().map((id) => ({
    url: `${siteUrl}/drills/writing/task-2/samples/${id}`,
    lastModified: now,
    changeFrequency: "monthly" as const,
    priority: 0.7,
  }));

  // ── BBC podcast episode pages ────────────────────────────────────────────────
  const episodes = getListenEpisodes();
  const episodePages: MetadataRoute.Sitemap = episodes.map((ep) => ({
    url: `${siteUrl}/podcast/${ep.id}`,
    lastModified: ep.date ? new Date(ep.date) : now,
    changeFrequency: "monthly" as const,
    priority: 0.5,
  }));

  // ── Career map + one page per job ────────────────────────────────────────────
  // The job pages are the ones written to rank; the map is where they lead.
  const careerPages: MetadataRoute.Sitemap = [
    {
      // The quiz is the door most readers should come through, so it outranks
      // the field maps it feeds.
      url: `${siteUrl}/kasb/test`,
      lastModified: now,
      changeFrequency: "monthly" as const,
      priority: 0.9,
    },
    {
      // Same reasoning as the career quiz above: the door, not the room.
      url: `${siteUrl}/majors/test`,
      lastModified: now,
      changeFrequency: "monthly" as const,
      priority: 0.9,
    },
    {
      // One page for every major; a major's panel is view state on it
      // (`?yonalish=`), not an address of its own. When per-major pages land
      // they belong here beside the job pages.
      url: `${siteUrl}/majors`,
      lastModified: now,
      changeFrequency: "weekly" as const,
      priority: 0.8,
    },
    ...FIELDS.flatMap((f) => [
    {
      url: `${siteUrl}/kasb/${f.slug}`,
      lastModified: now,
      changeFrequency: "weekly" as const,
      priority: 0.8,
    },
    ...fieldJobsBare(f.slug).map((job) => ({
      url: `${siteUrl}/kasb/${f.slug}/${job.id}`,
      lastModified: now,
      changeFrequency: "monthly" as const,
      priority: 0.7,
    })),
    ]),
  ];

  return [
    ...staticPages,
    ...careerPages,
    ...skillPages,
    ...writingSamplePages,
    ...readingDrillPages,
    ...listeningDrillPages,
    ...newsPages,
    ...grammarPages,
    ...episodePages,
  ];
}
