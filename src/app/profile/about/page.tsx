import Link from "next/link";
import Image from "next/image";
import Navbar from "@/components/Navbar";
import {
  CaretLeft,
  Target,
  Sparkle,
  BookOpenText,
  Exam,
  ChatTeardropText,
  CalendarCheck,
  Heart,
} from "@phosphor-icons/react/dist/ssr";

export const metadata = {
  title: "About Get9 — Master IELTS by Doing",
  description: "Learn more about the mission, features, and active learning philosophy of Get9 IELTS.",
};

export default function AboutPage() {
  return (
    <div className="min-h-screen bg-background text-foreground">
      <Navbar />

      <main className="mx-auto max-w-[800px] px-8 pt-7 pb-24 max-md:px-4 max-md:pt-5 max-md:pb-28">
        {/* Back Link */}
        <div className="mb-6">
          <Link
            href="/profile"
            className="inline-flex items-center gap-1.5 text-sm font-semibold text-muted hover:text-primary transition-colors group"
          >
            <CaretLeft size={16} weight="bold" className="transition-transform group-hover:-translate-x-0.5" />
            Back to Profile
          </Link>
        </div>

        {/* Brand Card */}
        <div className="rounded-3xl bg-white ring-1 ring-black/[0.04] shadow-[0_1px_3px_rgba(0,0,0,0.04),0_6px_20px_-12px_rgba(12,23,17,0.12)] p-8 max-md:p-6 mb-8 text-center relative overflow-hidden">
          {/* Subtle background decoration */}
          <div className="absolute top-0 right-0 w-48 h-48 bg-primary/5 rounded-full blur-3xl -z-10" />
          <div className="absolute bottom-0 left-0 w-32 h-32 bg-blue/5 rounded-full blur-2xl -z-10" />

          <div className="flex justify-center mb-4">
            <div className="relative h-20 w-20 items-center justify-center rounded-2xl bg-gradient-to-br from-primary to-[#1a9f54] text-white shadow-[0_8px_24px_-8px_rgba(13,140,78,0.45)] flex">
              <Image
                src="/imora.png"
                alt="Get9 Logo"
                width={80}
                height={80}
                className="h-16 w-16 object-contain"
                priority
              />
            </div>
          </div>

          <h1 className="text-3xl font-black tracking-tight text-foreground max-md:text-2xl">
            Get9 IELTS
          </h1>
          <p className="mt-2 text-sm font-semibold text-primary uppercase tracking-wider">
            Master IELTS by Doing
          </p>
          <p className="mt-4 text-base text-muted max-w-xl mx-auto leading-relaxed">
            Get9 is an interactive IELTS preparation platform designed around active learning. 
            We replace passive lesson watching with immediate, hands-on practice, 
            realistic mock exams, and state-of-the-art AI-powered feedback.
          </p>
        </div>

        {/* Mission Section */}
        <div className="space-y-6">
          <div className="rounded-2xl bg-white ring-1 ring-black/[0.04] shadow-[0_1px_3px_rgba(0,0,0,0.04),0_6px_20px_-12px_rgba(12,23,17,0.12)] p-6 max-md:p-5">
            <div className="flex items-center gap-3 border-b border-border/40 pb-4 mb-4">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary/10">
                <Target size={20} weight="duotone" className="text-primary" />
              </div>
              <h2 className="text-lg font-black tracking-tight text-foreground">Our Philosophy</h2>
            </div>
            <p className="text-sm text-muted leading-relaxed">
              Traditional study methods focus on reading rules and watching tutorials, but true mastery 
              comes from practice. Get9 is built on the core belief that <strong>the only way to improve is by doing</strong>. 
              We track your accuracy, calculate your daily performance, and give you target-oriented study recommendations 
              to keep you moving toward your dream band score.
            </p>
          </div>

          {/* Key Features Grid */}
          <div className="rounded-2xl bg-white ring-1 ring-black/[0.04] shadow-[0_1px_3px_rgba(0,0,0,0.04),0_6px_20px_-12px_rgba(12,23,17,0.12)] p-6 max-md:p-5">
            <div className="flex items-center gap-3 border-b border-border/40 pb-4 mb-5">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary/10">
                <Sparkle size={20} weight="duotone" className="text-primary" />
              </div>
              <h2 className="text-lg font-black tracking-tight text-foreground">Core Platform Pillars</h2>
            </div>

            <div className="grid grid-cols-2 gap-4 max-sm:grid-cols-1">
              <div className="rounded-xl border border-border/50 bg-surface/50 p-4 transition-all hover:bg-white hover:shadow-sm">
                <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-blue/10 mb-3">
                  <Exam size={18} weight="duotone" className="text-blue" />
                </div>
                <h3 className="text-sm font-bold text-foreground">Cambridge Mocks</h3>
                <p className="mt-1 text-xs text-muted leading-relaxed">
                  Real full-length mock exams featuring a clean, timed interface modeled directly after the computerized IELTS exam.
                </p>
              </div>

              <div className="rounded-xl border border-border/50 bg-surface/50 p-4 transition-all hover:bg-white hover:shadow-sm">
                <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-primary/10 mb-3">
                  <BookOpenText size={18} weight="duotone" className="text-primary" />
                </div>
                <h3 className="text-sm font-bold text-foreground">Focused Drills</h3>
                <p className="mt-1 text-xs text-muted leading-relaxed">
                  Micro-practice sessions targeting specific sections and IELTS question types. Learn patterns and excel in details.
                </p>
              </div>

              <div className="rounded-xl border border-border/50 bg-surface/50 p-4 transition-all hover:bg-white hover:shadow-sm">
                <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-coral/10 mb-3">
                  <ChatTeardropText size={18} weight="duotone" className="text-coral" />
                </div>
                <h3 className="text-sm font-bold text-foreground">AI Evaluator</h3>
                <p className="mt-1 text-xs text-muted leading-relaxed">
                  Instant, deep analysis of your Writing and Speaking performance. Receive grammar corrections and estimated bands.
                </p>
              </div>

              <div className="rounded-xl border border-border/50 bg-surface/50 p-4 transition-all hover:bg-white hover:shadow-sm">
                <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-violet-500/10 mb-3">
                  <CalendarCheck size={18} weight="duotone" className="text-violet-500" />
                </div>
                <h3 className="text-sm font-bold text-foreground">Smart Study Planner</h3>
                <p className="mt-1 text-xs text-muted leading-relaxed">
                  An adaptive calendar structured around your exam date and daily goal, keeping your preparation routine on track.
                </p>
              </div>
            </div>
          </div>

          {/* Version Info Card */}
          <div className="rounded-2xl bg-white ring-1 ring-black/[0.04] shadow-[0_1px_3px_rgba(0,0,0,0.04),0_6px_20px_-12px_rgba(12,23,17,0.12)] p-5 text-center">
            <p className="text-xs text-muted font-medium">
              Get9 v1.2.0
            </p>
            <div className="mt-2 flex items-center justify-center gap-1 text-[11px] text-muted/60">
              <span>Made with</span>
              <Heart size={10} weight="fill" className="text-coral animate-pulse" />
              <span>for IELTS aspirants worldwide</span>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
