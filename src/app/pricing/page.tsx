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
} from "@phosphor-icons/react";
import { PaymentModal } from "./payment-modal";
import { type ModalPlan, calculatePlanMetrics } from "./config";
import { readReturnPath } from "@/lib/pro/return-path";

const RECOMMENDED: ModalPlan = "6month";

// ─── Plans ────────────────────────────────────────────────────────────────────

/** Same full Pro on every plan — long hooks, density-tuned to fit one screen */
const FEATURES = [
  "Every Cambridge & real mock unlocked — no free-pack walls",
  "AI Writing: band score, all 4 criteria + line-by-line fixes",
  "Speaking gym: Part 2 cue cards + AI examiner notes",
  "Full Listening & Reading CBT — timer, sections, real flow",
  "Daily drills that hit your weakest question types first",
  "Skill courses + vocab bank for Band 7+ words that stick",
  "Personal study plan built around your exam date",
  "Band tracker, streaks & XP so you always know you’re on track",
  "Telegram daily reminders that push today’s plan to your phone",
  "Unlimited practice — no daily caps once you’re on Pro",
] as const;

/** 3-month bonuses (no live consultation) */
const MONTH3_EXTRAS = [
  "University shortlist matched to your band",
  "SOP & application timeline checklist",
  "Priority support on Telegram",
] as const;

/** 6-month = 3-month pack + live consult (exclusive) */
const MONTH6_EXTRAS = [
  "Free 1-on-1 agency consultation",
  ...MONTH3_EXTRAS,
] as const;

