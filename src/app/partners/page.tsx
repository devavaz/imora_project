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

// ─── Copy ─────────────────────────────────────────────────────────────────────

const TEACHER_STEPS = [
  {
    icon: QrCode,
    title: "Get your code",
    body: "Create a free teacher account and grab your referral link in seconds.",
  },
  {
    icon: GraduationCap,
    title: "Students join & save",
    body: "They sign up with your code at a discount and unlock full Pro.",
  },
  {
    icon: HandCoins,
    title: "You earn — every month",
    body: "Collect recurring commission for as long as your students stay Pro.",
  },
];

const BUSINESS_HIGHLIGHTS = [
  {
    icon: UsersThree,
    title: "One dashboard, every student",
    body: "Enroll your cohorts and watch band scores climb in real time.",
  },
  {
    icon: ChartLineUp,
    title: "Progress you can prove",
    body: "Weekly reports, accuracy by skill, and per-student mock history.",
  },
  {
    icon: Sparkle,
    title: "Your brand, our engine",
    body: "Co-branded experience and volume seat rates for academies.",
  },
];

const TEACHER_FAQ = [
  {
    q: "Does it cost teachers anything?",
    a: "No — the teacher account, dashboard, and referral code are free forever. You earn commission; you never pay us.",
  },
  {
    q: "How much do I earn?",
    a: "You earn a recurring commission on every active Pro student who joins with your code — 20% on Tutor, 25% on Mentor, and 30% on Studio. It repeats every month they stay subscribed.",
  },
  {
    q: "How do students get their discount?",
    a: "They enter your code at checkout and it's applied automatically — 10–15% off any plan depending on your tier.",
  },
  {
    q: "How and when do I get paid?",
    a: "Payouts are monthly to your card. Mentor and Studio tiers get priority payouts and custom terms.",
  },
];

const BUSINESS_FAQ = [
  {
    q: "How does academy billing work?",
    a: "We contract per seat by cohort size — invoice or UzCard, monthly or per term. Rates drop as your student count grows; the Partner tier is a fully custom contract.",
  },
  {
    q: "Can teachers track student progress?",
    a: "Yes. Every plan includes a teacher/admin dashboard with band trajectories, skill accuracy, mock history, and weekly cohort reports.",
  },
  {
    q: "Can we co-brand or white-label it?",
    a: "Institution plans get a co-branded student experience. The Partner tier adds full white-label with a custom domain, API access, and revenue share for agencies.",
  },
  {
    q: "What's the minimum to start?",
    a: "The Academy tier starts at a single branch (up to 30 seats). Reach out on Telegram and we'll size a quote to your cohort.",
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

      <div className="mt-3">
        {tier.perSeat != null ? (
          <>
            <div className="flex flex-wrap items-end gap-x-1.5 gap-y-0">
              <span className="text-[1.85rem] font-black tracking-tight tabular-nums leading-none text-foreground sm:text-[2rem]">
                {formatCurrency(tier.perSeat)}
              </span>
              <span className="mb-0.5 text-xs font-medium text-muted-foreground">
                so&apos;m / seat / mo
              </span>
            </div>
            <p className="mt-1.5 text-xs text-muted-foreground">
              {tier.seatRange}
              {savingsPct > 0 && (
                <span className="font-semibold text-primary">
                  {" "}
                  · save {savingsPct}% vs individual
                </span>
              )}
            </p>
          </>
        ) : (
          <>
            <span className="text-[1.85rem] font-black tracking-tight leading-none text-foreground sm:text-[2rem]">
              Custom
            </span>
            <p className="mt-1.5 text-xs text-muted-foreground">{tier.seatRange}</p>
          </>
        )}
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
          <h1 className="mt-0 text-balance text-[1.65rem] font-black tracking-tight leading-[1.15] text-foreground sm:text-3xl md:text-[2rem]">
            Partner with <span className="text-primary">Get9</span>
          </h1>
          <p className="mt-1.5 text-sm text-muted-foreground leading-relaxed">
            Free for teachers. Volume rates for academies.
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
