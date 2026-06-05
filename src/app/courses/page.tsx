import type { Metadata } from "next";
import { GraduationCap } from "@phosphor-icons/react/dist/ssr";
import { getAllCourses } from "@/lib/courses";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import { CoursesList } from "./CoursesList";

export const metadata: Metadata = {
  title: "IELTS Courses",
  description:
    "Structured IELTS courses covering Listening, Reading, Writing, and Speaking. Learn at your own pace with interactive lessons and progress tracking.",
};

export default function CoursesPage() {
  const courses = getAllCourses();

  return (
    <div className="bg-background min-h-screen text-foreground">
      <Navbar />

      <main className="mx-auto max-w-[980px] px-8 pt-6 pb-24 max-md:px-4 max-md:pt-[64px] max-md:pb-28">
        {/* ── Page header ── */}
        <header className="relative mb-10 border-b border-border pb-9 max-md:mb-8 max-md:pb-6">
          <span className="pointer-events-none absolute left-0 top-0 h-5 w-5 border-l border-t border-amber-400/40" />
          <div className="flex items-center gap-2">
            <GraduationCap size={14} weight="duotone" className="text-amber-500" />
            <p className="text-[10px] font-bold uppercase tracking-[0.28em] text-muted">
              The Curriculum
            </p>
          </div>
          <h1 className="mt-3 font-display text-[clamp(2.2rem,5vw,3.4rem)] font-light leading-[1.04] tracking-[-0.01em] text-foreground">
            A complete <span className="italic">program of study.</span>
          </h1>
          <p className="mt-3 max-w-[560px] font-reading text-[15.5px] leading-[1.65] text-foreground/70 max-md:text-[14px]">
            Choose a discipline and work the courses in order. Each course is a graded unit; each
            checkpoint, an examination to clear before you advance.
          </p>
        </header>

        <CoursesList courses={courses} />
      </main>

      <Footer />
    </div>
  );
}
