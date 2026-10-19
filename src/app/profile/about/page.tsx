import Link from "next/link";
import Navbar from "@/components/Navbar";
import { PageShell } from "@/components/PageShell";
import {
  CaretLeft,
  Exam,
  Target,
  Sparkle,
  Compass,
  UsersThree,
} from "@phosphor-icons/react/dist/ssr";
// The /dist/ssr entry ships no type exports; this one is erased at build, so
// it costs the client bundle nothing.
import type { Icon as PhIcon } from "@phosphor-icons/react";
import { Callout, KeyTerm } from "@/components/lesson/blocks";

import { SITE_URL } from "@/lib/seo";
export const metadata = {
  title: "About",
  description:
    "Imora is an education and career guidance platform for students in Uzbekistan — IELTS practice, AI feedback, and a way to choose what's next. Built by Uzbek students studying abroad.",
  alternates: { canonical: `${SITE_URL}/profile/about` },
};

const OFFER: { title: string; body: string; icon: PhIcon }[] = [
  {
    title: "Mock exams",
    body: "Full-length, timed IELTS tests in an interface modeled on the real computer-delivered exam, scored the moment you submit.",
    icon: Exam,
  },
  {
    title: "Focused drills",
    body: "Short sessions on one question type at a time, until the pattern actually sticks.",
    icon: Target,
  },
  {
    title: "AI feedback",
    body: "Writing and Speaking graded in minutes, with corrections and an estimated band — not a wait until your next class.",
    icon: Sparkle,
  },
  {
    title: "Career guidance",
    body: "A researched map of jobs and majors, and university admissions built on cited entry requirements, tuition and deadlines — not forum guesswork.",
    icon: Compass,
  },
];

const BELIEFS: { title: string; body: string }[] = [
  {
    title: "Practice over theory",
    body: "Every screen asks you to do something — solve, write, speak, recall. Lessons exist to set up practice, never to replace it.",
  },
  {
    title: "Feedback while it matters",
    body: "Corrections arrive while you still remember making the mistake, not a week later.",
  },
  {
    title: "Real numbers, not vague advice",
    body: "Bands, deadlines and tuition figures are things we can point to a source for. If we can't cite it, we don't print it.",
  },
];

/**
 * "Simple MDX" layout: one text column at the lesson-body reading scale
 * (`h2` 18px, `h3` 16px, body 15px — see `components/lesson/mdx-body.tsx`),
 * with a couple of the same lesson blocks (`Callout`, `KeyTerm`) used for
 * texture instead of a bespoke hero. The page reads like an article because
 * it's typeset like one — the same system a lesson body is.
 */
export default function AboutPage() {
  return (
    <div className="min-h-screen bg-background text-foreground">
      <Navbar />

      <PageShell as="main" narrow>
        <Link
          href="/profile"
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-muted transition-colors hover:text-primary"
        >
          <CaretLeft size={16} weight="bold" />
          Back to Profile
        </Link>

        <article className="mt-4">
          <p className="text-xs font-black uppercase tracking-[0.2em] text-primary">About</p>
          <h1 className="mt-2 text-4xl font-black leading-[1.1] tracking-tight max-md:text-3xl">
            Imora
          </h1>
          <p className="mt-4 max-w-[56ch] text-[17px] leading-relaxed text-foreground/90">
            Imora is an education and career guidance platform built for students in
            Uzbekistan — one place to get ready for IELTS, work out what to study, and
            find a real path to getting there.
          </p>

          <Callout type="note" title="Why Imora exists">
            <p>
              We built Imora as students ourselves. All of us are Uzbeks who left home to
              study abroad, and every one of us went through the same scramble: which
              country, which university, which major, what score we actually needed — worked
              out from scattered forum posts and secondhand advice, with no one back home who
              had already done it. Imora is the guide we wished we&apos;d had.
            </p>
          </Callout>

          <h2 className="mt-10 mb-3 text-lg font-bold text-foreground">What you&apos;ll find here</h2>
          <p className="mb-4 max-w-[62ch] text-[15px] leading-relaxed text-foreground/80">
            Everything a student needs to go from learning English to actually using it —
            on a test, in an application, or in a career.
          </p>
          <div className="flex flex-col divide-y divide-border/50 border-y border-border/50">
            {OFFER.map((f) => {
              const Icon = f.icon;
              return (
                <div key={f.title} className="flex gap-3.5 py-4">
                  <Icon size={18} weight="duotone" className="mt-0.5 shrink-0 text-primary" />
                  <p className="text-[15px] leading-relaxed text-foreground/80">
                    <KeyTerm>{f.title}</KeyTerm> — {f.body}
                  </p>
                </div>
              );
            })}
          </div>

          <h2 className="mt-10 mb-3 text-lg font-bold text-foreground">How we teach</h2>
          {BELIEFS.map((b) => (
            <div key={b.title} className="mb-4">
              <h3 className="mb-1 text-base font-bold text-foreground">{b.title}</h3>
              <p className="max-w-[60ch] text-[15px] leading-relaxed text-foreground/80">{b.body}</p>
            </div>
          ))}

          <h2 className="mt-10 mb-3 text-lg font-bold text-foreground">Who&apos;s building it</h2>
          <div className="flex gap-3.5">
            <UsersThree size={18} weight="duotone" className="mt-0.5 shrink-0 text-primary" />
            <p className="max-w-[62ch] text-[15px] leading-relaxed text-foreground/80">
              Imora is made by a small team of Uzbek students studying at universities
              abroad — the same students this platform is for. We&apos;re building the
              resource we needed when we were the ones staring at a blank application form,
              and we keep using it ourselves.
            </p>
          </div>
        </article>

        <p className="mt-12 border-t border-border/50 pt-5 text-xs text-muted/60">
          Made by Uzbek students, from wherever we happen to be studying. Imora v1.2.0
        </p>
      </PageShell>
    </div>
  );
}
