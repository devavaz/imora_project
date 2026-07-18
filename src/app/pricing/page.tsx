"use client";

import { useMemo, useState, Suspense } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import Navbar from "@/components/Navbar";
import {
  Check,
  Lightning,
  ArrowLeft,
  CheckCircle,
  ShieldCheck,
  CaretDown,
  Buildings,
  ArrowRight,
} from "@phosphor-icons/react";
import { PaymentModal } from "./payment-modal";
import { type ModalPlan, calculatePlanMetrics } from "./config";
import {
  ReferralCodeBox,
  type AppliedReferral,
} from "./referral-code-box";
import { readReturnPath } from "@/lib/pro/return-path";
import { cn } from "@/lib/utils";

const RECOMMENDED: ModalPlan = "6month";

// ─── Plans ────────────────────────────────────────────────────────────────────

/** Punchy one-liners — fit a card without wrapping into sparse towers */
const FEATURES = [
  "200+ full tests unlocked",
  "2,000+ drills on every question type",
  "AI Writing band + line-by-line fixes",
  "Speaking gym with AI examiner notes",
  "Full Listening & Reading CBT exams",
  "Skill courses + Band 7+ vocab bank",
  "Study plan tied to your exam date",
  "Band tracker, streaks & Telegram nudges",
] as const;

const MONTH3_EXTRAS = [
  "University shortlist for your band",
  "SOP & application timeline checklist",
  "Priority support on Telegram",
] as const;

const MONTH6_EXTRAS = [
  "Free 1-on-1 agency consultation",
  ...MONTH3_EXTRAS,
] as const;

type PlanDef = {
  id: ModalPlan;
  name: string;
  cta: string;
  extras: string[];
};

const PLANS: PlanDef[] = [
  {
    id: "1month",
    name: "1 month",
    cta: "Start Pro now",
    extras: [],
  },
  {
    id: "3month",
    name: "3 months",
    cta: "Lock in 3 months",
    extras: [...MONTH3_EXTRAS],
  },
  {
    id: "6month",
    name: "6 months",
    cta: "Get best value",
    extras: [...MONTH6_EXTRAS],
  },
];

const FAQ_ITEMS = [
  {
    q: "Is everything included in every plan?",
    a: "Yes. Every plan unlocks full Pro: every mock test pack, AI Writing & Speaking, Listening & Reading exams, drills, courses, vocabulary, band tracker, and your personal study plan. Longer plans add study-abroad extras; the free 1-on-1 agency consultation is exclusive to 6 months.",
  },
  {
    q: "What’s different on 3 vs 6 months?",
    a: "Both include a university shortlist, SOP & application timeline checklist, and priority Telegram support. Only the 6-month plan includes a free 1-on-1 agency consultation.",
  },
  {
    q: "How do I pay?",
    a: "UzCard/Humo transfer + send your receipt to @askget9 on Telegram (activation in ~5 minutes), or international Visa/Mastercard via secure checkout.",
  },
  {
    q: "Can I upgrade later?",
    a: "Yes. Remaining days carry over when you extend or switch to a longer plan.",
  },
  {
    q: "Refunds?",
    a: "Full refund within 30 days — no questions asked.",
  },
];

// ─── Page ─────────────────────────────────────────────────────────────────────

