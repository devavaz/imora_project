import type { Metadata } from "next";
import { ogImages } from "@/lib/og";

export const metadata: Metadata = {
  title: "IELTS Lessons — Structured Courses for All Skills",
  description:
    "Step-by-step IELTS lessons covering Listening, Reading, Writing, and Speaking. Learn strategies, practise with examples, and build your band score systematically.",
  alternates: { canonical: "https://imora.uz/courses" },
  openGraph: {
    images: ogImages,
    title: "IELTS Lessons — Structured Courses | Imora",
    description:
      "Structured IELTS courses for all four skills. Clear explanations, worked examples, and progressive practice to take you from beginner to Band 7+.",
    url: "https://imora.uz/courses",
  },
};

export default function CoursesLayout({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}
