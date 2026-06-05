import { notFound } from "next/navigation";
import { getCourse, getAllCourses } from "@/lib/courses";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import { CourseLessons } from "./CourseLessons";

export function generateStaticParams() {
  const courses = getAllCourses();
  return courses.map((c) => ({ courseSlug: c.slug }));
}

export default async function CoursePage({
  params,
}: {
  params: Promise<{ courseSlug: string }>;
}) {
  const { courseSlug } = await params;
  const course = getCourse(courseSlug);

  if (!course) {
    notFound();
  }

  return (
    <div className="bg-background min-h-screen text-foreground">
      <Navbar />

      <main className="mx-auto max-w-[760px] px-6 pt-8 pb-24 max-md:px-4 max-md:pt-[72px] max-md:pb-28">
        <CourseLessons course={course} />
      </main>

      <Footer />
    </div>
  );
}
