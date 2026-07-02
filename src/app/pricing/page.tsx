"use client";

import { useState, Suspense } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import Navbar from "@/components/Navbar";
import { Check, Crown, Lightning, ArrowLeft, CheckCircle } from "@phosphor-icons/react";
import { PaymentModal } from "./payment-modal";

const FEATURES = [
  "Unlimited Cambridge mock tests",
  "All 60+ BBC podcast episodes",
  "AI writing feedback (Task 1 & 2)",
  "AI speaking evaluation",
  "Personalised study plan",
  "Band score predictor",
  "Full vocabulary bank — 3 000+ words",
  "Progress analytics dashboard",
  "Priority support",
  "Every future feature included",
];

function PricingContent() {
  const [modal, setModal] = useState<"monthly" | "biannual" | null>(null);
  const searchParams = useSearchParams();
  const paid = searchParams.get("paid") === "1";

  return (
    <div className="min-h-screen bg-background text-foreground">
      <Navbar />
      {modal && <PaymentModal plan={modal} onClose={() => setModal(null)} />}

      <main className="mx-auto max-w-3xl px-4 pt-8 pb-24">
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
        <div className="mb-10 space-y-1">
          <p className="text-[11px] font-black uppercase tracking-[0.18em] text-brand-primary">Get9 Pro</p>
          <h1 className="text-3xl font-black tracking-tight">One plan. Everything unlocked.</h1>
          <p className="text-sm text-muted-foreground">Pick the period that suits you best.</p>
        </div>

        {/* Plans */}
        <div className="grid grid-cols-2 gap-4 max-sm:grid-cols-1">

          {/* Monthly */}
          <div className="flex flex-col rounded-2xl border border-border bg-card p-6 shadow-sm">
            <div className="flex items-center justify-between mb-6">
              <div className="flex items-center gap-2">
                <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-primary/8">
                  <Crown size={15} weight="duotone" className="text-foreground" />
                </div>
                <span className="text-sm font-black">Monthly</span>
              </div>
            </div>

            <div className="mb-1">
              <span className="text-4xl font-black tracking-tight">99 000</span>
              <span className="ml-1 text-sm text-muted-foreground">so'm</span>
            </div>
            <p className="mb-6 text-xs text-muted-foreground">per month · billed monthly</p>

            <button
              onClick={() => setModal("monthly")}
              className="flex w-full items-center justify-center gap-2 rounded-xl border border-border py-3 text-sm font-bold text-foreground transition-colors hover:bg-secondary"
            >
              <Lightning size={14} weight="bold" /> Get Pro
            </button>
          </div>

          {/* 6 Months — highlighted */}
          <div className="relative flex flex-col rounded-2xl border-2 border-brand-primary bg-card p-6 shadow-[0_4px_24px_rgba(46,204,113,0.12)]">
            {/* Best value badge */}
            <div className="absolute -top-3.5 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full bg-brand-primary px-4 py-1 text-[10px] font-black uppercase tracking-widest text-white shadow-sm">
              Best value
            </div>

            <div className="flex items-center justify-between mb-6">
              <div className="flex items-center gap-2">
                <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-brand-primary/10">
                  <Crown size={15} weight="fill" className="text-brand-primary" />
                </div>
                <span className="text-sm font-black">6 Months</span>
              </div>
              <span className="rounded-full bg-brand-primary/10 px-2.5 py-1 text-[10px] font-black text-brand-primary">
                Save 94 000
              </span>
            </div>

            <div className="mb-1">
              <span className="text-4xl font-black tracking-tight">500 000</span>
              <span className="ml-1 text-sm text-muted-foreground">so'm</span>
            </div>
            <p className="mb-1 text-xs text-muted-foreground">for 6 months · ≈ 83 333/month</p>
            <p className="mb-6 text-xs line-through text-muted-foreground/50">594 000 so'm at monthly rate</p>

            <button
              onClick={() => setModal("biannual")}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-brand-primary py-3 text-sm font-black text-white transition-all hover:bg-brand-wine hover:shadow-[0_4px_16px_rgba(46,204,113,0.3)] active:scale-[0.98]"
            >
              <Lightning size={14} weight="fill" /> Get Pro — 6 months
            </button>
          </div>
        </div>

        <p className="mt-3 text-center text-xs text-muted-foreground">
          30-day money-back guarantee · cancel anytime
        </p>

        {/* Feature list */}
        <div className="mt-10 rounded-2xl border border-border bg-card p-6">
          <p className="mb-5 text-xs font-black uppercase tracking-wider text-muted-foreground">
            Everything included in Pro
          </p>
          <ul className="grid grid-cols-2 gap-x-6 gap-y-3 max-sm:grid-cols-1">
            {FEATURES.map((f) => (
              <li key={f} className="flex items-start gap-2.5">
                <span className="mt-0.5 flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded-full bg-brand-primary/15">
                  <Check size={10} weight="bold" className="text-brand-primary" />
                </span>
                <span className="text-sm text-foreground/75">{f}</span>
              </li>
            ))}
          </ul>
        </div>

        {/* Free option */}
        <p className="mt-6 text-center text-sm text-muted-foreground">
          Not ready yet?{" "}
          <Link href="/home" className="font-semibold text-foreground underline underline-offset-2 hover:text-brand-primary transition-colors">
            Continue for free
          </Link>
        </p>

        {/* Trust */}
        <div className="mt-10 flex items-center justify-center gap-8">
          {[
            { top: "12 000+", bot: "learners"   },
            { top: "4.9 ★",   bot: "rating"     },
            { top: "+1.2",    bot: "avg band gain" },
          ].map(({ top, bot }) => (
            <div key={bot} className="text-center">
              <p className="text-base font-black">{top}</p>
              <p className="text-[11px] text-muted-foreground">{bot}</p>
            </div>
          ))}
        </div>

        {/* FAQ */}
        <div className="mt-12 space-y-2">
          <h2 className="mb-4 text-xs font-black uppercase tracking-wider text-muted-foreground">FAQ</h2>
          {[
            { q: "Can I cancel anytime?",          a: "Yes — one tap from your profile. No forms, no waiting." },
            { q: "Is there a student discount?",   a: "Email us from your student address and we'll apply 30% off." },
            { q: "What if I'm not satisfied?",     a: "30-day full refund, no questions asked." },
            { q: "Do future features cost extra?", a: "Never. Every new feature ships to Pro users first and stays free." },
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
