import { getViewerCurriculumIndex } from "@/data/courses/ielts-curriculum.server";
import CourseLessonsPage from "./course-lessons-client";

// Viewer-aware (session cookie) — see the skill page.
export const dynamic = "force-dynamic";

export default async function Page() {
  const initial = await getViewerCurriculumIndex();
  return <CourseLessonsPage initial={initial} />;
}
