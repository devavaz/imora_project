import Link from "next/link";
import Navbar from "@/components/Navbar";
import { PageShell } from "@/components/PageShell";
import { CaretLeft, Exam, Target, Sparkle, CalendarCheck } from "@phosphor-icons/react/dist/ssr";
// The /dist/ssr entry ships no type exports; this one is erased at build, so
// it costs the client bundle nothing.
import type { Icon as PhIcon } from "@phosphor-icons/react";
import Logo3D from "./logo-3d-lazy";

export const metadata = {
  title: "About",
  description:
    "Imora is an active-learning platform for mastering English: real mock exams, focused drills, and AI feedback — learning by doing, not by watching.",
  alternates: { canonical: "https://imora.uz/profile/about" },
};

const PRINCIPLES: { n: string; title: string; body: string }[] = [
  {
    n: "01",
    title: "Practice over theory",
    body: "Every screen asks you to do something — solve, write, speak, recall. Lessons exist to set up practice, never to replace it.",
  },
  {
    n: "02",
    title: "Feedback while it matters",
    body: "Mocks are scored the moment you submit, and writing comes back with corrections in minutes — so you fix mistakes while you still remember making them.",
  },
  {
    n: "03",
    title: "Progress you can see",
    body: "XP, streaks, band estimates and per-skill breakdowns turn a vague goal into a visible climb.",
  },
];

const FEATURES: { title: string; body: string; icon: PhIcon; tint: string; bg: string }[] = [
  {
    title: "Cambridge Mocks",
    body: "Full-length, timed exams in an interface modeled on the real computer-delivered test.",
    icon: Exam,
    tint: "text-blue",
    bg: "bg-blue/10",
  },
  {
    title: "Focused Drills",
    body: "Short sessions targeting one question type at a time, until the pattern sticks.",
    icon: Target,
    tint: "text-primary",
    bg: "bg-primary/10",
  },
  {
    title: "AI Evaluator",
    body: "Writing and Speaking graded in minutes, with corrections and an estimated band.",
    icon: Sparkle,
    tint: "text-violet-500",
    bg: "bg-violet-500/10",
  },
  {
    title: "Study Planner",
    body: "An adaptive schedule built around your exam date and daily goal.",
    icon: CalendarCheck,
    tint: "text-amber-500",
    bg: "bg-amber-500/10",
  },
];

/**
 * "Monument hero" layout: the 3D mark (logo-3d.tsx) floats oversized behind
 * the headline, faded into the page by a radial mask, and tilts toward the
 * pointer from anywhere on the page. The copy then runs editorial — numbered
 * principles instead of a card wall — with a compact feature strip at the end.
 */
export default function AboutPage() {
  return (
    <div className="min-h-screen bg-background text-foreground">
      <Navbar />

      <PageShell as="main" className="space-y-0">
        <Link
          href="/profile"
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-muted transition-colors hover:text-primary"
        >
          <CaretLeft size={16} weight="bold" />
          Back to Profile
        </Link>

        {/* Hero — the mark lives behind the type, not beside it */}
        <section className="relative mt-2 min-h-[480px] max-md:min-h-0">
          <div
            aria-hidden
            className="pointer-events-none absolute -top-8 right-[-56px] h-[520px] w-[520px] [mask-image:radial-gradient(closest-side,black_60%,transparent_100%)] max-md:relative max-md:inset-auto max-md:mx-auto max-md:h-[300px] max-md:w-[300px]"
          >
            <Logo3D />
          </div>

          <div className="relative z-10 max-w-[560px] pt-28 max-md:pt-2">
            <p className="text-xs font-black uppercase tracking-[0.2em] text-primary">About Imora</p>
            <h1 className="mt-3 text-5xl font-black leading-[1.04] tracking-tight max-md:text-3xl">
              Master English
              <br />
              by Doing.
            </h1>
            <p className="mt-5 max-w-[46ch] text-[15px] leading-relaxed text-muted">
              Imora is built on a simple belief: you don&apos;t learn a language by watching. You
              learn it by doing — answering real questions under real timing, writing real essays,
              and getting feedback while it still matters.
            </p>
          </div>
        </section>

        {/* Principles — editorial numbered list */}
        <section className="mt-16 max-md:mt-12">
          <div className="border-t border-border/50">
            {PRINCIPLES.map((p) => (
              <div
                key={p.n}
                className="grid grid-cols-[88px_220px_1fr] items-baseline gap-6 border-b border-border/50 py-7 max-md:grid-cols-[48px_1fr] max-md:gap-x-4 max-md:py-5"
              >
                <span className="text-4xl font-black tracking-tight text-primary/25 max-md:text-2xl">
                  {p.n}
                </span>
                <h2 className="text-[15px] font-black tracking-tight">{p.title}</h2>
                <p className="max-w-[58ch] text-sm leading-relaxed text-muted max-md:col-start-2">
                  {p.body}
                </p>
              </div>
            ))}
          </div>
        </section>

        {/* Feature strip */}
        <section className="mt-14 max-md:mt-10">
          <h2 className="text-[15px] font-black tracking-tight">What you get</h2>
          <div className="mt-4 grid grid-cols-4 gap-4 max-md:grid-cols-2 max-md:gap-3">
            {FEATURES.map((f) => {
              const Icon = f.icon;
              return (
                <div key={f.title} className="pane p-4">
                  <div className={`flex h-8 w-8 items-center justify-center rounded-lg ${f.bg}`}>
                    <Icon size={16} weight="duotone" className={f.tint} />
                  </div>
                  <h3 className="mt-2.5 text-sm font-bold">{f.title}</h3>
                  <p className="mt-1 text-[13px] leading-relaxed text-muted">{f.body}</p>
                </div>
              );
            })}
          </div>
        </section>

        <p className="mt-12 border-t border-border/50 pt-5 text-xs text-muted/60">Imora v1.2.0</p>
      </PageShell>
    </div>
  );
}
