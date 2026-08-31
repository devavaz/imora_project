import { getCurriculumIndex } from "@/data/courses/ielts-curriculum.server";
import CourseLessonsPage from "./course-lessons-client";

export default async function Page() {
  const initial = await getCurriculumIndex();
  return <CourseLessonsPage initial={initial} />;
}
