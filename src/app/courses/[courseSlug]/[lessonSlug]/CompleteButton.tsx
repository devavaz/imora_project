"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { useXpPill } from "@/context/XpPillContext";
import { useAuth } from "@/context/AuthContext";
import { useEffect } from "react";
import { CaretRight, CheckCircle, Trophy, Star, Certificate } from "@phosphor-icons/react";
import AuthModal from "@/components/AuthModal";

export default function CompleteButton({
  courseSlug,
  lessonSlug,
  nextLessonSlug,
  courseTitle,
}: {
  courseSlug: string;
  lessonSlug: string;
  nextLessonSlug: string | null;
  courseTitle?: string;
}) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [showCelebration, setShowCelebration] = useState(false);
  const [showAuthModal, setShowAuthModal] = useState(false);
  const [xpEarned, setXpEarned] = useState(0);
  const { showXp } = useXpPill();

  const handleComplete = async () => {
    if (isSubmitting) return;

    if (!user) {
      setShowAuthModal(true);
      return;
    }

    setIsSubmitting(true);

    // Optimistically update the cache immediately
    const previousProgress = queryClient.getQueryData<any[]>(["courseProgress"]);
    queryClient.setQueryData(["courseProgress"], (old: any[] | undefined) => {
      if (!old) return old;
      return old.map((course: any) => {
        if (course.courseSlug !== courseSlug) return course;
        const alreadyCompleted = course.completedLessons?.includes(lessonSlug);
        if (alreadyCompleted) return course;
        return {
          ...course,
          completedLessons: [...(course.completedLessons || []), lessonSlug],
          completedCount: (course.completedCount || 0) + 1,
          progress: Math.round(((course.completedCount || 0) + 1) / (course.totalCount || 1) * 100),
        };
      });
    });

    // Navigate immediately (don't wait for server) — unless it's the last lesson
    const isLastLesson = !nextLessonSlug;
    if (!isLastLesson) {
      showXp(50, "Lesson complete");
      router.push(`/courses/${courseSlug}/${nextLessonSlug}`);
    }

    // Sync with server in background
    try {
      const res = await fetch("/api/courses/progress", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "complete_lesson",
          courseSlug,
          lessonSlug,
        }),
      });

      if (!res.ok) {
        // Rollback optimistic update
        queryClient.setQueryData(["courseProgress"], previousProgress);
        toast.error("Failed to save progress. Please try again.");
        return;
      }

      const data = await res.json();

      // Refetch to get authoritative server state
      queryClient.invalidateQueries({ queryKey: ["courseProgress"] });
      queryClient.invalidateQueries({ queryKey: ["home"] });

      if (data.courseCompleted) {
        setXpEarned(data.xpEarned || 250);
        setShowCelebration(true);
        return;
      }

      // For the last lesson that didn't complete the course
      if (isLastLesson) {
        showXp(data.xpEarned > 0 ? data.xpEarned : 50, "Lesson complete");
        router.push("/courses");
      }
    } catch (e) {
      console.error(e);
      // Rollback optimistic update
      queryClient.setQueryData(["courseProgress"], previousProgress);
      toast.error("Something went wrong. Please try again.");
    } finally {
      if (!showCelebration) {
        setIsSubmitting(false);
      }
    }
  };

  const handleCelebrationClose = () => {
    setShowCelebration(false);
    setIsSubmitting(false);
    router.push("/courses");
  };

  useEffect(() => {
    if (showCelebration) {
      const duration = 3000;
      const end = Date.now() + duration;

      const frame = () => {
        import("canvas-confetti").then(({ default: confetti }) => {
          confetti({
            particleCount: 5,
            angle: 60,
            spread: 55,
            origin: { x: 0 },
            colors: ["#2ECC71", "#fbbf24", "#3B82F6", "#EF4444", "#A855F7"],
            zIndex: 101,
          });
          confetti({
            particleCount: 5,
            angle: 120,
            spread: 55,
            origin: { x: 1 },
            colors: ["#2ECC71", "#fbbf24", "#3B82F6", "#EF4444", "#A855F7"],
            zIndex: 101,
          });
        });

        if (Date.now() < end) {
          requestAnimationFrame(frame);
        }
      };
      frame();
    }
  }, [showCelebration]);

  return (
    <>
<button
        onClick={handleComplete}
        disabled={isSubmitting}
        className="group flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold text-primary transition-all hover:bg-primary/8 disabled:opacity-50"
      >
        {isSubmitting ? (
          <>
            <svg className="h-4 w-4 animate-spin" viewBox="0 0 24 24" fill="none">
              <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="3" />
              <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v4a4 4 0 00-4 4H4z" />
            </svg>
            Saving…
          </>
        ) : nextLessonSlug ? (
          <>
            <CheckCircle size={18} weight="regular" className="transition-transform group-hover:scale-110" />
            Complete &amp; Continue
            <CaretRight size={14} weight="bold" className="opacity-60" />
          </>
        ) : (
          <>
            <CheckCircle size={18} weight="regular" className="transition-transform group-hover:scale-110" />
            Finish Course
          </>
        )}
      </button>

      <AuthModal isOpen={showAuthModal} onClose={() => setShowAuthModal(false)} initialView="signin" />

      {showCelebration && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/50 backdrop-blur-sm animate-in fade-in duration-300">
          <div className="relative mx-4 w-full max-w-sm overflow-hidden rounded-3xl border border-border bg-white shadow-[0_24px_60px_rgba(0,0,0,0.12)] animate-in zoom-in-95 duration-300">

            {/* Top accent strip */}
            <div className="h-1 w-full bg-gradient-to-r from-primary via-emerald-400 to-primary" />

            {/* Header */}
            <div className="flex items-center justify-between border-b border-border px-6 py-4">
              <div className="flex items-center gap-2.5">
                <Trophy size={18} weight="duotone" className="text-amber-500" />
                <span className="text-sm font-bold text-foreground">Course Complete</span>
              </div>
              <span className="rounded-full bg-amber-50 px-2.5 py-1 text-[10px] font-bold text-amber-600">
                🎉 Well done!
              </span>
            </div>

            {/* Body */}
            <div className="px-6 py-5">
              <p className="text-sm text-muted">
                You finished{" "}
                <span className="font-bold text-foreground">{courseTitle || "the course"}</span>.
                Keep the momentum going!
              </p>

              {/* Reward tiles */}
              <div className="mt-4 flex gap-3">
                <div className="flex flex-1 items-center gap-3 rounded-2xl border border-amber-200/60 bg-amber-50/80 px-4 py-3">
                  <Star size={18} weight="fill" className="shrink-0 text-amber-500" />
                  <div>
                    <p className="text-sm font-black text-amber-700">+{xpEarned} XP</p>
                    <p className="text-[10px] font-semibold uppercase tracking-wide text-amber-500/80">Earned</p>
                  </div>
                </div>
                <div className="flex flex-1 items-center gap-3 rounded-2xl border border-primary/20 bg-primary/5 px-4 py-3">
                  <Certificate size={18} weight="duotone" className="shrink-0 text-primary" />
                  <div>
                    <p className="text-sm font-black text-primary">Certified</p>
                    <p className="text-[10px] font-semibold uppercase tracking-wide text-primary/60">New badge</p>
                  </div>
                </div>
              </div>
            </div>

            {/* Footer CTA */}
            <div className="border-t border-border px-6 py-4">
              <button
                onClick={handleCelebrationClose}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-primary px-6 py-3 text-sm font-bold text-white transition-all hover:bg-primary-hover hover:shadow-[0_0_20px_rgba(46,204,113,0.3)] active:scale-[0.98]"
              >
                Back to Courses
                <CaretRight size={14} weight="bold" />
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
