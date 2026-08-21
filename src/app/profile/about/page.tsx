import Link from "next/link";
import Image from "next/image";
import Navbar from "@/components/Navbar";
import { CaretLeft } from "@phosphor-icons/react/dist/ssr";

export const metadata = {
  title: "About Imora — Master IELTS by Doing",
  description: "Learn more about the mission, features, and active learning philosophy of Imora IELTS.",
  alternates: { canonical: "https://imora.uz/profile/about" },
};

const FEATURES = [
  {
    title: "Cambridge Mocks",
    body: "Full-length, timed mock exams in a clean interface modeled after the computerized IELTS test.",
  },
  {
    title: "Focused Drills",
    body: "Short practice sessions targeting specific sections and question types, so you learn the patterns.",
  },
  {
    title: "AI Evaluator",
    body: "Instant analysis of your Writing and Speaking, with grammar corrections and an estimated band.",
  },
  {
    title: "Study Planner",
    body: "An adaptive calendar built around your exam date and daily goal to keep your routine on track.",
  },
];

export default function AboutPage() {
  return (
    <div className="min-h-screen bg-background text-foreground">
      <Navbar />

      <main className="mx-auto max-w-[640px] px-8 pt-7 pb-24 max-md:px-4 max-md:pt-5 max-md:pb-28">
        {/* Back link */}
        <Link
          href="/profile"
          className="mb-8 inline-flex items-center gap-1.5 text-sm font-semibold text-muted hover:text-primary transition-colors"
        >
          <CaretLeft size={16} weight="bold" />
          Back to Profile
        </Link>

        {/* Header */}
        <div className="flex items-center gap-4">
          <Image
            src="/imora.webp"
            alt="Imora"
            width={56}
            height={56}
            className="h-14 w-14 object-contain"
            priority
          />
          <div>
            <h1 className="text-2xl font-semibold tracking-tight">Imora IELTS</h1>
            <p className="text-sm font-semibold text-primary">Master IELTS by Doing</p>
          </div>
        </div>

        <p className="mt-6 text-base text-muted leading-relaxed">
          Imora is an interactive IELTS preparation platform built around active learning. Instead of
          passively watching lessons, you practise directly — with realistic mock exams, focused
          drills, and AI-powered feedback.
        </p>

        {/* Philosophy */}
        <section className="mt-10">
          <h2 className="text-lg font-black tracking-tight">Our philosophy</h2>
          <p className="mt-3 text-sm text-muted leading-relaxed">
            Reading rules and watching tutorials only gets you so far. Real mastery comes from
            practice. We track your accuracy, measure your daily performance, and give you
            target-oriented recommendations to keep you moving toward your dream band score.
          </p>
        </section>

        {/* Features */}
        <section className="mt-10">
          <h2 className="text-lg font-black tracking-tight">What you get</h2>
          <div className="mt-4 space-y-3">
            {FEATURES.map((f) => (
              <div
                key={f.title}
                className="rounded-lg bg-white ring-1 ring-black/[0.04] p-4"
              >
                <h3 className="text-sm font-bold">{f.title}</h3>
                <p className="mt-1 text-sm text-muted leading-relaxed">{f.body}</p>
              </div>
            ))}
          </div>
        </section>

        <p className="mt-12 text-xs text-muted/60">Imora v1.2.0</p>
      </main>
    </div>
  );
}
