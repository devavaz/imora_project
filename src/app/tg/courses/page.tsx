"use client";

import { createElement } from "react";
import { useQuery } from "@tanstack/react-query";
import { useAuth } from "@/context/AuthContext";
import { useTelegramNav } from "@/hooks/useTelegramNav";
import { useTelegram } from "@/context/TelegramContext";
import { resolveIcon } from "@/lib/icons";
import { courseConfigs } from "@/data/courses/config";
import {
  CheckCircle,
  BookOpen,
  Lock,
} from "@phosphor-icons/react";

interface CourseProgress {
  [courseSlug: string]: {
    completedLessons: string[];
    totalLessons: number;
  };
}

export default function TgCourses() {
  const { tg } = useTelegram();
  const { user } = useAuth();

  const { data, isLoading } = useQuery<CourseProgress>({
    queryKey: ["tg-courses", user?.uid ?? null],
    queryFn: async () => {
      const r = await fetch("/api/courses/progress/all");
      if (!r.ok) throw new Error(`Failed to load courses (${r.status})`);
      return r.json();
    },
    enabled: !!user,
  });

  useTelegramNav({ backPath: "/tg" });

  // Group courses by category
  const categories = [
    { id: "math", label: "Listening", color: "#10b981" },
    { id: "english", label: "Reading", color: "#8b5cf6" },
    { id: "writing", label: "Writing", color: "#ff6b6b" },
    { id: "sat", label: "IELTS Exam", color: "#2ecc71" },
  ];

  return (
    <div className="p-5 animate-fade-up">
      <h1 className="text-xl font-black text-foreground">Courses</h1>
      <p className="mt-0.5 text-xs text-muted">Track your progress across all subjects.</p>

      {isLoading ? (
        <div className="mt-5 space-y-3">
          {[1, 2, 3, 4, 5].map((i) => (
            <div key={i} className="h-20 animate-pulse rounded-2xl bg-surface" />
          ))}
        </div>
      ) : (
        <div className="mt-5 space-y-6">
          {categories.map((cat) => {
            const catCourses = courseConfigs
              .filter((c) => c.category === cat.id)
              .sort((a, b) => a.order - b.order);
            if (catCourses.length === 0) return null;

            return (
              <div key={cat.id}>
                <div className="flex items-center gap-2 mb-3">
                  <div
                    className="h-2.5 w-2.5 rounded-full"
                    style={{ backgroundColor: cat.color }}
                  />
                  <h2 className="text-sm font-bold text-foreground">{cat.label}</h2>
                  <span className="text-[10px] font-medium text-muted">
                    {catCourses.length} courses
                  </span>
                </div>

                <div className="space-y-2">
                  {catCourses.map((course) => {
                    const progress = data?.[course.slug];
                    const completed = progress?.completedLessons?.length || 0;
                    const total = progress?.totalLessons || 0;
                    const pct = total > 0 ? Math.round((completed / total) * 100) : 0;
                    const isDone = pct === 100 && total > 0;
                    const icon = resolveIcon(course.icon);

                    return (
                      <button
                        key={course.slug}
                        onClick={() => {
                          tg?.openLink(
                            `${window.location.origin}/courses/${course.slug}`,
                            { try_instant_view: false }
                          );
                        }}
                        className={`flex w-full items-center gap-3.5 rounded-xl border p-3.5 text-left transition-all active:scale-[0.98] ${
                          isDone
                            ? "border-primary/25 bg-primary/5"
                            : "border-border bg-white"
                        }`}
                      >
                        <div className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br ${course.bg} ring-1 ring-border/30`}>
                          {createElement(icon, {
                            size: 20,
                            weight: "duotone" as const,
                            className: course.color,
                          })}
                        </div>

                        <div className="min-w-0 flex-1">
                          <p className="text-[13px] font-bold leading-tight text-foreground truncate">
                            {course.title}
                          </p>
                          <p className="mt-0.5 text-[10px] text-muted truncate">{course.subtitle}</p>
                          {total > 0 && (
                            <div className="mt-2 flex items-center gap-2">
                              <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-surface ring-1 ring-border/30">
                                <div
                                  className={`h-full rounded-full transition-all duration-700 ${
                                    isDone
                                      ? "bg-gradient-to-r from-primary to-emerald-400"
                                      : pct > 0
                                      ? "bg-muted/30"
                                      : ""
                                  }`}
                                  style={{ width: `${pct}%` }}
                                />
                              </div>
                              <span className="text-[9px] font-semibold text-muted">
                                {completed}/{total}
                              </span>
                            </div>
                          )}
                        </div>

                        <div className="shrink-0">
                          {isDone ? (
                            <CheckCircle size={18} weight="fill" className="text-primary" />
                          ) : total > 0 && completed > 0 ? (
                            <span className="text-[10px] font-bold text-muted">{pct}%</span>
                          ) : (
                            <Lock size={14} weight="duotone" className="text-muted/40" />
                          )}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