type PlanDef = {
  id: ModalPlan;
  name: string;
  cta: string;
  /** Plan-only extras shown above shared features */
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
  const searchParams = useSearchParams();
  const paid = searchParams.get("paid") === "1";
  // Prefer explicit ?from= (Pro card lock), then browser history, then home.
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

  const planMetrics = useMemo(
    () =>
      Object.fromEntries(
        PLANS.map((p) => [p.id, calculatePlanMetrics(p.id)])
      ) as Record<ModalPlan, ReturnType<typeof calculatePlanMetrics>>,
    []
  );

  return (
    <div className="min-h-dvh bg-background text-foreground">
      <Navbar />
      {modal && <PaymentModal plan={modal} onClose={() => setModal(null)} />}

      {/*
        Above-the-fold block: desktop fits Back + title + 3 cards + trust row
        in one viewport (no scroll to compare plans). FAQ stays below.
      */}
      <div className="relative mx-auto flex w-full max-w-5xl flex-col px-4 pt-2 pb-3 max-md:pt-3 max-md:pb-6 min-[901px]:h-dvh min-[901px]:max-h-dvh min-[901px]:overflow-hidden min-[901px]:pt-2.5 min-[901px]:pb-3">
        <div
          aria-hidden
          className="pointer-events-none absolute inset-x-0 -top-4 h-[240px] -z-10"
          style={{
            background:
              "radial-gradient(ellipse 70% 50% at 50% 0%, rgba(46,204,113,0.1), transparent 70%)",
          }}
        />

        <div className="flex shrink-0 items-center gap-2 mb-2 min-[901px]:mb-2.5">
          <button
            type="button"
            onClick={goBack}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-muted-foreground hover:text-foreground transition-colors cursor-pointer"
          >
            <ArrowLeft size={13} weight="bold" /> Back
          </button>
        </div>

        {paid && (
          <div className="mb-2 flex shrink-0 items-start gap-3 rounded-2xl border border-primary/25 bg-primary/8 px-3 py-2.5">
            <CheckCircle size={16} weight="fill" className="mt-0.5 shrink-0 text-primary" />
            <div>
              <p className="text-sm font-black">Payment received</p>
              <p className="mt-0.5 text-xs text-muted-foreground">
                Pro activates in under a minute. Refresh your profile if needed.
              </p>
            </div>
          </div>
        )}

        {/* Compact title — same hook, less vertical space so cards fill the screen */}
        <header className="mx-auto max-w-3xl shrink-0 text-center mb-2.5 min-[901px]:mb-3">
          <h1 className="text-[clamp(1.2rem,2.6vw,1.55rem)] font-black tracking-tight leading-tight">
            Practice like the real exam.{" "}
            <span className="text-primary">Walk in ready for your band.</span>
          </h1>
          <p className="mt-1 text-[12px] text-muted-foreground leading-snug">
            Full Pro on every plan — pick how long you train.
          </p>
        </header>

        <section className="grid min-h-0 flex-1 grid-cols-1 gap-3 max-md:gap-4 md:grid-cols-3 md:items-stretch min-[901px]:gap-3.5 pt-2">
          {PLANS.map((plan) => {
            const m = planMetrics[plan.id];
            const isRec = plan.id === RECOMMENDED;
            const savingsPct =
              m.savings > 0 ? Math.round((m.savings / m.regularPrice) * 100) : 0;

            return (
              <article
                key={plan.id}
                className={`relative flex h-full min-h-0 flex-col rounded-2xl p-4 transition-all duration-300 sm:p-5 ${
                  isRec
                    ? "border-2 border-primary bg-white pt-6 shadow-[0_12px_36px_rgba(46,204,113,0.14)] ring-4 ring-primary/8 min-[901px]:pt-6"
                    : "border border-border bg-white shadow-sm"
                }`}
              >
                {isRec && (
                  <span className="absolute -top-3 left-1/2 z-10 -translate-x-1/2 whitespace-nowrap rounded-full bg-primary px-3 py-0.5 text-[10px] font-black uppercase tracking-widest text-white shadow-md">
                    Best value
                  </span>
                )}

                <h2 className="text-base font-black tracking-tight min-[901px]:text-[15px]">
                  {plan.name}
                </h2>

                <div className="mt-1.5 mb-2.5 min-[901px]:mb-3">
                  <div className="flex items-baseline gap-1">
                    <span className="text-[1.55rem] font-black tracking-tight tabular-nums leading-none min-[901px]:text-[1.65rem]">
                      {m.formattedPrice}
                    </span>
                    <span className="text-xs text-muted-foreground">so&apos;m</span>
                  </div>
                  {plan.id === "1month" ? (
                    <p className="mt-0.5 text-[11px] text-muted-foreground">full Pro · 30 days</p>
                  ) : (
                    <p className="mt-0.5 text-[11px] text-muted-foreground">
                      ≈ {m.formattedMonthly}/mo
                      {m.savings > 0 && (
                        <span className="text-primary font-semibold">
                          {" "}
                          · save {savingsPct}%
                        </span>
                      )}
                    </p>
                  )}
                </div>

                {plan.extras.length > 0 && (
                  <ul className="mb-2 space-y-1 rounded-xl bg-primary/6 border border-primary/12 px-2.5 py-2 min-[901px]:mb-2.5">
                    {plan.extras.map((text) => (
                      <li key={text} className="flex items-start gap-1.5">
                        <Check size={11} weight="bold" className="mt-0.5 shrink-0 text-primary" />
                        <span className="text-[11px] font-semibold leading-snug">{text}</span>
                      </li>
                    ))}
                  </ul>
                )}

                <ul className="mb-3 min-h-0 flex-1 space-y-1 min-[901px]:space-y-[5px]">
                  {FEATURES.map((f) => (
                    <li key={f} className="flex items-start gap-1.5">
                      <Check
                        size={11}
                        weight="bold"
                        className={`mt-0.5 shrink-0 ${isRec ? "text-primary" : "text-muted-foreground"}`}
                      />
                      <span className="text-[11px] leading-snug text-foreground/85 min-[901px]:text-[11.5px]">
                        {f}
                      </span>
                    </li>
                  ))}
                </ul>

                <button
                  type="button"
                  onClick={() => setModal(plan.id)}
                  className={`mt-auto flex w-full items-center justify-center gap-2 rounded-xl py-2.5 text-sm font-black transition-all active:scale-[0.98] min-[901px]:py-3 ${
                    isRec
                      ? "bg-primary text-white hover:bg-primary-hover shadow-[0_4px_14px_rgba(46,204,113,0.28)]"
                      : "border border-border text-foreground hover:bg-secondary"
                  }`}
                >
                  <Lightning size={14} weight={isRec ? "fill" : "bold"} />
                  {plan.cta}
                </button>
              </article>
            );
          })}
        </section>

        <p className="mt-2.5 flex shrink-0 flex-wrap items-center justify-center gap-x-3 gap-y-1 text-center text-[11px] text-muted-foreground min-[901px]:mt-3">
          <span className="inline-flex items-center gap-1">
            <ShieldCheck size={12} weight="fill" className="text-primary" />
            30-day money-back
          </span>
          <span>·</span>
          <span>Instant activation</span>
          <span>·</span>
          <Link href="/home" className="font-semibold text-foreground underline underline-offset-2 hover:text-primary">
            Continue free
          </Link>
        </p>
      </div>

      {/* FAQ is below the fold — scroll only if you want details */}
      <main className="relative mx-auto max-w-5xl px-4 pb-16 pt-6">
        <section id="faq" className="mx-auto max-w-xl">
          <h2 className="mb-4 text-center text-sm font-black uppercase tracking-wider text-muted-foreground">
            FAQ
          </h2>
          <div className="space-y-1.5">
            {FAQ_ITEMS.map(({ q, a }) => (
              <details
                key={q}
                className="group rounded-xl border border-border bg-white open:border-primary/20 transition-all"
              >
                <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-4 py-3 text-sm font-semibold [&::-webkit-details-marker]:hidden">
                  {q}
                  <CaretDown
                    size={14}
                    weight="bold"
                    className="shrink-0 text-muted-foreground transition-transform group-open:rotate-180 group-open:text-primary"
                  />
                </summary>
                <p className="px-4 pb-3.5 text-sm text-muted-foreground leading-relaxed border-t border-border/60 pt-2.5">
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
    <Suspense fallback={<div className="min-h-screen bg-background text-foreground" />}>
      <PricingContent />
    </Suspense>
  );
}
