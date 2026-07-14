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

/** Outcome-first benefits — same Pro on every plan */
const FEATURES = [
  "Real Cambridge tests for all 4 skills",
  "AI scores your Writing in seconds",
  "AI evaluates your Speaking answers",
  "See your predicted band after every session",
  "Daily drills that take ~10 minutes",
  "A study plan built around your exam date",
] as const;

type PlanDef = {
  id: ModalPlan;
  name: string;
  blurb: string;
  cta: string;
  /** Plan-only extras shown above shared features */
  extras: string[];
};

const PLANS: PlanDef[] = [
  {
    id: "1month",
    name: "1 month",
    blurb: "Try Pro. Cancel or upgrade anytime.",
    cta: "Get 1 month",
    extras: [],
  },
  {
    id: "3month",
    name: "3 months",
    blurb: "The exam sprint most students need.",
    cta: "Get 3 months",
    extras: ["Study Abroad private channel"],
  },
  {
    id: "6month",
    name: "6 months",
    blurb: "Score first. Then apply with support.",
    cta: "Get 6 months",
    extras: [
      "Study Abroad private channel",
      "Free 1-on-1 agency consultation",
    ],
  },
];

const FAQ_ITEMS = [
  {
    q: "Is everything included in every plan?",
    a: "Yes. Every plan unlocks full Pro: Cambridge tests, AI Writing & Speaking, band predictor, drills, vocab, and your study plan. 3- and 6-month plans also include study-abroad extras.",
  },
  {
    q: "What’s the Study Abroad channel?",
    a: "A private Telegram group with practical guides on scholarships, SOPs, recommendation letters, and visas for Uzbek students. Included with 3 and 6 months.",
  },
  {
    q: "What’s the free consultation?",
    a: "A 1-on-1 with our partner agency: profile review, university shortlist for your score and budget, and an application timeline. Only on the 6-month plan.",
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
    <div className="min-h-screen bg-background text-foreground">
      <Navbar />
      {modal && <PaymentModal plan={modal} onClose={() => setModal(null)} />}

      <main className="relative mx-auto max-w-5xl px-4 pt-6 pb-20 sm:pt-10">
        <div
          aria-hidden
          className="pointer-events-none absolute inset-x-0 -top-4 h-[320px] -z-10"
          style={{
            background:
              "radial-gradient(ellipse 70% 50% at 50% 0%, rgba(46,204,113,0.1), transparent 70%)",
          }}
        />

        <button
          type="button"
          onClick={goBack}
          className="mb-8 inline-flex items-center gap-1.5 text-xs font-semibold text-muted-foreground hover:text-foreground transition-colors cursor-pointer"
        >
          <ArrowLeft size={13} weight="bold" /> Back
        </button>

        {paid && (
          <div className="mb-6 flex items-start gap-3 rounded-2xl border border-primary/25 bg-primary/8 px-4 py-3.5">
            <CheckCircle size={18} weight="fill" className="mt-0.5 shrink-0 text-primary" />
            <div>
              <p className="text-sm font-black">Payment received</p>
              <p className="mt-0.5 text-xs text-muted-foreground">
                Pro activates in under a minute. Refresh your profile if needed.
              </p>
            </div>
          </div>
        )}

        {/* Header */}
        <header className="mx-auto max-w-lg text-center mb-10">
          <h1 className="text-[clamp(1.85rem,4.5vw,2.4rem)] font-black tracking-tight leading-[1.12]">
            Simple pricing.
            <br />
            <span className="text-primary">Full Pro access.</span>
          </h1>
          <p className="mt-3 text-sm text-muted-foreground leading-relaxed">
            Same features on every plan. Pick how long you need.
          </p>
        </header>

        {/* Cards */}
        <section className="grid grid-cols-1 md:grid-cols-3 gap-3 md:gap-4 mb-8">
          {PLANS.map((plan) => {
            const m = planMetrics[plan.id];
            const isRec = plan.id === RECOMMENDED;
            const savingsPct =
              m.savings > 0 ? Math.round((m.savings / m.regularPrice) * 100) : 0;

            return (
              <article
                key={plan.id}
                className={`relative flex flex-col rounded-2xl p-5 transition-all duration-300 ${
                  isRec
                    ? "border-2 border-primary bg-white shadow-[0_12px_36px_rgba(46,204,113,0.14)] ring-4 ring-primary/8"
                    : "border border-border bg-white shadow-sm"
                }`}
              >
                {isRec && (
                  <span className="absolute -top-2.5 left-1/2 -translate-x-1/2 rounded-full bg-primary px-3 py-0.5 text-[10px] font-black uppercase tracking-widest text-white">
                    Recommended
                  </span>
                )}

                <h2 className="text-lg font-black tracking-tight">{plan.name}</h2>
                <p className="mt-0.5 text-[12px] text-muted-foreground leading-snug">
                  {plan.blurb}
                </p>

                <div className="mt-4 mb-4">
                  <div className="flex items-baseline gap-1">
                    <span className="text-[1.75rem] font-black tracking-tight tabular-nums leading-none">
                      {m.formattedPrice}
                    </span>
                    <span className="text-xs text-muted-foreground">so&apos;m</span>
                  </div>
                  {plan.id === "1month" ? (
                    <p className="mt-1 text-[12px] text-muted-foreground">one month of Pro</p>
                  ) : (
                    <p className="mt-1 text-[12px] text-muted-foreground">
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
                  <ul className="mb-3 space-y-1.5 rounded-xl bg-primary/6 border border-primary/12 px-3 py-2.5">
                    {plan.extras.map((text) => (
                      <li key={text} className="flex items-start gap-2">
                        <Check size={12} weight="bold" className="mt-0.5 shrink-0 text-primary" />
                        <span className="text-[12px] font-semibold leading-snug">{text}</span>
                      </li>
                    ))}
                  </ul>
                )}

                <ul className="mb-5 space-y-2 flex-1">
                  {FEATURES.map((f) => (
                    <li key={f} className="flex items-start gap-2">
                      <Check
                        size={13}
                        weight="bold"
                        className={`mt-0.5 shrink-0 ${isRec ? "text-primary" : "text-muted-foreground"}`}
                      />
                      <span className="text-[12.5px] text-foreground/80 leading-snug">{f}</span>
                    </li>
                  ))}
                </ul>

                <button
                  type="button"
                  onClick={() => setModal(plan.id)}
                  className={`mt-auto flex w-full items-center justify-center gap-2 rounded-xl py-3 text-sm font-black transition-all active:scale-[0.98] ${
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

        <p className="text-center text-[11px] text-muted-foreground mb-14 flex flex-wrap items-center justify-center gap-x-3 gap-y-1">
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

        {/* FAQ */}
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
