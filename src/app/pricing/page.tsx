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
  ArrowRight,
  GraduationCap,
  Lightning,
} from "@phosphor-icons/react";
import { PaymentModal } from "./payment-modal";
import {
  type ModalPlan,
  calculatePlanMetrics,
  planDiscount,
  LAUNCH_OFF_PCT,
} from "./config";
import {
  ReferralCodeBox,
  type AppliedReferral,
} from "./referral-code-box";
import { readReturnPath } from "@/lib/pro/return-path";
import { cn } from "@/lib/utils";

const RECOMMENDED: ModalPlan = "6month";

/* ─── What you get ───────────────────────────────────────────────────────────
   Stated once, in a Free vs Pro table. Free values are the real shipped limits
   — access.ts for content (1 pack per category, 1 drill per type, 1 course per
   skill, the Essential vocab deck, 1 podcast episode per show), grade-quota.ts for AI marking (50/month per
   module) and ai-quota.ts for tutor chat (20/day). Quoting them honestly sells
   Pro better than a column of crosses, so keep them in sync with those files
   rather than rounding them down. */

type Comparison = { label: string; free: boolean | string; pro?: string };

const COMPARISON: Comparison[] = [
  { label: "Full Cambridge & real-exam mock tests (200+)", free: "1 per category" },
  { label: "Drills on every question type (2,700+)", free: "1 per type" },
  { label: "Skill courses, listening → speaking", free: "1 per skill" },
  { label: "Band 7+ vocabulary decks with spaced repetition", free: "Essential deck" },
  { label: "AI Writing band + line-by-line fixes", free: "50/month" },
  { label: "Speaking gym with AI examiner notes", free: "50/month" },
  { label: "Real test-day exam interface, server-scored", free: true },
  { label: "Podcast room: BBC audio + karaoke transcripts", free: "1 per show" },
  { label: "Study plan, band tracker & Telegram nudges", free: true },
  {
    label: "Admission Center: consultant call, packages, shortlist",
    free: false,
    pro: "6 months",
  },
];

/* ─── Admission, the 6-month exclusive ───────────────────────────────────── */

const ADMISSION_POINTS = [
  "Admission roadmap from band to offer letter",
  "3 package courses: Foundation, Fast-Track, University Ready",
  "1-on-1 strategy call with an admission consultant",
  "University shortlist, SOP & visa document guidance",
] as const;

type Duration = {
  id: ModalPlan;
  name: string;
  note: string;
};

const DURATIONS: Duration[] = [
  { id: "1month", name: "1 month", note: "Full Pro access" },
  { id: "3month", name: "3 months", note: "Full Pro · priority support" },
  { id: "6month", name: "6 months", note: "Full Pro + Admission Center" },
];

