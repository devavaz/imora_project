import { notFound } from "next/navigation";
import { MDXRemote } from "next-mdx-remote/rsc";
import { getLesson, getCourse, getAllLessonPaths } from "@/lib/courses";
import LessonClient from "./LessonClient";
import LessonFooter from "./LessonFooter";
import LessonChat from "./LessonChat";
import { CheckCircle, Play } from "@phosphor-icons/react/dist/ssr";

// For static site generation
export function generateStaticParams() {
  const paths = getAllLessonPaths();
  return paths.map((p) => ({
    courseSlug: p.courseSlug,
    lessonSlug: p.lessonSlug,
  }));
}

const components = {
  h2: (props: any) => <h2 className="text-xl font-bold text-foreground max-md:text-lg mt-8 mb-3" {...props} />,
  h3: (props: any) => <h3 className="text-lg font-bold text-foreground mt-6 mb-2" {...props} />,
  p: (props: any) => <p className="text-[15px] leading-relaxed text-muted mb-3" {...props} />,
  ul: (props: any) => <ul className="mt-4 space-y-2.5 mb-4" {...props} />,
  ol: (props: any) => <ol className="mt-4 space-y-3 mb-4" {...props} />,
  li: (props: any) => (
    <li className="flex items-start gap-2.5 text-[15px] leading-relaxed text-muted">
      <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-amber-400" />
      <span>{props.children}</span>
    </li>
  ),
  blockquote: (props: any) => (
    <div className="mt-4 flex gap-3 rounded-xl border-l-4 border-primary bg-primary/5 p-4 mb-4">
      <CheckCircle size={20} weight="duotone" className="mt-0.5 shrink-0 text-primary" />
      <div className="text-[14px] leading-relaxed text-foreground">{props.children}</div>
    </div>
  ),
  code: (props: any) => {
    return <code className="font-medium bg-surface/50 rounded px-1.5 py-0.5" {...props} />;
  },
  pre: (props: any) => (
    <div className="mt-4 overflow-hidden rounded-xl border border-border bg-gray-950 p-5 mb-4">
      <pre className="space-y-1 font-mono text-sm text-gray-400 overflow-x-auto" {...props} />
    </div>
  ),
  hr: () => <hr className="mt-8 border-border/50 mb-8" />
};

export default async function LessonPage({
  params,
}: {
  params: Promise<{ courseSlug: string; lessonSlug: string }>;
}) {
  const { courseSlug, lessonSlug } = await params;
  const course = getCourse(courseSlug);
  const lesson = getLesson(courseSlug, lessonSlug);

  if (!course || !lesson) {
    notFound();
  }

  const currentIndex = course.lessons.findIndex((l) => l.slug === lessonSlug);
  const prevLesson = currentIndex > 0 ? course.lessons[currentIndex - 1] : null;
  const nextLesson = currentIndex < course.lessons.length - 1 ? course.lessons[currentIndex + 1] : null;

  return (
    <div className="min-h-screen w-screen bg-background min-[901px]:-ml-[184px]">
      <LessonClient
        courseLessons={course.lessons.map(l => ({ slug: l.slug, title: l.title }))}
        currentLessonSlug={lessonSlug}
        courseSlug={courseSlug}
      />

      <main className="mx-auto max-w-[720px] px-6 pb-24 pt-8 max-md:px-4 max-md:pt-6">
        <div className="relative overflow-hidden rounded-2xl bg-gray-900">
          <div className="relative aspect-video w-full">
            <div className="absolute inset-0 bg-gradient-to-br from-gray-800 to-gray-950" />
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-3">
              <div className="flex h-16 w-16 items-center justify-center rounded-full bg-white/10 shadow-2xl backdrop-blur-sm">
                <Play size={28} weight="fill" className="ml-1 text-white/40" />
              </div>
              <p className="text-sm font-semibold text-white/60">Video explanation is coming soon</p>
            </div>
            <div className="absolute bottom-3 right-3 rounded-md bg-black/70 px-2 py-0.5 text-xs font-semibold text-white backdrop-blur-sm">
              {lesson.videoDuration || "10:00"}
            </div>
          </div>
        </div>

        <article className="mt-10 space-y-2">
          <h1 className="text-2xl font-black text-foreground mb-6">{lesson.title}</h1>
          <MDXRemote source={lesson.content} components={components} />
        </article>

        <LessonFooter
          quiz={lesson.quiz}
          courseSlug={courseSlug}
          lessonSlug={lessonSlug}
          nextLessonSlug={nextLesson?.slug || null}
          prevLessonSlug={prevLesson?.slug || null}
          courseTitle={course.title}
        />

        <LessonChat lessonTitle={lesson.title} />
      </main>
    </div>
  );
}
