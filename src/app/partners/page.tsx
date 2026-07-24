"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Navbar from "@/components/Navbar";
import {
  Check,
  ArrowLeft,
  ArrowRight,
  ShieldCheck,
  CaretDown,
  Chalkboard,
  Buildings,
  UsersThree,
  ChartLineUp,
  Sparkle,
  HandCoins,
  QrCode,
  GraduationCap,
} from "@phosphor-icons/react";
import {
  type PartnerAudience,
  type TeacherTier,
  type BusinessTier,
  TEACHER_TIERS,
  BUSINESS_TIERS,
  BASE_MONTHLY_PRICE,
  formatCurrency,
} from "./config";
import {
  telegramChatUrl,
  businessInquiryTelegramMessage,
} from "@/lib/telegram";
import { cn } from "@/lib/utils";
import { TeacherPartnerModal } from "./teacher-partner-modal";

// ─── Copy & Hooks ─────────────────────────────────────────────────────────────

const TEACHER_STEPS = [
  {
    icon: QrCode,
    title: "1. Grab Your Teacher Pass",
    body: "Create your free partner account in 10 seconds. Get your unique student discount link & code.",
  },
  {
    icon: GraduationCap,
    title: "2. Outsource Mock Grading",
    body: "Your students join at 10-15% off. Get9 AI checks writing & speaking and tracks their band scores live.",
  },
  {
    icon: HandCoins,
    title: "3. Earn 20%–30% Recurring",
    body: "Collect passive income every month to your UzCard/Humo for as long as your students stay active.",
  },
];

const BUSINESS_HIGHLIGHTS = [
  {
    icon: UsersThree,
    title: "Zero Grading Overhead",
    body: "Automate IELTS Reading, Listening, Writing & Speaking practice across all branches.",
  },
  {
    icon: ChartLineUp,
    title: "Actionable Class Analytics",
    body: "Track accuracy trends, group band score growth, and individual student attempt histories.",
  },
  {
    icon: Sparkle,
    title: "New Recurring Revenue",
    body: "Earn up to 30% revenue share or license wholesale seats at bulk discount rates.",
  },
];

const TEACHER_FAQ = [
  {
    q: "Is it really 100% free for teachers and tutors?",
    a: "Yes! Teachers never pay a single so'm. Your teacher dashboard, student tracking tools, assignment features, and referral code are free forever.",
  },
  {
    q: "How much recurring passive income can I earn?",
    a: "You earn 20% to 30% monthly commission on every active Pro student. For example, 30 active students on Master/Studio tier earns you up to 450,000–600,000+ so'm in passive income every single month.",
  },
  {
    q: "How does it save me 10+ hours of work per week?",
    a: "Instead of manually grading student essays, recording voice notes for speaking, or checking paper mock tests, Get9 provides instant AI band evaluations and detailed breakdown analysis. You simply review their live dashboard results.",
  },
  {
    q: "How do my students get their discount?",
    a: "When your students enter your custom teacher code or sign up via your share link, a 10% to 15% discount is applied automatically at checkout.",
  },
  {
    q: "How & when do I receive payouts?",
    a: "Payouts are transferred directly to your UzCard or Humo card on the 1st of every month. VIP partners enjoy instant withdrawal upon request.",
  },
  {
    q: "Can I assign homework and mock tests to my students?",
    a: "Yes! Master & Top Educator tier partners can assign full IELTS mocks, listening drills, or reading passages directly to their student groups and track completion live.",
  },
  {
    q: "What if a student cancels or stops paying?",
    a: "You earn recurring commission for every month the student remains an active Pro user. If a student pauses or cancels, commission for that student simply pauses until they re-subscribe.",
  },
  {
    q: "Do I need technical skills or a website to get started?",
    a: "Not at all. Once registered, you get a ready-to-share Telegram link & code. You can copy-paste it directly to your Telegram groups or channels in 1 click.",
  },
];

