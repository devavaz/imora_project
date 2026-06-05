import fs from "fs";
import path from "path";
import matter from "gray-matter";
import { courseConfigs, lessonVisuals } from "@/data/courses/config";
import type { Course, Lesson, LessonFrontmatter } from "@/data/courses/types";

const COURSES_DIR = path.join(process.cwd(), "lessons");

// ── Module-level cache ───────────────────────────────────────────────────────
let _coursesCache: Course[] | null = null;
let _lessonCache: Map<string, Lesson> = new Map();

/**
 * Read a single MDX lesson file → frontmatter + raw markdown body.
 */
function parseLessonFile(
  filePath: string,
  courseSlug: string
): { frontmatter: LessonFrontmatter; content: string; slug: string } {
  const raw = fs.readFileSync(filePath, "utf-8");
  const { data, content } = matter(raw);
  const slug = path.basename(filePath, ".mdx");

  return {
    frontmatter: data as LessonFrontmatter,
    content,
    slug,
  };
}

/**
 * Get all courses with their lesson metadata (no content bodies).
 * Used by the courses listing page.
 */
export function getAllCourses(): Course[] {
  if (_coursesCache) return _coursesCache;

  _coursesCache = courseConfigs
    .sort((a, b) => a.order - b.order)
    .map((config) => {
      const courseDir = path.join(COURSES_DIR, config.slug);

      let lessons: Course["lessons"] = [];

      if (fs.existsSync(courseDir)) {
        const files = fs
          .readdirSync(courseDir)
          .filter((f) => f.endsWith(".mdx"))
          .sort();

        lessons = files.map((file) => {
          const { frontmatter, slug } = parseLessonFile(
            path.join(courseDir, file),
            config.slug
          );

          const visualKey = `${config.slug}/${slug}`;
          const visual = lessonVisuals[visualKey] ?? {
            icon: config.icon,
            color: config.color,
            bg: config.bg,
          };

          return {
            slug,
            courseSlug: config.slug,
            title: frontmatter.title,
            duration: frontmatter.duration,
            order: frontmatter.order,
            videoUrl: frontmatter.videoUrl ?? "",
            videoDuration: frontmatter.videoDuration ?? "",
            icon: visual.icon,
            color: visual.color,
            bg: visual.bg,
            status: "new" as const,
          };
        });
      }

      return {
        ...config,
        lessons,
      };
    });

  return _coursesCache;
}

/**
 * Get a single course by slug.
 */
export function getCourse(courseSlug: string): Course | null {
  const courses = getAllCourses();
  return courses.find((c) => c.slug === courseSlug) ?? null;
}

/**
 * Get a single lesson with its full markdown content.
 */
export function getLesson(
  courseSlug: string,
  lessonSlug: string
): Lesson | null {
  const cacheKey = `${courseSlug}/${lessonSlug}`;
  const cached = _lessonCache.get(cacheKey);
  if (cached) return cached;

  const config = courseConfigs.find((c) => c.slug === courseSlug);
  if (!config) return null;

  const filePath = path.join(COURSES_DIR, courseSlug, `${lessonSlug}.mdx`);
  if (!fs.existsSync(filePath)) return null;

  const { frontmatter, content, slug } = parseLessonFile(filePath, courseSlug);

  const visualKey = `${courseSlug}/${slug}`;
  const visual = lessonVisuals[visualKey] ?? {
    icon: config.icon,
    color: config.color,
    bg: config.bg,
  };

  const lesson: Lesson = {
    slug,
    courseSlug,
    title: frontmatter.title,
    duration: frontmatter.duration,
    order: frontmatter.order,
    videoUrl: frontmatter.videoUrl ?? "",
    videoDuration: frontmatter.videoDuration ?? "",
    icon: visual.icon,
    color: visual.color,
    bg: visual.bg,
    status: "new",
    content,
    quiz: frontmatter.quiz,
  };

  _lessonCache.set(cacheKey, lesson);
  return lesson;
}

/**
 * Get all lesson slugs for static generation.
 */
export function getAllLessonPaths(): { courseSlug: string; lessonSlug: string }[] {
  const paths: { courseSlug: string; lessonSlug: string }[] = [];

  for (const config of courseConfigs) {
    const courseDir = path.join(COURSES_DIR, config.slug);
    if (!fs.existsSync(courseDir)) continue;

    const files = fs
      .readdirSync(courseDir)
      .filter((f) => f.endsWith(".mdx"));

    for (const file of files) {
      paths.push({
        courseSlug: config.slug,
        lessonSlug: path.basename(file, ".mdx"),
      });
    }
  }

  return paths;
}

/**
 * Get adjacent lessons (prev/next) for navigation.
 */
export function getAdjacentLessons(
  courseSlug: string,
  lessonSlug: string
): { prev: { courseSlug: string; lessonSlug: string; title: string } | null; next: { courseSlug: string; lessonSlug: string; title: string } | null } {
  const course = getCourse(courseSlug);
  if (!course) return { prev: null, next: null };

  const idx = course.lessons.findIndex((l) => l.slug === lessonSlug);
  if (idx === -1) return { prev: null, next: null };

  const prev = idx > 0
    ? { courseSlug, lessonSlug: course.lessons[idx - 1].slug, title: course.lessons[idx - 1].title }
    : null;

  const next = idx < course.lessons.length - 1
    ? { courseSlug, lessonSlug: course.lessons[idx + 1].slug, title: course.lessons[idx + 1].title }
    : null;

  return { prev, next };
}
