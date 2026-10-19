import type { Metadata } from "next";
import { getCourse } from "@/data/courses/ielts-curriculum.server";
import { skillSeoLabel } from "@/data/courses/ielts-curriculum";
import { ogImages } from "@/lib/og";
import { OG_LOCALE, pageLang } from "@/lib/seo";

import { SITE_URL } from "@/lib/seo";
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
  const lang = pageLang(course.lang);
  const description =
    course.blurb ||
    (lang === "uz"
      ? `${course.title}: ${skillLabel} boʻyicha ${course.lessons.length} ta dars.`
      : `Master ${skillLabel} with the ${course.title} course. ${course.lessons.length} lessons covering key strategies and practice.`);
  const url = `${SITE_URL}/courses/${skill}/${courseId}`;

  return {
    title,
    description,
    alternates: { canonical: url },
    openGraph: {
      images: ogImages,
      title: `${title} | Imora`,
      description,
      url,
      locale: OG_LOCALE[lang],
    },
  };
}

export default function CourseLayout({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}