const BUSINESS_FAQ = [
  {
    q: "How does the Academy Revenue Share / Commission work?",
    a: "Your center gets two flexible models: (1) Referral Revenue Share — earn up to 30% recurring monthly commission when students pay directly, or (2) Bulk Seat Licensing — buy wholesale seats at discounted volume rates for your tuition packages.",
  },
  {
    q: "How does Get9 help our teachers and managers?",
    a: "Get9 automates the heaviest part of IELTS teaching — mock checking and daily drill tracking. Teachers get access to class dashboards, leaderboards, and automated assignment tools.",
  },
  {
    q: "Can we put our Learning Center logo on the platform?",
    a: "Yes! Premier Academy and Enterprise tiers support co-branding and custom portal setups so your students practice in an environment branded with your school's name.",
  },
  {
    q: "Can we pay via official bank invoice or corporate UzCard?",
    a: "Yes, we support official corporate bank transfers, invoices, and direct Card payments with official documentation for accounting.",
  },
  {
    q: "Can we manage multiple branches under one organization account?",
    a: "Yes. Premier Academy & Enterprise plans allow multi-branch administration, where branch managers and individual teachers get delegated control over their own class cohorts.",
  },
  {
    q: "How long does onboarding and setup take for an academy?",
    a: "Setup takes less than 15 minutes. We issue your center's portal link & codes, conduct a 20-minute Zoom/Telegram onboarding for your teaching staff, and assist with initial student imports.",
  },
  {
    q: "Is student practice data private and secure?",
    a: "Absolutely. Student attempt data, essay submissions, and band trajectories are securely stored and accessible strictly by your center's assigned teachers and admins.",
  },
];

// ─── Cards ────────────────────────────────────────────────────────────────────

const REC_CARD =
  "z-[1] border-2 border-primary px-5 pb-5 pt-7 shadow-[0_16px_40px_-12px_rgba(46,204,113,0.28)] ring-4 ring-primary/[0.07] md:scale-[1.02]";
const BASE_CARD =
  "border border-border/80 px-5 py-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)] hover:border-border hover:shadow-md";

function FeatureList({ features, isRec }: { features: string[]; isRec?: boolean }) {
  return (
    <ul className="mt-4 flex flex-1 flex-col gap-2 border-t border-border/60 pt-4">
      {features.map((f) => (
        <li key={f} className="flex items-start gap-2">
          <span
            className={cn(
              "mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full",
              isRec ? "bg-primary/12 text-primary" : "bg-secondary text-muted-foreground",
            )}
          >
            <Check size={10} weight="bold" />
          </span>
          <span className="text-[13px] leading-snug text-foreground/80">{f}</span>
        </li>
      ))}
    </ul>
  );
}

const CTA_CLASS =
  "mt-5 flex w-full items-center justify-center gap-2 rounded-xl py-3 text-sm font-black transition-all active:scale-[0.98]";

function tierCtaTone(isRec?: boolean) {
  return isRec
    ? "bg-primary text-white shadow-[0_6px_18px_rgba(46,204,113,0.32)] hover:bg-primary-hover hover:shadow-[0_8px_22px_rgba(46,204,113,0.38)]"
    : "border border-border bg-white text-foreground hover:border-foreground/25 hover:bg-secondary/50";
}

function TierCtaLink({
  href,
  label,
  isRec,
}: {
  href: string;
  label: string;
  isRec?: boolean;
}) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className={cn(CTA_CLASS, tierCtaTone(isRec))}
    >
      {label}
      <ArrowRight size={15} weight="bold" />
    </a>
  );
}

function TierCtaButton({
  label,
  isRec,
  onClick,
}: {
  label: string;
  isRec?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(CTA_CLASS, tierCtaTone(isRec), "cursor-pointer")}
    >
      {label}
      <ArrowRight size={15} weight="bold" />
    </button>
  );
}