function PricingContent() {
  const router = useRouter();
  const [modal, setModal] = useState<ModalPlan | null>(null);
  const [referral, setReferral] = useState<AppliedReferral | null>(null);
  const searchParams = useSearchParams();
  const paid = searchParams.get("paid") === "1";
  const refParam = searchParams.get("ref");
  const fromPath = readReturnPath(searchParams);

  const goBack = () => {
    if (fromPath) {
      router.push(fromPath);
      return;
    }
    if (typeof window !== "undefined" && window.history.length > 1) {
      router.back();
      return;
    }
    router.push("/home");
  };

  const discountPct = referral?.discountPct ?? 0;
  const planMetrics = useMemo(
    () =>
      Object.fromEntries(
        PLANS.map((p) => [p.id, calculatePlanMetrics(p.id, discountPct)]),
      ) as Record<ModalPlan, ReturnType<typeof calculatePlanMetrics>>,
    [discountPct],
  );

  return (
    <div className="min-h-dvh bg-background text-foreground">
      <Navbar />
      {modal && (
        <PaymentModal
          plan={modal}
          referral={referral}
          onClose={() => setModal(null)}
        />
      )}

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

        {paid && (
          <div className="mb-5 flex items-start gap-3 rounded-2xl border border-primary/25 bg-primary/8 px-4 py-3">
            <CheckCircle
              size={18}
              weight="fill"
              className="mt-0.5 shrink-0 text-primary"
            />
            <div>
              <p className="text-sm font-black">Payment received</p>
              <p className="mt-0.5 text-xs text-muted-foreground">
                Pro activates in under a minute. Refresh your profile if needed.
              </p>
            </div>
          </div>
        )}

        <header className="mx-auto mb-5 max-w-2xl text-center md:mb-6">
          <h1 className="text-balance text-[1.65rem] font-black tracking-tight leading-[1.15] text-foreground sm:text-3xl md:text-[2rem]">
            Practice like the real exam.{" "}
            <span className="text-primary">Walk in ready for your band.</span>
          </h1>
          <p className="mt-1.5 text-sm text-muted-foreground leading-relaxed">
            Full Pro on every plan — pick how long you train.
          </p>
        </header>

        {/* Compact promo row — spacing aligned with /partners content rhythm */}
        <div className="mx-auto mb-0 max-w-md md:max-w-lg">
          <ReferralCodeBox
            initialCode={refParam}
            value={referral}
            onChange={setReferral}
          />
        </div>

        {/*
          Content-height cards (not viewport-stretched). Same feature set on
          every plan → equal heights naturally. Tight even gaps, no justify-between.
        */}
        <section className="grid grid-cols-1 items-stretch gap-4 sm:gap-5 md:grid-cols-3">
          {PLANS.map((plan) => {
            const m = planMetrics[plan.id];
            const isRec = plan.id === RECOMMENDED;
            const savingsPct =
              m.savings > 0
                ? Math.round((m.savings / m.regularPrice) * 100)
                : 0;

            return (
              <article
                key={plan.id}
                className={cn(
                  "relative flex flex-col rounded-2xl bg-white transition-shadow duration-300",
                  isRec
                    ? "z-[1] border-2 border-primary px-5 pb-5 pt-7 shadow-[0_16px_40px_-12px_rgba(46,204,113,0.28)] ring-4 ring-primary/[0.07] md:scale-[1.02]"
                    : "border border-border/80 px-5 py-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)] hover:border-border hover:shadow-md",
                )}
              >
                {isRec && (
                  <span className="absolute -top-3 left-1/2 z-10 -translate-x-1/2 rounded-full bg-primary px-3 py-1 text-[10px] font-black uppercase tracking-[0.14em] text-white shadow-md">
                    Best value
                  </span>
                )}

                {/* Plan label */}
                <p
                  className={cn(
                    "text-[11px] font-bold uppercase tracking-[0.12em]",
                    isRec ? "text-primary" : "text-muted-foreground",
                  )}
                >
                  {plan.name}
                </p>

                {/* Price */}
                <div className="mt-2">
                  <div className="flex flex-wrap items-end gap-x-1.5 gap-y-0">
                    <span className="text-[1.85rem] font-black tracking-tight tabular-nums leading-none text-foreground sm:text-[2rem]">
                      {m.formattedPrice}
                    </span>
                    <span className="mb-0.5 text-xs font-medium text-muted-foreground">
                      so&apos;m
                    </span>
                  </div>
                  {referral && m.referralDiscountAmount > 0 && (
                    <p className="mt-1 text-[11px] font-semibold text-primary">
                      Teacher discount · was{" "}
                      {calculatePlanMetrics(plan.id, 0).formattedPrice}
                    </p>
                  )}
                  {plan.id === "1month" ? (
                    <p className="mt-1.5 text-xs text-muted-foreground">
                      Full Pro · 30 days
                    </p>
                  ) : (
                    <p className="mt-1.5 text-xs text-muted-foreground">
                      ≈ {m.formattedMonthly}/mo
                      {m.savings > 0 && (
                        <span className="font-semibold text-primary">
                          {" "}
                          · save {savingsPct}%
                        </span>
                      )}
                    </p>
                  )}
                </div>

                {/* Plan-only bonuses */}
                {plan.extras.length > 0 ? (
                  <ul className="mt-4 space-y-1.5 rounded-xl border border-primary/15 bg-gradient-to-b from-primary/[0.07] to-primary/[0.03] px-3 py-2.5">
                    {plan.extras.map((text) => (
                      <li key={text} className="flex items-start gap-2">
                        <Check
                          size={13}
                          weight="bold"
                          className="mt-0.5 shrink-0 text-primary"
                        />
                        <span className="text-[12.5px] font-semibold leading-snug text-foreground">
                          {text}
                        </span>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <div className="mt-4 rounded-xl border border-dashed border-border/80 bg-secondary/30 px-3 py-2.5">
                    <p className="text-[12.5px] leading-snug text-muted-foreground">
                      Full Pro — 200+ tests, 2,000+ drills, courses & AI tools.
                    </p>
                  </div>
                )}

                {/* Shared features — compact, even rhythm */}
                <ul className="mt-4 flex flex-1 flex-col gap-2 border-t border-border/60 pt-4">
                  {FEATURES.map((f) => (
                    <li key={f} className="flex items-start gap-2">
                      <span
                        className={cn(
                          "mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full",
                          isRec ? "bg-primary/12 text-primary" : "bg-secondary text-muted-foreground",
                        )}
                      >
                        <Check size={10} weight="bold" />
                      </span>
                      <span className="text-[13px] leading-snug text-foreground/80">
                        {f}
                      </span>
                    </li>
                  ))}
                </ul>

                <button
                  type="button"
                  onClick={() => setModal(plan.id)}
                  className={cn(
                    "mt-5 flex w-full items-center justify-center gap-2 rounded-xl py-3 text-sm font-black transition-all active:scale-[0.98]",
                    isRec
                      ? "bg-primary text-white shadow-[0_6px_18px_rgba(46,204,113,0.32)] hover:bg-primary-hover hover:shadow-[0_8px_22px_rgba(46,204,113,0.38)]"
                      : "border border-border bg-white text-foreground hover:border-foreground/25 hover:bg-secondary/50",
                  )}
                >
                  <Lightning size={15} weight={isRec ? "fill" : "bold"} />
                  {plan.cta}
                </button>
              </article>
            );
          })}
        </section>

        <p className="mt-6 flex flex-wrap items-center justify-center gap-x-3 gap-y-1.5 text-center text-xs text-muted-foreground md:mt-7">
          <span className="inline-flex items-center gap-1.5">
            <ShieldCheck size={14} weight="fill" className="text-primary" />
            30-day money-back
          </span>
          <span className="text-border">·</span>
          <span>Instant activation</span>
          <span className="text-border">·</span>
          <Link
            href="/home"
            className="font-semibold text-foreground underline underline-offset-2 transition-colors hover:text-primary"
          >
            Continue free
          </Link>
        </p>

        {/* Teacher / academy cross-sell */}
        <Link
          href="/partners"
          className="group mt-6 flex flex-col items-start justify-between gap-3 rounded-xl border border-border/80 bg-white px-4 py-3.5 shadow-[0_1px_2px_rgba(15,23,42,0.04)] transition-all hover:border-primary/40 hover:shadow-md sm:flex-row sm:items-center md:mt-7"
        >
          <div className="flex items-start gap-3">
            <span className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
              <Buildings size={20} weight="fill" />
            </span>
            <div>
              <p className="text-sm font-black text-foreground">
                Teach or run an academy?
              </p>
              <p className="mt-0.5 text-xs text-muted-foreground">
                Earn recurring commission as a teacher, or get volume seat rates
                for your school.
              </p>
            </div>
          </div>
          <span className="inline-flex shrink-0 items-center gap-1.5 rounded-xl border border-border bg-white px-3.5 py-2 text-sm font-black text-foreground transition-colors group-hover:border-primary/40 group-hover:text-primary">
            Partner with Get9
            <ArrowRight size={15} weight="bold" />
          </span>
        </Link>
      </div>

      <main className="relative mx-auto max-w-5xl px-4 pb-16 pt-2 md:px-6 md:pt-4">
        <section id="faq" className="mx-auto max-w-xl">
          <h2 className="mb-4 text-center text-sm font-black uppercase tracking-wider text-muted-foreground">
            FAQ
          </h2>
          <div className="space-y-1.5">
            {FAQ_ITEMS.map(({ q, a }) => (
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
    </div>
  );
}

export default function PricingPage() {
  return (
    <Suspense
      fallback={<div className="min-h-screen bg-background text-foreground" />}
    >
      <PricingContent />
    </Suspense>
  );
}
