"use client";

import { useState, useEffect, useRef } from "react";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { useAuth } from "@/context/AuthContext";
import {
  X,
  CaretLeft,
  CaretRight,
  Lightning,
  ChartBar,
  Moon,
  Sun,
} from "@phosphor-icons/react";

export default function LessonClient({
  courseLessons: initialLessons,
  currentLessonSlug,
  courseSlug,
}: {
  courseLessons: { slug: string; title: string }[];
  currentLessonSlug: string;
  courseSlug: string;
}) {
  type CourseProgress = { courseSlug: string; completedLessons?: string[] };
  const router = useRouter();
  const { user, sessionSyncing } = useAuth();
  const [isDark, setIsDark] = useState(() => {
    if (typeof window === "undefined") return false;
    const savedTheme = localStorage.getItem("theme");
    return savedTheme === "dark" || (!savedTheme && document.documentElement.classList.contains("dark"));
  });

  // Fetch real streak from profile
  const { data: profile } = useQuery({
    queryKey: ["profile"],
    queryFn: async () => {
      const res = await fetch("/api/profile");
      if (!res.ok) return null;
      return res.json();
    },
    enabled: !!user && !sessionSyncing,
  });
  const streak = profile?.streak || 0;

  // Use cached course progress from react-query (shared with CoursesList)
  const { data: allProgress = [] } = useQuery<CourseProgress[]>({
    queryKey: ["courseProgress"],
    queryFn: async () => {
      const res = await fetch("/api/courses/progress/all");
      if (!res.ok) return [];
      const data = await res.json();
      return data.courses || [];
    },
    enabled: !!user && !sessionSyncing,
  });

  const courseProgress = allProgress.find((p) => p.courseSlug === courseSlug);
  const completedSlugs: string[] = courseProgress?.completedLessons || [];

  const courseLessons = initialLessons.map((l) => ({
    ...l,
    completed: completedSlugs.includes(l.slug),
  }));

  const currentIndex = courseLessons.findIndex((l) => l.slug === currentLessonSlug);

  useEffect(() => {
    document.documentElement.classList.toggle("dark", isDark);
    localStorage.setItem("theme", isDark ? "dark" : "light");

    return () => {
      document.documentElement.classList.remove("dark");
    };
  }, [isDark]);

  // Track lesson start — deduplicated so it only fires when the lesson actually changes
  const lastStartedRef = useRef<string | null>(null);
  useEffect(() => {
    if (!user || sessionSyncing) return;
    const key = `${courseSlug}/${currentLessonSlug}`;
    if (lastStartedRef.current === key) return; // Already tracked this lesson
    lastStartedRef.current = key;

    fetch("/api/courses/progress", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "start_lesson",
        courseSlug,
        lessonSlug: currentLessonSlug,
      }),
    }).catch(console.error);
  }, [courseSlug, currentLessonSlug, user, sessionSyncing]);

  const toggleDark = () => {
    if (isDark) {
      document.documentElement.classList.remove("dark");
      localStorage.setItem("theme", "light");
      setIsDark(false);
    } else {
      document.documentElement.classList.add("dark");
      localStorage.setItem("theme", "dark");
      setIsDark(true);
    }
  };

  const goNext = () => {
    if (currentIndex >= 0 && currentIndex < courseLessons.length - 1) {
      router.push(`/courses/${courseSlug}/${courseLessons[currentIndex + 1].slug}`);
    }
  };
  const goPrev = () => {
    if (currentIndex > 0) {
      router.push(`/courses/${courseSlug}/${courseLessons[currentIndex - 1].slug}`);
    }
  };

  return (
    <header className="sticky top-0 z-50 flex h-14 items-center border-b border-border/50 bg-background px-4 gap-2">
      <Link
        href={`/courses/${courseSlug}`}
        className="flex-none flex h-9 w-9 items-center justify-center rounded-lg text-foreground transition-colors hover:bg-surface"
      >
        <X size={20} weight="bold" />
      </Link>

      <div className="flex flex-1 items-center justify-center gap-2 mx-1 max-sm:gap-1 max-sm:mx-0">
        <button
          onClick={goPrev}
          disabled={currentIndex <= 0}
          className="flex-none flex h-7 w-7 items-center justify-center rounded-full text-muted transition-colors hover:bg-surface disabled:opacity-30"
        >
          <CaretLeft size={16} weight="bold" />
        </button>

        <div className="flex items-center gap-1.5 max-sm:gap-1">
          {courseLessons.map((seg, idx) => (
            <button
              key={seg.slug}
              onClick={() => router.push(`/courses/${courseSlug}/${seg.slug}`)}
              className="group relative"
            >
              <div
                className={`h-2 w-10 rounded-full transition-all duration-300 max-md:w-7 max-sm:w-4 ${
                  seg.completed || idx === currentIndex
                    ? idx === currentIndex ? "bg-primary shadow-[0_0_8px_rgba(46,204,113,0.3)]" : "bg-primary/80"
                    : "bg-border"
                }`}
              >
                {idx === currentIndex && !seg.completed && (
                  <div className="h-full w-1/3 rounded-full bg-primary animate-[pulse_2s_infinite]" />
                )}
              </div>
              <span className="absolute -bottom-7 left-1/2 -translate-x-1/2 whitespace-nowrap rounded bg-foreground px-2 py-1 text-[10px] font-medium text-white opacity-0 transition-opacity group-hover:opacity-100 max-sm:hidden">
                {seg.title}
              </span>
            </button>
          ))}
        </div>

        <button
          onClick={goNext}
          disabled={currentIndex === -1 || currentIndex >= courseLessons.length - 1}
          className="flex-none flex h-7 w-7 items-center justify-center rounded-full text-muted transition-colors hover:bg-surface disabled:opacity-30"
        >
          <CaretRight size={16} weight="bold" />
        </button>
      </div>

      <div className="flex flex-none items-center gap-2">
        <div className="flex items-center gap-1 rounded-full border border-amber-200 bg-amber-50 px-2.5 py-1">
          <span className="text-sm font-black text-amber-600">{streak}</span>
          <Lightning size={16} weight="fill" className="text-amber-500" />
        </div>
        <button className="flex h-9 w-9 items-center justify-center rounded-lg text-muted transition-colors hover:bg-surface max-sm:hidden">
          <ChartBar size={20} weight="duotone" />
        </button>
        <button
          onClick={toggleDark}
          className="flex h-9 w-9 items-center justify-center rounded-lg text-muted transition-colors hover:bg-surface"
          title={isDark ? "Switch to light mode" : "Switch to dark mode"}
        >
          {isDark ? <Sun size={20} weight="duotone" /> : <Moon size={20} weight="duotone" />}
        </button>
      </div>
    </header>
  );
}