function TeacherTierCard({
  tier,
  onSelect,
}: {
  tier: TeacherTier;
  onSelect: (tier: TeacherTier) => void;
}) {
  const isRec = tier.highlight;

  return (
    <article
      className={cn(
        "relative flex flex-col rounded-2xl bg-white transition-shadow duration-300",
        isRec ? REC_CARD : BASE_CARD,
      )}
    >
      {isRec && (
        <span className="absolute -top-3 left-1/2 z-10 -translate-x-1/2 rounded-full bg-primary px-3 py-1 text-[10px] font-black uppercase tracking-[0.14em] text-white shadow-md">
          Most tutors
        </span>
      )}

      <p
        className={cn(
          "text-[11px] font-bold uppercase tracking-[0.12em]",
          isRec ? "text-primary" : "text-muted-foreground",
        )}
      >
        {tier.name}
      </p>
      <p className="mt-1 text-[12.5px] leading-snug text-muted-foreground">
        {tier.tagline}
      </p>

      {/* Earn headline */}
      <div className="mt-3">
        <div className="flex flex-wrap items-end gap-x-1.5 gap-y-0">
          <span className="text-[1.85rem] font-black tracking-tight tabular-nums leading-none text-foreground sm:text-[2rem]">
            {tier.commissionPct}%
          </span>
          <span className="mb-0.5 text-xs font-medium text-muted-foreground">
            recurring commission
          </span>
        </div>
        <p className="mt-1.5 text-xs text-muted-foreground">
          <span className="font-semibold text-primary">Free for you</span> ·
          students save {tier.studentDiscountPct}%
        </p>
        <div className="mt-3 inline-flex items-center gap-1.5 rounded-lg bg-secondary/50 px-2.5 py-1 text-[11px] font-semibold text-muted-foreground">
          <UsersThree size={13} weight="fill" className="text-primary/70" />
          {tier.activeStudents}
        </div>
      </div>

      <FeatureList features={tier.features} isRec={isRec} />
      <TierCtaButton
        label={tier.cta}
        isRec={isRec}
        onClick={() => onSelect(tier)}
      />
    </article>
  );
}

function BusinessTierCard({ tier }: { tier: BusinessTier }) {
  const isRec = tier.highlight;
  const savingsPct =
    tier.perSeat != null
      ? Math.round((1 - tier.perSeat / BASE_MONTHLY_PRICE) * 100)
      : 0;
  const url = telegramChatUrl(
    undefined,
    businessInquiryTelegramMessage({ tierName: tier.name, seats: tier.seatRange }),
  );

  return (
    <article
      className={cn(
        "relative flex flex-col rounded-2xl bg-white transition-shadow duration-300",
        isRec ? REC_CARD : BASE_CARD,
      )}
    >
      {isRec && (
        <span className="absolute -top-3 left-1/2 z-10 -translate-x-1/2 rounded-full bg-primary px-3 py-1 text-[10px] font-black uppercase tracking-[0.14em] text-white shadow-md">
          Most popular
        </span>
      )}

      <p
        className={cn(
          "text-[11px] font-bold uppercase tracking-[0.12em]",
          isRec ? "text-primary" : "text-muted-foreground",
        )}
      >
        {tier.name}
      </p>
      <p className="mt-1 text-[12.5px] leading-snug text-muted-foreground">
        {tier.tagline}
      </p>

      {/* Earn & seat rates */}
      <div className="mt-3">
        <div className="flex flex-wrap items-end gap-x-1.5 gap-y-0">
          <span className="text-[1.85rem] font-black tracking-tight tabular-nums leading-none text-foreground sm:text-[2rem]">
            {tier.commissionPct}%
          </span>
          <span className="mb-0.5 text-xs font-medium text-muted-foreground">
            business commission
          </span>
        </div>

        {tier.perSeat != null ? (
          <p className="mt-1.5 text-xs text-muted-foreground">
            Seats from <span className="font-bold text-foreground">{formatCurrency(tier.perSeat)}</span> so&apos;m/mo
            {savingsPct > 0 && (
              <span className="font-semibold text-primary">
                {" "}
                (save {savingsPct}%)
              </span>
            )}
          </p>
        ) : (
          <p className="mt-1.5 text-xs text-muted-foreground">
            Custom contract pricing & volume share
          </p>
        )}

        <div className="mt-3 inline-flex items-center gap-1.5 rounded-lg bg-secondary/50 px-2.5 py-1 text-[11px] font-semibold text-muted-foreground">
          <UsersThree size={13} weight="fill" className="text-primary/70" />
          {tier.seatRange}
        </div>
      </div>

      <FeatureList features={tier.features} isRec={isRec} />
      <TierCtaLink href={url} label={tier.cta} isRec={isRec} />
    </article>
  );
}

