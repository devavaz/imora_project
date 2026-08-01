"use client";

import { useMemo, useState, Suspense } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import Navbar from "@/components/Navbar";
import {
  Check,
  X,
  ArrowLeft,
  CheckCircle,
  ShieldCheck,
  CaretDown,
  Buildings,
  ArrowRight,
  Tag,
} from "@phosphor-icons/react";
import { PaymentModal } from "./payment-modal";
import { type ModalPlan, calculatePlanMetrics, planDiscount } from "./config";
import { useSaleCountdown } from "@/hooks/useSaleCountdown";
import {
  ReferralCodeBox,
  type AppliedReferral,
} from "./referral-code-box";
import { readReturnPath } from "@/lib/pro/return-path";
import { cn } from "@/lib/utils";

const RECOMMENDED: ModalPlan = "6month";

/* ─── What you get ───────────────────────────────────────────────────────────
   Stated once, in a Free vs Pro table, instead of repeated inside every plan
   card. Free values are the real limits from lib/pro/access.ts — quoting them
   honestly sells Pro better than a column of crosses. */

type Comparison = { label: string; free: boolean | string };

const COMPARISON: Comparison[] = [
  { label: "Full Cambridge mock tests (200+)", free: "1 per category" },
  { label: "Drills on every question type (2,000+)", free: "1 per type" },
  { label: "Skill courses & Band 7+ vocabulary", free: "1 per skill" },
  { label: "AI Writing band + line-by-line fixes", free: false },
  { label: "Speaking gym with AI examiner notes", free: false },
  { label: "Study plan tied to your exam date", free: false },
  { label: "Band tracker, streaks & Telegram nudges", free: true },
];

/* ─── Plan lengths ───────────────────────────────────────────────────────── */

const MONTH3_EXTRAS = [
  "University shortlist for your band",
  "SOP & application timeline checklist",
  "Priority support on Telegram",
] as const;

const MONTH6_EXTRAS = [
  "Free 1-on-1 agency consultation",
  ...MONTH3_EXTRAS,
] as const;

type Duration = {
  id: ModalPlan;
  name: string;
  extras: readonly string[];
  note?: string;
};

