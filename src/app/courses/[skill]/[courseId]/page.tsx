import { getViewerCurriculumIndex } from "@/data/courses/ielts-curriculum.server";
import { getCourseSources } from "@/data/courses/sources";
import CourseLessonsPage from "./course-lessons-client";

// Viewer-aware (session cookie) — see the skill page.
export const dynamic = "force-dynamic";

interface Params {
  params: Promise<{ skill: string; courseId: string }>;
}

export default async function Page({ params }: Params) {
  const { skill, courseId } = await params;
  const initial = await getViewerCurriculumIndex();
  // The citation registry is a content barrel and stays on the server; the
  // curriculum page is a client component, so this one course's lists travel
  // as a prop (see `content/README.md` — content never enters a bundle).
  return (
    <CourseLessonsPage initial={initial} sources={getCourseSources(skill, courseId)} />
  );
}
