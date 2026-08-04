import type { Metadata } from "next";
import { getCourse } from "@/data/courses/ielts-curriculum.server";
import { SKILL_META, type SkillKey } from "@/data/courses/ielts-curriculum";

interface Props {
  params: Promise<{ skill: string; courseId: string }>;
  children: React.ReactNode;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { skill, courseId } = await params;
  const found = await getCourse(skill, courseId);
  if (!found) return { title: "Course | Imora" };

  const { course } = found;
  const skillMeta = SKILL_META[skill as SkillKey];
  const skillLabel = skillMeta?.label ?? skill.charAt(0).toUpperCase() + skill.slice(1);
  const title = `${course.title} — IELTS ${skillLabel}`;
  const description =
    course.blurb ||
    `Master IELTS ${skillLabel} with the ${course.title} course. ${course.lessons.length} lessons covering key strategies and practice.`;
  const url = `https://imora.uz/courses/${skill}/${courseId}`;

  return {
    title,
    description,
    alternates: { canonical: url },
    openGraph: {
      title: `${title} | Imora`,
      description,
      url,
    },
  };
}

export default function CourseLayout({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}
