import type { Metadata } from "next";
import { getCourse } from "@/data/courses/ielts-curriculum.server";
import { skillSeoLabel } from "@/data/courses/ielts-curriculum";
import { ogImages } from "@/lib/og";

interface Props {
  params: Promise<{ skill: string; courseId: string }>;
  children: React.ReactNode;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { skill, courseId } = await params;
  const found = await getCourse(skill, courseId);
  if (!found) return { title: "Course | Imora" };

  const { course } = found;
  const skillLabel = skillSeoLabel(skill);
  const title = `${course.title} — ${skillLabel}`;
  const description =
    course.blurb ||
    `Master ${skillLabel} with the ${course.title} course. ${course.lessons.length} lessons covering key strategies and practice.`;
  const url = `https://imora.uz/courses/${skill}/${courseId}`;

  return {
    title,
    description,
    alternates: { canonical: url },
    openGraph: {
      images: ogImages,
      title: `${title} | Imora`,
      description,
      url,
    },
  };
}

export default function CourseLayout({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}