const FAQ_ITEMS = [
  {
    q: "What do I get on every plan?",
    a: "Full Pro: every mock test pack, AI Writing & Speaking, Listening & Reading exams in the real test-day interface, all drills, courses, vocabulary, band tracker and your personal study plan. Only the length differs — plus the Admission Center, which is exclusive to 6 months.",
  },
  {
    q: "How do I pay?",
    a: "UzCard/Humo transfer, then send your receipt to @imorasupport on Telegram — Pro activates in about 5 minutes. International Visa/Mastercard checkout is also available.",
  },
  {
    q: "Can I upgrade later?",
    a: "Yes. Remaining days carry over when you extend or switch to a longer plan.",
  },
  {
    q: "Refunds?",
    a: "Full refund within 7 days if you have not substantially used Pro content. Details are in the refund policy.",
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
  // A code arriving on the URL opens the field; everyone else gets it folded
  // away, since it is noise for the 99% who don't have one.
  const [codeOpen, setCodeOpen] = useState(Boolean(refParam));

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

  const { pct: discountPct } = planDiscount(referral?.discountPct);
  const planMetrics = useMemo(
    () =>
      Object.fromEntries(
        DURATIONS.map((p) => [p.id, calculatePlanMetrics(p.id, discountPct)]),
      ) as Record<ModalPlan, ReturnType<typeof calculatePlanMetrics>>,
    [discountPct],
  );

  const chosen = planMetrics[selected];
  const sixMonth = planMetrics["6month"];
  const admissionSelected = selected === "6month";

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

      <main className="relative mx-auto w-full max-w-xl px-4 pb-16 pt-3 md:px-6 md:pt-5">
        {/* Soft brand wash */}
        <div
          aria-hidden
          className="pointer-events-none absolute inset-x-0 -top-6 -z-10 h-[300px]"
          style={{
            background:
              "radial-gradient(ellipse 70% 55% at 50% 0%, rgba(46,204,113,0.12), transparent 72%)",
          }}
        />

        <div className="mb-5 flex items-center gap-2">
          <button
            type="button"
            onClick={goBack}
            className="inline-flex cursor-pointer items-center gap-1.5 text-xs font-semibold text-muted-foreground transition-colors hover:text-foreground"
          >
            <ArrowLeft size={13} weight="bold" /> Back
          </button>
        </div>

        {paid && (
          <div className="mb-5 flex items-start gap-3 rounded-2xl border border-primary/25 bg-primary/[0.08] px-4 py-3">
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

        {/* ── Hero ────────────────────────────────────────────────────────── */}
        <header className="mb-7 text-center">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-primary/25 bg-primary/[0.08] px-3 py-1 text-[11px] font-black uppercase tracking-[0.1em] text-primary">
            <Lightning size={12} weight="fill" />
            {LAUNCH_OFF_PCT}% off · launch price
          </span>
          <h1 className="mt-3 text-balance text-[1.7rem] font-black leading-[1.15] tracking-tight sm:text-[2rem]">
            Everything unlocked,{" "}
            <span className="text-primary">at half the price.</span>
          </h1>
          <p className="mx-auto mt-2 max-w-sm text-sm leading-relaxed text-muted-foreground">
            One Pro plan, the whole library. The only choice left is how long you
            train.
          </p>
        </header>

        {/* ── Length ──────────────────────────────────────────────────────── */}
        <fieldset>
          <legend className="sr-only">Choose plan length</legend>

          <div className="space-y-2.5">
            {DURATIONS.map((d) => {
              const m = planMetrics[d.id];
              const isSel = d.id === selected;
              const isRec = d.id === RECOMMENDED;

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
                      <span className="text-[15px] font-black">{d.name}</span>
                      {isRec && (
                        <span className="rounded-full bg-primary px-2 py-0.5 text-[9.5px] font-black uppercase tracking-[0.1em] text-white">
                          Best value
                        </span>
                      )}
                    </span>
                    <span className="mt-0.5 block text-[11.5px] leading-snug text-muted-foreground">
                      {d.note}
                    </span>
                  </span>

                  <span className="shrink-0 text-right">
                    <span className="block whitespace-nowrap text-[11.5px] font-semibold text-muted-foreground line-through">
                      {m.formattedListPrice}
                    </span>
                    <span className="block whitespace-nowrap text-[17px] font-black leading-tight tabular-nums">
                      {m.formattedPrice}{" "}
                      <span className="text-[11px] font-medium text-muted-foreground">
                        so&apos;m
                      </span>
                    </span>
                    <span className="mt-0.5 block whitespace-nowrap text-[11px] text-muted-foreground">
                      {m.months > 1 ? `≈ ${m.formattedMonthly}/mo` : "30 days"}
                    </span>
                  </span>
                </label>
              );
            })}
          </div>
        </fieldset>

        {/* ── Admission Center — the reason to take 6 months ───────────────── */}
        <section
          className={cn(
            "mt-3 overflow-hidden rounded-2xl border transition-colors",
            admissionSelected
              ? "border-primary/35 bg-primary/[0.05]"
              : "border-border/80 bg-white",
          )}
        >
          <div className="flex items-start gap-3 px-4 pt-4 sm:px-5">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-primary/12 text-primary">
              <GraduationCap size={19} weight="fill" />
            </span>
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                <h2 className="text-[15px] font-black">Admission Center</h2>
                <span className="rounded-full border border-primary/30 bg-primary/10 px-2 py-0.5 text-[9.5px] font-black uppercase tracking-[0.1em] text-primary">
                  6 months only
                </span>
              </div>
              <p className="mt-0.5 text-[12px] leading-snug text-muted-foreground">
                The band is the start. This is the part that gets you the offer
                letter.
              </p>
            </div>
          </div>

          <ul className="mt-3 grid gap-x-5 gap-y-2 px-4 pb-4 sm:grid-cols-2 sm:px-5">
            {ADMISSION_POINTS.map((text) => (
              <li key={text} className="flex items-start gap-2">
                <Check
                  size={13}
                  weight="bold"
                  className="mt-[3px] shrink-0 text-primary"
                />
                <span className="text-[12.5px] font-semibold leading-snug">
                  {text}
                </span>
              </li>
            ))}
          </ul>

          {!admissionSelected && (
            <button
              type="button"
              onClick={() => setSelected("6month")}
              className="flex w-full cursor-pointer items-center justify-center gap-1.5 border-t border-border/70 bg-secondary/25 py-2.5 text-[12.5px] font-black text-primary transition-colors hover:bg-primary/[0.06]"
            >
              Unlock it with 6 months · {sixMonth.formattedPrice} so&apos;m
              <ArrowRight size={13} weight="bold" />
            </button>
          )}
        </section>

        {/* ── Checkout ────────────────────────────────────────────────────── */}
        <button
          type="button"
          onClick={() => setModal(selected)}
          className="mt-5 flex w-full cursor-pointer items-center justify-center gap-2 rounded-2xl bg-primary py-4 text-[15px] font-black text-white shadow-[0_8px_22px_-6px_rgba(46,204,113,0.45)] transition-all hover:bg-primary-hover active:scale-[0.99]"
        >
          Get Pro · {chosen.formattedPrice} so&apos;m
          <ArrowRight size={16} weight="bold" />
        </button>

        <p className="mt-2.5 text-center text-xs font-semibold text-primary">
          You save {chosen.formattedListSavings} so&apos;m today · −
          {chosen.offListPct}%
        </p>

        <p className="mt-4 flex flex-wrap items-center justify-center gap-x-3 gap-y-1.5 text-center text-xs text-muted-foreground">
          <span className="inline-flex items-center gap-1.5">
            <ShieldCheck size={14} weight="fill" className="text-primary" />
            7-day money-back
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

        {/* ── Free vs Pro ─────────────────────────────────────────────────
            Row padding lives on the cells, not the row, so the tinted Pro
            column runs unbroken from the header to the last row. */}
        <section className="mt-9 overflow-hidden rounded-2xl border border-border/80 bg-white shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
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
                <span className="py-3 pl-4 pr-2 text-[13.5px] leading-snug sm:pl-5">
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

                <span className="flex items-center justify-center bg-primary/[0.05] px-1 py-3">
                  {row.pro ? (
                    <span className="text-center text-[10.5px] font-black uppercase leading-tight tracking-wide text-primary">
                      {row.pro}
                    </span>
                  ) : (
                    <Check size={15} weight="bold" className="text-primary" />
                  )}
                </span>
              </li>
            ))}
          </ul>
        </section>

        {/* ── Teacher code, folded away ───────────────────────────────────── */}
        <div className="mt-4">
          {codeOpen ? (
            <ReferralCodeBox
              initialCode={refParam}
              value={referral}
              onChange={setReferral}
            />
          ) : (
            <button
              type="button"
              onClick={() => setCodeOpen(true)}
              className="mx-auto block cursor-pointer text-xs font-semibold text-muted-foreground underline underline-offset-2 transition-colors hover:text-primary"
            >
              Have a teacher code?
            </button>
          )}
        </div>

        {/* ── FAQ ─────────────────────────────────────────────────────────── */}
        <section id="faq" className="mt-10">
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

        <p className="mt-8 text-center text-xs text-muted-foreground">
          Teacher or academy?{" "}
          <Link
            href="/partners"
            className="font-semibold text-foreground underline underline-offset-2 transition-colors hover:text-primary"
          >
            Partner with Imora
          </Link>
        </p>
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