// ─── Page ─────────────────────────────────────────────────────────────────────

export default function PartnersPage() {
  const router = useRouter();
  const [audience, setAudience] = useState<PartnerAudience>("teachers");
  const [teacherModalTier, setTeacherModalTier] = useState<TeacherTier | null>(
    null,
  );
  const isTeachers = audience === "teachers";

  const goBack = () => {
    if (typeof window !== "undefined" && window.history.length > 1) {
      router.back();
      return;
    }
    router.push("/pricing");
  };

  return (
    <div className="min-h-dvh bg-background text-foreground">
      <Navbar />

      <div className="relative mx-auto w-full max-w-5xl px-4 pb-10 pt-3 md:px-6 md:pb-14 md:pt-5">
        {/* Soft brand wash */}
        <div
          aria-hidden
          className="pointer-events-none absolute inset-x-0 -top-6 h-[280px] -z-10"
          style={{
            background:
              "radial-gradient(ellipse 65% 55% at 50% 0%, rgba(46,204,113,0.11), transparent 72%)",
          }}
        />

        <div className="mb-4 flex items-center gap-2 md:mb-5">
          <button
            type="button"
            onClick={goBack}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-muted-foreground transition-colors hover:text-foreground cursor-pointer"
          >
            <ArrowLeft size={13} weight="bold" /> Back
          </button>
        </div>

        <header className="mx-auto mb-5 max-w-2xl text-center md:mb-6">
          <div className="mb-2 inline-flex items-center gap-1.5 rounded-full border border-primary/20 bg-primary/10 px-3 py-1 text-xs font-bold text-primary">
            <Sparkle size={13} weight="fill" /> 100% Free Teacher Tools & Partner Program
          </div>
          <h1 className="mt-1 text-balance text-[1.75rem] font-black tracking-tight leading-[1.12] text-foreground sm:text-3xl md:text-[2.2rem]">
            Stop Grading Mocks. <br />
            <span className="text-primary">Earn 20%–30% Recurring</span> Payouts.
          </h1>
          <p className="mt-2 text-sm text-muted-foreground leading-relaxed sm:text-base">
            Equip your students with Get9 AI mocks at a discount. Save 10+ hours/week checking tests while building monthly passive income.
          </p>
        </header>

        {/* Audience toggle */}
        <div className="mb-5 flex justify-center md:mb-6">
          <div className="relative inline-flex rounded-full border border-border bg-secondary/50 p-1 shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
            <span
              aria-hidden
              className={cn(
                "absolute inset-y-1 w-[calc(50%-0.25rem)] rounded-full bg-white shadow-[0_2px_8px_rgba(15,23,42,0.10)] ring-1 ring-border/60 transition-transform duration-300 ease-out",
                !isTeachers && "translate-x-[calc(100%+0.5rem)]",
              )}
            />
            {(
              [
                { id: "teachers", label: "Teachers", icon: Chalkboard },
                { id: "business", label: "Business", icon: Buildings },
              ] as const
            ).map(({ id, label, icon: Icon }) => (
              <button
                key={id}
                type="button"
                onClick={() => setAudience(id)}
                aria-pressed={audience === id}
                className={cn(
                  "relative z-10 inline-flex min-w-[120px] items-center justify-center gap-1.5 rounded-full px-5 py-2 text-sm font-bold transition-colors sm:min-w-[136px]",
                  audience === id
                    ? "text-foreground"
                    : "text-muted-foreground hover:text-foreground",
                )}
              >
                <Icon
                  size={15}
                  weight={audience === id ? "fill" : "regular"}
                  className={audience === id ? "text-primary" : ""}
                />
                {label}
              </button>
            ))}
          </div>
        </div>

        {/* Highlights / how it works */}
        <section className="mb-5 grid grid-cols-1 gap-3 sm:grid-cols-3 md:mb-6">
          {(isTeachers ? TEACHER_STEPS : BUSINESS_HIGHLIGHTS).map(
            ({ title, body }, i) => (
              <div
                key={title}
                className="relative flex items-start gap-2.5 rounded-xl border border-border/70 bg-white px-3.5 py-3 shadow-[0_1px_2px_rgba(15,23,42,0.04)]"
              >
                <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-[13px] font-black text-primary">
                  {i + 1}
                </span>
                <div>
                  <p className="text-[12.5px] font-black leading-tight text-foreground">
                    {title}
                  </p>
                  <p className="mt-0.5 text-xs leading-snug text-muted-foreground">
                    {body}
                  </p>
                </div>
              </div>
            ),
          )}
        </section>

        {/* Tiers */}
        <section className="grid grid-cols-1 items-stretch gap-4 sm:gap-5 md:grid-cols-3">
          {isTeachers
            ? TEACHER_TIERS.map((t) => (
                <TeacherTierCard
                  key={t.id}
                  tier={t}
                  onSelect={setTeacherModalTier}
                />
              ))
            : BUSINESS_TIERS.map((t) => <BusinessTierCard key={t.id} tier={t} />)}
        </section>

        {/* Trust line */}
        <p className="mt-6 flex flex-wrap items-center justify-center gap-x-3 gap-y-1.5 text-center text-xs text-muted-foreground md:mt-7">
          {isTeachers ? (
            <>
              <span className="inline-flex items-center gap-1.5">
                <ShieldCheck size={14} weight="fill" className="text-primary" />
                Free teacher account
              </span>
              <span className="text-border">·</span>
              <span>Monthly card payouts</span>
              <span className="text-border">·</span>
              <span>No lock-in</span>
            </>
          ) : (
            <>
              <span className="inline-flex items-center gap-1.5">
                <ShieldCheck size={14} weight="fill" className="text-primary" />
                Invoice or UzCard billing
              </span>
              <span className="text-border">·</span>
              <span>No setup fee</span>
              <span className="text-border">·</span>
              <span>Cancel anytime</span>
            </>
          )}
        </p>
      </div>

      <main className="relative mx-auto max-w-5xl px-4 pb-16 pt-2 md:px-6 md:pt-4">
        <section id="faq" className="mx-auto max-w-xl">
          <h2 className="mb-4 text-center text-sm font-black uppercase tracking-wider text-muted-foreground">
            FAQ
          </h2>
          <div className="space-y-1.5">
            {(isTeachers ? TEACHER_FAQ : BUSINESS_FAQ).map(({ q, a }) => (
              <details
                key={q}
                className="group rounded-xl border border-border bg-white transition-all open:border-primary/20"
              >
                <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-4 py-3 text-sm font-semibold [&::-webkit-details-marker]:hidden">
                  {q}
                  <CaretDown
                    size={14}
                    weight="bold"
                    className="shrink-0 text-muted-foreground transition-transform group-open:rotate-180 group-open:text-primary"
                  />
                </summary>
                <p className="border-t border-border/60 px-4 pb-3.5 pt-2.5 text-sm leading-relaxed text-muted-foreground">
                  {a}
                </p>
              </details>
            ))}
          </div>
        </section>
      </main>

      {teacherModalTier && (
        <TeacherPartnerModal
          tier={teacherModalTier}
          onClose={() => setTeacherModalTier(null)}
        />
      )}
    </div>
  );
}
