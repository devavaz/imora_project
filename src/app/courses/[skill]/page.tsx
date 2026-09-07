import { getViewerCurriculumIndex } from "@/data/courses/ielts-curriculum.server";
import SkillCoursesPage from "./skill-courses-client";

// Viewer-aware: getViewerCurriculumIndex() reads the session cookie so an admin
// sees unpublished sections. Cannot be statically generated.
export const dynamic = "force-dynamic";

export default async function Page() {
  const initial = await getViewerCurriculumIndex();
  return <SkillCoursesPage initial={initial} />;
}
