import { getCurriculumIndex } from "@/data/courses/ielts-curriculum.server";
import SkillCoursesPage from "./skill-courses-client";

export default async function Page() {
  const initial = await getCurriculumIndex();
  return <SkillCoursesPage initial={initial} />;
}
