"use client";

import { useState, Suspense } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import Navbar from "@/components/Navbar";
import {
  Check,
  Crown,
  Lightning,
  ArrowLeft,
  CheckCircle,
  Airplane,
  Buildings,
  Sparkle,
  BookOpen,
  Headphones,
  PencilLine,
  Microphone,
  Brain,
  ChartLineUp,
  Flame,
  Trophy,
  UsersThree,
  Star,
  MapPin,
  Clock,
  ArrowRight,
  Quotes,
  GraduationCap,
  SealCheck,
  TrendUp,
} from "@phosphor-icons/react";
import { PaymentModal } from "./payment-modal";
import { type ModalPlan, calculatePlanMetrics } from "./config";

// ─── Static data ──────────────────────────────────────────────────────────────

const CORE_FEATURES = [
  "Unlimited Cambridge mock tests",
  "All reading & listening drills",
  "AI writing feedback (Task 1 & 2)",
  "AI speaking evaluation",
  "Personalised study plan",
  "Band score predictor",
  "3 000+ word vocabulary bank",
  "Progress analytics dashboard",
];

const PLANS = [
  {
    id: "monthly" as ModalPlan,
    name: "Monthly",
    per: "per month",
    badge: null,
    hook: "No commitment",
    tagline: "Start practicing today, cancel anytime.",
    highlight: false,
    extras: [],
    cta: "Get started",
  },
  {
    id: "fivemonth" as ModalPlan,
    name: "5-Month",
    per: "for 5 months",
    badge: "Most popular",
    hook: "The exam sprint",
    tagline: "5 months is exactly how long it takes to go from 6.0 to 7.0+ — if you're consistent.",
    highlight: true,
    extras: [
      { icon: Airplane, text: "\"How to Study Abroad\" private channel" },
      { icon: Sparkle, text: "Study abroad roadmap & checklist" },
    ],
    cta: "Get 5 months",
  },
  {
    id: "yearly" as ModalPlan,
    name: "1 Year",
    per: "for 1 year",
    badge: "Best value",
    hook: "Score, plan, apply",
    tagline: "The full journey — get your band, build your application, and we'll help you get there.",
    highlight: false,
    extras: [
      { icon: Airplane, text: "\"How to Study Abroad\" private channel" },
      { icon: Buildings, text: "Free agency consultation session" },
      { icon: Sparkle, text: "University shortlisting & visa roadmap" },
    ],
    cta: "Get 1 year",
  },
] as const;

const OFFER_FEATURES = [
  {
    icon: BookOpen,
    color: "text-blue",
    bg: "bg-blue/10",
    title: "8 Official Cambridge Books",
    desc: "64 full practice tests — the most complete test bank available.",
  },
  {
    icon: Brain,
    color: "text-violet-500",
    bg: "bg-violet-500/10",
    title: "AI Writing Feedback",
    desc: "Instant Task 1 & Task 2 scoring with band-level comments, any time of day.",
  },
  {
    icon: Microphone,
    color: "text-primary",
    bg: "bg-primary/10",
    title: "AI Speaking Evaluation",
    desc: "Record your answer, get fluency, coherence, and vocabulary scores in seconds.",
  },
  {
    icon: ChartLineUp,
    color: "text-coral",
    bg: "bg-coral/10",
    title: "Band Score Predictor",
    desc: "See your projected band after every session and track your upward trend.",
  },
  {
    icon: Flame,
    color: "text-amber-500",
    bg: "bg-amber-500/10",
    title: "Streaks & XP",
    desc: "Build a daily habit. Earn XP, level up, and unlock exclusive badges as you go.",
  },
  {
    icon: Headphones,
    color: "text-blue",
    bg: "bg-blue/10",
    title: "Podcast Comprehension",
    desc: "Real BBC & VOA episodes with cloze exercises to sharpen listening naturally.",
  },
  {
    icon: Trophy,
    color: "text-amber-600",
    bg: "bg-amber-600/10",
    title: "3 000+ Vocabulary Bank",
    desc: "Spaced-repetition flashcards targeting the Academic Word List and IELTS vocab.",
  },
  {
    icon: UsersThree,
    color: "text-violet-400",
    bg: "bg-violet-400/10",
    title: "Weekly Leaderboard",
    desc: "Compete with students nationally. Top performers earn bonus XP every week.",
  },
  {
    icon: PencilLine,
    color: "text-primary",
    bg: "bg-primary/10",
    title: "Personalised Study Plan",
    desc: "AI builds your weekly schedule based on weak spots, target date, and daily time.",
  },
  {
    icon: Star,
    color: "text-coral",
    bg: "bg-coral/10",
    title: "Daily Drills",
    desc: "5-minute skill drills for reading, listening, grammar, and vocab — every single day.",
  },
  {
    icon: GraduationCap,
    color: "text-primary",
    bg: "bg-primary/10",
    title: "Study Abroad Roadmap",
    desc: "Step-by-step guidance on scholarships, SOPs, recommendation letters, and visas.",
  },
  {
    icon: SealCheck,
    color: "text-violet-500",
    bg: "bg-violet-500/10",
    title: "Free Agency Consultation",
    desc: "1-on-1 with a certified counsellor: profile review, university shortlist, timeline. (1-Year plan)",
  },
];

