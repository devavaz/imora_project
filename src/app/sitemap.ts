import type { MetadataRoute } from "next";
import { DRILL_TYPES, LISTENING_DRILL_TYPES } from "@/data/drills/constants";
import { getListenEpisodes } from "@/data/bbc/queries";
import { NEWS } from "@/data/news";
import { FIELDS, fieldJobsBare } from "@/data/kasb/it";
import { writingSampleIds } from "@/data/writing/samples";
import { ADMISSION_PACKAGES } from "@/data/admission/packages";
import { taskTypes } from "@/data/drills/productive/task-types";
import { getCurriculumIndex } from "@/data/courses/ielts-curriculum.server";

import { SITE_URL } from "@/lib/seo";
const siteUrl = SITE_URL;

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const now = new Date();

  // ── Static high-priority pages ─────────────────────────────────────────────
  const staticPages: MetadataRoute.Sitemap = [
    { url: siteUrl,                    lastModified: now, changeFrequency: "daily",   priority: 1.0 },
    { url: `${siteUrl}/pricing`,       lastModified: now, changeFrequency: "monthly", priority: 0.9 },
    { url: `${siteUrl}/admission`,     lastModified: now, changeFrequency: "monthly", priority: 0.8 },
    /* Was a pane behind `useState` on /admission and so had no URL to list.
       /admission/universities is still absent on purpose — it is noindex. */
    { url: `${siteUrl}/admission/strategy`, lastModified: now, changeFrequency: "monthly", priority: 0.7 },
    { url: `${siteUrl}/partners`,      lastModified: now, changeFrequency: "monthly", priority: 0.8 },
    { url: `${siteUrl}/learn`,         lastModified: now, changeFrequency: "monthly", priority: 0.7 },
    { url: `${siteUrl}/tests`,         lastModified: now, changeFrequency: "weekly",  priority: 0.9 },
    /* The list page is public; the tests themselves sit behind sign-in and are
       left out, same reasoning as the course lessons below. */
    { url: `${siteUrl}/mini-tests`,    lastModified: now, changeFrequency: "weekly",  priority: 0.8 },
    { url: `${siteUrl}/drills`,           lastModified: now, changeFrequency: "weekly",  priority: 0.9 },
    { url: `${siteUrl}/drills/reading`,   lastModified: now, changeFrequency: "weekly",  priority: 0.8 },
    { url: `${siteUrl}/drills/listening`, lastModified: now, changeFrequency: "weekly",  priority: 0.8 },
    { url: `${siteUrl}/drills/writing`, lastModified: now, changeFrequency: "weekly",  priority: 0.8 },
    { url: `${siteUrl}/courses`,       lastModified: now, changeFrequency: "weekly",  priority: 0.8 },
    /* The Writing Lessons shelf (Task 1 / Task 2 covers) is public and sets a
       canonical; the Varaq book behind it requires sign-in and is left out. */
    { url: `${siteUrl}/courses/writing-lessons`, lastModified: now, changeFrequency: "monthly", priority: 0.6 },
    { url: `${siteUrl}/roadmap`,       lastModified: now, changeFrequency: "weekly",  priority: 0.8 },
    { url: `${siteUrl}/vocabulary`,    lastModified: now, changeFrequency: "weekly",  priority: 0.7 },
    { url: `${siteUrl}/podcast`,       lastModified: now, changeFrequency: "weekly",  priority: 0.7 },
    { url: `${siteUrl}/news`,          lastModified: now, changeFrequency: "weekly",  priority: 0.5 },
    { url: `${siteUrl}/privacy`,       lastModified: now, changeFrequency: "yearly",  priority: 0.3 },
    { url: `${siteUrl}/terms`,         lastModified: now, changeFrequency: "yearly",  priority: 0.3 },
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

  // ── Every course, one page each ─────────────────────────────────────────────
  // Lessons are left out on purpose: they render per viewer (`force-dynamic`)
  // and a locked one shows a gate, which a crawler would read as a thin page.
  // The published skills only — the curriculum doc already excludes `internal`
  // sections, and the fixed list above is the same allow-list. If the database
  // is unreachable the sitemap still ships, just without this block.
  const publishedSkills = new Set(skillPages.map((p) => p.url.split("/").pop()));
  let coursePages: MetadataRoute.Sitemap = [];
  try {
    const sections = await getCurriculumIndex();
    coursePages = sections
      .filter((section) => publishedSkills.has(section.key))
      .flatMap((section) =>
        section.courses.map((course) => ({
          url: `${siteUrl}/courses/${section.key}/${course.slug}`,
          changeFrequency: "monthly" as const,
          priority: 0.6,
        })),
      );
  } catch {
    coursePages = [];
  }

  // ── Admission packages (written in Uzbek) ───────────────────────────────────
  const admissionPackagePages: MetadataRoute.Sitemap = ADMISSION_PACKAGES.map((pkg) => ({
    url: `${siteUrl}/admission/packages/${pkg.slug}`,
    changeFrequency: "monthly" as const,
    priority: 0.7,
  }));

  // ── Writing Task 1 / Task 2 type pages ──────────────────────────────────────
  const writingTaskPages: MetadataRoute.Sitemap = ([1, 2] as const).flatMap((task) =>
    taskTypes(task).map((t) => ({
      url: `${siteUrl}/drills/writing/task-${task}/${t.slug}`,
      changeFrequency: "monthly" as const,
      priority: 0.6,
    })),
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
      url: `${siteUrl}/job/test`,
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
      url: `${siteUrl}/job/${f.slug}`,
      lastModified: now,
      changeFrequency: "weekly" as const,
      priority: 0.8,
    },
    ...fieldJobsBare(f.slug).map((job) => ({
      url: `${siteUrl}/job/${f.slug}/${job.id}`,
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
    ...coursePages,
    ...admissionPackagePages,
    ...writingTaskPages,
    ...writingSamplePages,
    ...readingDrillPages,
    ...listeningDrillPages,
    ...newsPages,
    ...episodePages,
  ];
}