const DURATIONS: Duration[] = [
  { id: "1month", name: "1 month", extras: [] },
  {
    id: "3month",
    name: "3 months",
    extras: MONTH3_EXTRAS,
    note: "+ 3 study-abroad extras",
  },
  {
    id: "6month",
    name: "6 months",
    extras: MONTH6_EXTRAS,
    note: "+ 4 extras, incl. free 1-on-1 consultation",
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
  const [selected, setSelected] = useState<ModalPlan>(RECOMMENDED);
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

  // Sale and teacher code don't stack — one effective discount drives every price.
  const { pct: discountPct, source: discountSource } = planDiscount(
    referral?.discountPct,
  );
  const { sale, countdown } = useSaleCountdown();
  const planMetrics = useMemo(
    () =>
      Object.fromEntries(
        DURATIONS.map((p) => [p.id, calculatePlanMetrics(p.id, discountPct)]),
      ) as Record<ModalPlan, ReturnType<typeof calculatePlanMetrics>>,
    [discountPct],
  );

  const chosen = planMetrics[selected];
  const chosenPlan = DURATIONS.find((d) => d.id === selected)!;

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

      <div className="relative mx-auto w-full max-w-3xl px-4 pb-10 pt-3 md:px-6 md:pb-14 md:pt-5">
        {/* Soft brand wash */}
        <div
          aria-hidden
          className="pointer-events-none absolute inset-x-0 -top-6 -z-10 h-[280px]"
          style={{
            background:
              "radial-gradient(ellipse 65% 55% at 50% 0%, rgba(46,204,113,0.11), transparent 72%)",
          }}
        />

        <div className="mb-4 flex items-center gap-2 md:mb-5">
          <button
            type="button"
            onClick={goBack}
            className="inline-flex cursor-pointer items-center gap-1.5 text-xs font-semibold text-muted-foreground transition-colors hover:text-foreground"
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

        <header className="mx-auto mb-6 max-w-xl text-center">
          <h1 className="text-balance text-[1.65rem] font-black leading-[1.15] tracking-tight text-foreground sm:text-3xl md:text-[2rem]">
            Practice like the real exam.{" "}
            <span className="text-primary">Walk in ready for your band.</span>
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
            Full Pro on every plan — pick how long you train.
          </p>
        </header>

        {/* Live sale — same config that discounts the prices below. */}
        {sale && discountSource === "sale" && (
          <div className="mx-auto mb-5 flex max-w-md items-center justify-center gap-2.5 rounded-2xl border border-primary/25 bg-primary/[0.07] px-4 py-2.5">
            <Tag size={16} weight="fill" className="shrink-0 text-primary" />
            <p className="text-[12.5px] font-semibold leading-snug text-foreground">
              {sale.label} · <span className="font-black">{discountPct}% off</span>{" "}
              every plan — ends in{" "}
              <span className="tabular-nums font-black text-primary">
                {countdown}
              </span>
            </p>
          </div>
        )}

        <div className="mx-auto mb-7 max-w-md">
          <ReferralCodeBox
            initialCode={refParam}
            value={referral}
            onChange={setReferral}
          />
        </div>

        {/* ── Free vs Pro ─────────────────────────────────────────────────
            The whole value story, said once. */}
        <section className="overflow-hidden rounded-2xl border border-border/80 bg-white shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
          {/* Row padding lives on the cells, not the row, so the tinted Pro
              column runs unbroken from the header to the last row. */}
          <div className="grid grid-cols-[1fr_5rem_4.5rem] items-stretch border-b border-border/70 sm:grid-cols-[1fr_7rem_6rem]">
            <p className="py-3 pl-4 pr-2 text-[11px] font-black uppercase tracking-[0.12em] text-muted-foreground sm:pl-5">
              What you get
            </p>
            <p className="flex items-center justify-center py-3 text-xs font-bold text-muted-foreground">
              Free
            </p>
            <p className="flex items-center justify-center bg-primary/10 py-3 text-xs font-black text-primary">
              Pro
            </p>
          </div>

          <ul>
            {COMPARISON.map((row, i) => (
              <li
                key={row.label}
                className={cn(
                  "grid grid-cols-[1fr_5rem_4.5rem] items-stretch sm:grid-cols-[1fr_7rem_6rem]",
                  i > 0 && "border-t border-border/50",
                )}
              >
                <span className="py-3 pl-4 pr-2 text-[13.5px] leading-snug text-foreground sm:pl-5">
                  {row.label}
                </span>

                <span className="flex items-center justify-center px-1 py-3">
                  {row.free === true ? (
                    <Check
                      size={15}
                      weight="bold"
                      className="text-muted-foreground"
                    />
                  ) : row.free === false ? (
                    <X size={14} weight="bold" className="text-border" />
                  ) : (
                    <span className="text-center text-[11px] font-medium leading-tight text-muted-foreground">
                      {row.free}
                    </span>
                  )}
                </span>

                <span className="flex items-center justify-center bg-primary/[0.05] py-3">
                  <Check size={15} weight="bold" className="text-primary" />
                </span>
              </li>
            ))}
          </ul>
        </section>

        {/* ── Length ──────────────────────────────────────────────────────
            Everything above is identical across plans, so the only choice
            left here is how long — one radio list, not three cards. */}
        <fieldset className="mt-7">
          <legend className="sr-only">Choose plan length</legend>
          <p className="mb-3 text-[11px] font-black uppercase tracking-[0.12em] text-muted-foreground">
            How long do you want Pro?
          </p>

          <div className="space-y-2.5">
            {DURATIONS.map((d) => {
              const m = planMetrics[d.id];
              const isSel = d.id === selected;
              const isRec = d.id === RECOMMENDED;
              const savingsPct =
                m.savings > 0
                  ? Math.round((m.savings / m.regularPrice) * 100)
                  : 0;

              return (
                <label
                  key={d.id}
                  className={cn(
                    "relative flex cursor-pointer items-center gap-3 rounded-2xl bg-white px-4 py-3.5 transition-all sm:px-5",
                    isSel
                      ? "border-2 border-primary shadow-[0_8px_24px_-10px_rgba(46,204,113,0.35)]"
                      : "border border-border/80 hover:border-border",
                  )}
                >
                  <input
                    type="radio"
                    name="plan-length"
                    value={d.id}
                    checked={isSel}
                    onChange={() => setSelected(d.id)}
                    className="sr-only"
                  />

                  <span
                    className={cn(
                      "flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded-full border-2 transition-colors",
                      isSel ? "border-primary bg-primary" : "border-border",
                    )}
                    aria-hidden
                  >
                    {isSel && (
                      <span className="h-1.5 w-1.5 rounded-full bg-white" />
                    )}
                  </span>

                  <span className="min-w-0 flex-1">
                    <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
                      <span className="text-[15px] font-black text-foreground">
                        {d.name}
                      </span>
                      {isRec && (
                        <span className="rounded-full bg-primary px-2 py-0.5 text-[9.5px] font-black uppercase tracking-[0.1em] text-white">
                          Best value
                        </span>
                      )}
                    </span>
                    {d.note && (
                      <span className="mt-0.5 block truncate text-[11.5px] text-muted-foreground">
                        {d.note}
                      </span>
                    )}
                  </span>

                  <span className="shrink-0 text-right">
                    <span className="block whitespace-nowrap text-[15px] font-black tabular-nums text-foreground">
                      {m.discountAmount > 0 && (
                        <span className="mr-1.5 text-[11.5px] font-semibold text-muted-foreground line-through">
                          {m.formattedCatalogPrice}
                        </span>
                      )}
                      {m.formattedPrice}{" "}
                      <span className="text-[11px] font-medium text-muted-foreground">
                        so&apos;m
                      </span>
                    </span>
                    <span className="mt-0.5 block whitespace-nowrap text-[11px] text-muted-foreground">
                      {d.id === "1month" ? (
                        "30 days"
                      ) : (
                        <>
                          ≈ {m.formattedMonthly}/mo
                          {savingsPct > 0 && (
                            <span className="font-bold text-primary">
                              {" "}
                              · −{savingsPct}%
                            </span>
                          )}
                        </>
                      )}
                    </span>
                  </span>
                </label>
              );
            })}
          </div>
        </fieldset>

        {/* Extras for the selected length — only when there are any */}
        {chosenPlan.extras.length > 0 && (
          <ul className="mt-4 grid gap-x-5 gap-y-1.5 rounded-xl border border-primary/15 bg-primary/[0.04] px-4 py-3 sm:grid-cols-2">
            {chosenPlan.extras.map((text) => (
              <li key={text} className="flex items-start gap-2">
                <Check
                  size={13}
                  weight="bold"
                  className="mt-[3px] shrink-0 text-primary"
                />
                <span className="text-[12.5px] font-semibold leading-snug text-foreground">
                  {text}
                </span>
              </li>
            ))}
          </ul>
        )}

        <button
          type="button"
          onClick={() => setModal(selected)}
          className="mt-5 flex w-full items-center justify-center gap-2 rounded-2xl bg-primary py-4 text-[15px] font-black text-white shadow-[0_8px_22px_-6px_rgba(46,204,113,0.45)] transition-all hover:bg-primary-hover active:scale-[0.99]"
        >
          Get Pro · {chosen.formattedPrice} so&apos;m
          <ArrowRight size={16} weight="bold" />
        </button>

        {chosen.discountAmount > 0 && (
          <p className="mt-2.5 text-center text-xs font-semibold text-primary">
            {discountSource === "sale"
              ? `${sale?.label ?? "Sale"} price applied`
              : "Teacher discount applied"}{" "}
            · was {chosen.formattedCatalogPrice} so&apos;m
          </p>
        )}

        <p className="mt-5 flex flex-wrap items-center justify-center gap-x-3 gap-y-1.5 text-center text-xs text-muted-foreground">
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
          className="group mt-8 flex flex-col items-start justify-between gap-3 rounded-xl border border-border/80 bg-white px-4 py-3.5 shadow-[0_1px_2px_rgba(15,23,42,0.04)] transition-all hover:border-primary/40 hover:shadow-md sm:flex-row sm:items-center"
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

      <main className="relative mx-auto max-w-3xl px-4 pb-16 pt-2 md:px-6 md:pt-4">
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