const TESTIMONIALS = [
  {
    name: "Dilnoza T.",
    score: "7.5",
    prev: "6.0",
    time: "5 months",
    text: "The AI writing feedback was a game-changer — corrections in seconds, not days.",
    city: "Tashkent",
  },
  {
    name: "Jasur M.",
    score: "7.0",
    prev: "5.5",
    time: "4 months",
    text: "The Cambridge tests are exactly like the real exam. By test day I felt ready.",
    city: "Samarkand",
  },
  {
    name: "Nodira K.",
    score: "7.5",
    prev: "6.5",
    time: "3 months",
    text: "The streak system kept me accountable even on the busiest days.",
    city: "Fergana",
  },
];

// ─── Page ─────────────────────────────────────────────────────────────────────

function PricingContent() {
  const [modal, setModal] = useState<ModalPlan | null>(null);
  const searchParams = useSearchParams();
  const paid = searchParams.get("paid") === "1";

  return (
    <div className="min-h-screen bg-background text-foreground">
      <Navbar />
      {modal && <PaymentModal plan={modal} onClose={() => setModal(null)} />}

      <main className="mx-auto max-w-4xl px-4 pt-8 pb-24">

        {/* Back */}
        <Link
          href="/profile"
          className="mb-8 inline-flex items-center gap-1.5 text-xs font-semibold text-muted-foreground hover:text-foreground transition-colors"
        >
          <ArrowLeft size={13} weight="bold" /> Back to profile
        </Link>

        {/* Payment success banner */}
        {paid && (
          <div className="mb-8 flex items-start gap-3 rounded-2xl border border-brand-primary/30 bg-brand-primary/8 px-5 py-4">
            <CheckCircle size={20} weight="fill" className="mt-0.5 shrink-0 text-brand-primary" />
            <div>
              <p className="text-sm font-black text-foreground">Payment received!</p>
              <p className="mt-0.5 text-xs text-muted-foreground">
                Your Pro access is being activated — this usually takes under a minute.
                Refresh your profile if it hasn&apos;t updated yet.
              </p>
            </div>
          </div>
        )}

        {/* Header */}
        <div className="mb-12 space-y-2">
          <p className="text-[11px] font-black uppercase tracking-[0.18em] text-brand-primary">Get9 Pro</p>
          <h1 className="text-4xl font-black tracking-tight leading-tight">
            Score 7.0+.<br />Then fly.
          </h1>
          <p className="text-sm text-muted-foreground max-w-md leading-relaxed">
            Affordable IELTS prep — and for students serious about going abroad, we go further than just the score.
          </p>
        </div>

        {/* Plan cards */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-start">
          {PLANS.map((plan) => {
            const metrics = calculatePlanMetrics(plan.id);
            return (
              <div
                key={plan.id}
                className={
                  plan.highlight
                    ? "relative flex flex-col rounded-2xl border-2 border-brand-primary bg-card p-6 shadow-[0_8px_32px_rgba(46,204,113,0.14)] md:-mt-3 md:-mb-3"
                    : "relative flex flex-col rounded-2xl border border-border bg-card p-6 shadow-sm"
                }
              >
                {/* Badge */}
                {plan.badge && (
                  <div className={`absolute -top-3.5 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full px-4 py-1 text-[10px] font-black uppercase tracking-widest shadow-sm ${
                    plan.highlight
                      ? "bg-brand-primary text-white"
                      : "bg-foreground text-background"
                  }`}>
                    {plan.badge}
                  </div>
                )}

                {/* Plan name + icon */}
                <div className="flex items-center gap-2 mb-4">
                  <div className={`flex h-8 w-8 items-center justify-center rounded-xl ${
                    plan.highlight ? "bg-brand-primary/15" : "bg-secondary"
                  }`}>
                    <Crown
                      size={15}
                      weight={plan.highlight ? "fill" : "duotone"}
                      className={plan.highlight ? "text-brand-primary" : "text-foreground"}
                    />
                  </div>
                  <span className="text-sm font-black">{plan.name}</span>
                </div>

                {/* Hook */}
                <p className={`text-[11px] font-black uppercase tracking-wider mb-1 ${
                  plan.highlight ? "text-brand-primary" : "text-muted-foreground"
                }`}>
                  {plan.hook}
                </p>

                {/* Price */}
                <div className="mb-1">
                  <span className="text-3xl font-black tracking-tight">{metrics.formattedPrice}</span>
                  <span className="ml-1 text-sm text-muted-foreground">so&apos;m</span>
                </div>
                <div className="flex items-center gap-2 mb-1">
                  <p className="text-xs text-muted-foreground">{plan.per} · {plan.id === "monthly" ? "" : "≈ "}{metrics.formattedMonthly}/mo</p>
                </div>
                {metrics.savings > 0 && (
                  <p className="text-[11px] font-black text-brand-primary mb-1">Save {metrics.formattedSavings}</p>
                )}

                {/* Tagline */}
                <p className="text-xs text-muted-foreground leading-relaxed mb-5 mt-2 min-h-[2.5rem]">
                  {plan.tagline}
                </p>

                {/* Plan-specific extras */}
                {plan.extras.length > 0 && (
                  <div className="mb-5 space-y-2 rounded-xl bg-brand-primary/5 border border-brand-primary/10 p-3">
                    {plan.extras.map(({ icon: Icon, text }) => (
                      <div key={text} className="flex items-start gap-2">
                        <Icon size={13} weight="fill" className="mt-0.5 shrink-0 text-brand-primary" />
                        <span className="text-xs font-semibold text-foreground leading-snug">{text}</span>
                      </div>
                    ))}
                  </div>
                )}

                {/* CTA */}
                <button
                  onClick={() => setModal(plan.id)}
                  className={`mt-auto flex w-full items-center justify-center gap-2 rounded-xl py-3 text-sm font-black transition-all ${
                    plan.highlight
                      ? "bg-brand-primary text-white hover:bg-brand-wine hover:shadow-[0_4px_16px_rgba(46,204,113,0.3)] active:scale-[0.98]"
                      : "border border-border text-foreground hover:bg-secondary"
                  }`}
                >
                  <Lightning size={14} weight={plan.highlight ? "fill" : "bold"} />
                  {plan.cta}
                </button>
              </div>
            );
          })}
        </div>

        <p className="mt-4 text-center text-xs text-muted-foreground">
          Secure checkout · cancel anytime · 30-day money-back guarantee
        </p>

        {/* ── What we offer ─────────────────────────────────────────────── */}
        <div className="mt-16">
          <p className="text-[11px] font-black uppercase tracking-[0.18em] text-brand-primary mb-1">What you get</p>
          <h2 className="text-2xl font-black tracking-tight mb-1">Everything built to get you to 7.0+</h2>
          <p className="text-sm text-muted-foreground mb-6 max-w-lg leading-relaxed">
            Every Pro feature in one place — adaptive, fast, and designed around how Uzbek students actually study for IELTS.
          </p>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {OFFER_FEATURES.map(({ icon: Icon, color, bg, title, desc }) => (
              <div
                key={title}
                className="flex items-start gap-3.5 rounded-2xl border border-border bg-card p-5 transition-all hover:border-brand-primary/20 hover:shadow-sm"
              >
                <div className={`mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${bg}`}>
                  <Icon size={18} weight="duotone" className={color} />
                </div>
                <div>
                  <p className="text-sm font-bold text-foreground">{title}</p>
                  <p className="mt-0.5 text-xs text-muted-foreground leading-relaxed">{desc}</p>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* ── Testimonials ───────────────────────────────────────────────── */}
        <div className="mt-14">
          <p className="text-[11px] font-black uppercase tracking-[0.18em] text-brand-primary mb-1">Student results</p>
          <h2 className="text-2xl font-black tracking-tight mb-5">Real scores from real students</h2>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            {TESTIMONIALS.map(({ name, score, prev, time, text, city }) => (
              <div key={name} className="flex flex-col gap-4 rounded-2xl border border-border bg-card p-6">
                <Quotes size={20} weight="fill" className="text-brand-primary/40" />
                <p className="text-sm text-foreground/80 leading-relaxed flex-1">{text}</p>
                <div className="flex items-center justify-between border-t border-border pt-4">
                  <div>
                    <p className="text-sm font-black text-foreground">{name}</p>
                    <p className="text-xs text-muted-foreground flex items-center gap-1">
                      <MapPin size={11} weight="fill" /> {city}
                    </p>
                  </div>
                  <div className="text-right">
                    <div className="flex items-baseline gap-1 justify-end">
                      <span className="text-xs text-muted-foreground line-through">{prev}</span>
                      <ArrowRight size={11} className="text-brand-primary" />
                      <span className="text-base font-black text-brand-primary">{score}</span>
                    </div>
                    <p className="text-[11px] text-muted-foreground flex items-center gap-1 justify-end">
                      <Clock size={11} /> in {time}
                    </p>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* ── Core features — all plans ─────────────────────────────────── */}
        <div className="mt-14 rounded-2xl border border-border bg-card p-6">
          <p className="mb-1 text-xs font-black uppercase tracking-wider text-muted-foreground">
            Everything included — all plans
          </p>
          <p className="mb-5 text-xs text-muted-foreground">5-Month and 1-Year plans also include study abroad extras above.</p>
          <ul className="grid grid-cols-2 gap-x-6 gap-y-3 max-sm:grid-cols-1">
            {CORE_FEATURES.map((f) => (
              <li key={f} className="flex items-start gap-2.5">
                <span className="mt-0.5 flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded-full bg-brand-primary/15">
                  <Check size={10} weight="bold" className="text-brand-primary" />
                </span>
                <span className="text-sm text-foreground/75">{f}</span>
              </li>
            ))}
          </ul>
        </div>

        {/* Social proof */}
        <div className="mt-10 flex items-center justify-center gap-10">
          {[
            { icon: UsersThree, top: "12 000+", bot: "learners" },
            { icon: TrendUp,    top: "+1.5",    bot: "avg band gain" },
            { icon: SealCheck,  top: "4.9 ★",   bot: "student rating" },
          ].map(({ icon: Icon, top, bot }) => (
            <div key={bot} className="flex items-center gap-2.5">
              <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-brand-primary/10">
                <Icon size={15} weight="duotone" className="text-brand-primary" />
              </div>
              <div className="text-left">
                <p className="text-sm font-black leading-tight">{top}</p>
                <p className="text-[11px] text-muted-foreground">{bot}</p>
              </div>
            </div>
          ))}
        </div>

        {/* Free option */}
        <p className="mt-8 text-center text-sm text-muted-foreground">
          Not ready yet?{" "}
          <Link
            href="/home"
            className="font-semibold text-foreground underline underline-offset-2 hover:text-brand-primary transition-colors"
          >
            Continue for free
          </Link>
        </p>

        {/* FAQ */}
        <div className="mt-12 space-y-2">
          <h2 className="mb-4 text-xs font-black uppercase tracking-wider text-muted-foreground">FAQ</h2>
          {[
            {
              q: "What is the Study Abroad private channel?",
              a: "A private Telegram channel where we share step-by-step guides on how to find scholarships, write SOPs, get recommendation letters, and navigate visa applications — all tailored for Uzbek students.",
            },
            {
              q: "What does the free agency consultation include?",
              a: "A 1-on-1 session with our partner agency team: they review your profile, suggest universities that fit your score and budget, and outline the application timeline. Fully included in the 1-Year plan.",
            },
            {
              q: "How do I pay?",
              a: "You can transfer via UzCard/Humo and send a screenshot of your receipt to our Telegram — we activate your account within 5 minutes. International cards are also accepted via LemonSqueezy.",
            },
            {
              q: "Can I switch plans later?",
              a: "Yes. If you start Monthly and later upgrade, your remaining days carry over and the new period extends from your current expiry.",
            },
            {
              q: "What if I'm not satisfied?",
              a: "30-day full refund, no questions asked. Email us and it's done within 24 hours.",
            },
            {
              q: "Do future features cost extra?",
              a: "Never. Every new feature ships to Pro users first and stays included.",
            },
          ].map(({ q, a }) => (
            <details key={q} className="group rounded-xl border border-border bg-card">
              <summary className="flex cursor-pointer list-none items-center justify-between px-4 py-3.5 text-sm font-semibold text-foreground">
                {q}
                <span className="text-muted-foreground text-lg leading-none transition-transform group-open:rotate-45">+</span>
              </summary>
              <p className="px-4 pb-4 text-sm text-muted-foreground leading-relaxed">{a}</p>
            </details>
          ))}
        </div>

      </main>
    </div>
  );
}

export default function PricingPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-background text-foreground" />}>
      <PricingContent />
    </Suspense>
  );
}
