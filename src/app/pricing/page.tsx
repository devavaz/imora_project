"use client";

import {
  useEffect,
  useMemo,
  useState,
  useSyncExternalStore,
  Suspense,
} from "react";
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
  BookOpen,
  Books,
  Cards,
  Headphones,
  Exam,
  Target,
  ChartLineUp,
  PenNib,
  Microphone,
  Path,
  Trophy,
  type Icon,
} from "@phosphor-icons/react";
import { PaymentModal } from "./payment-modal";
import { track } from "@/lib/analytics/client";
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
import { PLANS } from "@/lib/plans";
import { readReturnPath } from "@/lib/pro/return-path";
import { cn } from "@/lib/utils";

const RECOMMENDED: ModalPlan = "6month";

/* ─── Plan lengths ────────────────────────────────────────────────────────
   One Pro plan, three lengths, each a one-time payment (no auto-renew). The
   pills carry the length only; the price lives in the Pro card so there is
   exactly one number on screen at a time. */

type Duration = { id: ModalPlan; name: string };

const DURATIONS: Duration[] = [
  { id: "1month", name: "1 month" },
  { id: "3month", name: "3 months" },
  { id: "6month", name: "6 months" },
];

/* ─── What you get ───────────────────────────────────────────────────────────
   Every line is a shipped surface with its real number, counted from the data
   rather than rounded up: 206 test files under data/cambridge/books, 23 public
   courses / 362 lessons in courses/curriculum.json, 43 nodes in
   grammar/nodes.ts, 21 decks beyond the free Essential one in vocabulary/data.ts plus the five games in
   VOCAB_GAME_PATHS, 24 admission packages, 51 fields in kasb/fields.ts. Re-count
   before editing a figure here — a number nobody can verify on the page it
   promises is worse than no number.

   The Free column states the real shipped limits (access.ts: 1 pack per
   category, 1 drill per type, 1 course per skill, 1 grammar lesson, the
   Essential deck, 1 podcast per show; grade-quota.ts: AI marking is Pro-only).
   The Job Map is genuinely ungated, so it is sold in the *Free* column — it
   would read as padding in the Pro list and be untrue there.

   The AI tutor is not here on purpose: /ai still ships the "coming soon"
   greeting. Nothing goes in the Pro list before it answers. */

type FreeRow = { label: string; included: boolean };

const FREE_ROWS: FreeRow[] = [
  { label: "The real test-day exam interface, server-scored", included: true },
  { label: "1 full mock test pack in every category", included: true },
  { label: "1 drill per question type", included: true },
  { label: "1 course per skill · 1 grammar lesson", included: true },
  { label: "Essential vocabulary deck + your own word list", included: true },
  { label: "Job Map: 51 fields, 800+ researched careers", included: true },
  { label: "AI Writing & Speaking marking", included: false },
  { label: "Admission Center", included: false },
];

type ProGroup = { title: string; items: { label: string; icon: Icon }[] };

const PRO_GROUPS: ProGroup[] = [
  {
    title: "Mock tests & drills",
    items: [
      { label: "200+ full mock test packs — Cambridge, ZIM, real-exam, Gold", icon: Books },
      { label: "2,700+ drills across all 16 question types", icon: Target },
      { label: "Listening, Reading & Writing in the test-day interface", icon: Exam },
      { label: "Daily drills in easy, medium and hard", icon: Lightning },
    ],
  },
  {
    title: "Courses & roadmaps",
    items: [
      { label: "Grammar roadmap: 43 lessons with tap-through exercises", icon: Path },
      { label: "23 skill courses, 360+ lessons — listening → speaking", icon: BookOpen },
      { label: "21 Band 7 vocabulary decks, spaced repetition + 5 games", icon: Cards },
      { label: "Podcast room: BBC audio with karaoke transcripts", icon: Headphones },
    ],
  },
  {
    title: "Coaching & tools",
    items: [
      { label: "AI Writing band + line-by-line fixes, 6 essays a day", icon: PenNib },
      { label: "Speaking gym with AI examiner notes, 6 a day", icon: Microphone },
      { label: "Study plan, band tracker & Telegram reminders", icon: ChartLineUp },
      { label: "Planner canvas, streaks, XP and the leaderboard", icon: Trophy },
    ],
  },
];

/* ─── Admission, the 6-month exclusive ───────────────────────────────────── */

const ADMISSION_POINTS = [
  "Admission roadmap from band to offer letter",
  "24 package courses: Foundation + 23 countries",
  "1-on-1 strategy call with an admission consultant",
  "University shortlist, SOP & visa document guidance",
] as const;

const FAQ_ITEMS = [
  {
    q: "What do I get on every plan?",
    a: "Full Pro: every mock test pack, AI Writing & Speaking, Listening & Reading exams in the real test-day interface, all drills, courses, vocabulary, band tracker and your personal study plan. Only the length differs — plus the Admission Center, which is exclusive to 6 months.",
  },
  {
    q: "Does it renew automatically?",
    a: "No. Every plan is a one-time payment. When it runs out you stay on the free tier until you choose to buy again.",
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

const MONTHS = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
] as const;

/** No-op subscribe: the "mounted?" store never changes after hydration. */
const subscribeNever = () => () => {};

/**
 * "6 March 2027" — the day access runs to.
 *
 * **Counted in days, from `PLANS[...].durationDays`, because that is what an
 * activation actually grants.** Adding calendar months here promised a date
 * the product then did not honour: 30/90/180 days is 11 September for a
 * 6-month plan bought on 15 March, not the "15 September" `setMonth` printed —
 * and `setMonth` also rolls over, so a 1-month plan bought on 31 January
 * advertised "3 March". The buyer sees the real date on /profile the moment
 * they pay, which is the worst possible time to discover the page overstated
 * it. One source of truth, and it is the one the payment uses.
 */
function accessUntil(days: number) {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return `${d.getDate()} ${MONTHS[d.getMonth()]} ${d.getFullYear()}`;
}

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

  // Reaching the price is its own funnel step — separate from the pageview,
  // because `fromPath` says which gate sent them and that is the report the
  // paywall copy gets rewritten from.
  useEffect(() => {
    track("pricing_viewed", { from: fromPath ?? "direct", has_referral: Boolean(refParam) });
  }, [fromPath, refParam]);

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

  // "Access until" is a today-relative date: rendering it on the server would
  // hydrate against a different clock (and a different calendar day in
  // Tashkent), so it is held back until the client has mounted.
  const mounted = useSyncExternalStore(
    subscribeNever,
    () => true,
    () => false,
  );
  const expiry = mounted ? accessUntil(PLANS[selected].durationDays) : null;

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

      <main className="relative mx-auto w-full max-w-5xl px-4 pb-16 pt-3 md:px-6 md:pt-5">
        {/* Soft brand wash */}
        <div
          aria-hidden
          className="pointer-events-none absolute inset-x-0 -top-6 -z-10 h-[300px]"
          style={{
            background:
              "radial-gradient(ellipse 70% 55% at 50% 0%, rgba(109,184,2,0.12), transparent 72%)",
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
          <div className="mx-auto mb-5 flex max-w-xl items-start gap-3 rounded-2xl border border-primary/25 bg-primary/[0.08] px-4 py-3">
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
        <header className="mb-6 text-center">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-primary/25 bg-primary/[0.08] px-3 py-1 text-[11px] font-black uppercase tracking-[0.1em] text-primary">
            <Lightning size={12} weight="fill" />
            {LAUNCH_OFF_PCT}% off · launch price
          </span>
          <h1 className="mt-3 text-balance text-[1.7rem] font-black leading-[1.15] tracking-tight sm:text-[2.15rem]">
            Everything unlocked,{" "}
            <span className="text-primary">at half the price.</span>
          </h1>
          <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-muted-foreground">
            One Pro plan, the whole library. The only choice left is how long you
            train.
          </p>
        </header>

        {/* ── Length ──────────────────────────────────────────────────────── */}
        <fieldset className="mb-4">
          <legend className="sr-only">Choose plan length</legend>

          <div className="flex flex-col items-center gap-1.5">
            <span
              className={cn(
                "text-[10.5px] font-black uppercase tracking-[0.12em] text-primary transition-opacity",
                admissionSelected ? "opacity-100" : "opacity-0",
              )}
              aria-hidden
            >
              Best value
            </span>

            <div className="inline-flex flex-wrap justify-center gap-1.5 rounded-full border border-border/80 bg-white p-1.5">
              {DURATIONS.map((d) => {
                const isSel = d.id === selected;
                return (
                  <label
                    key={d.id}
                    className={cn(
                      "cursor-pointer rounded-full px-4 py-2 text-[13px] font-black transition-all sm:px-5",
                      isSel
                        ? "bg-primary text-white shadow-[0_6px_16px_-8px_rgba(109,184,2,0.7)]"
                        : "text-muted-foreground hover:bg-secondary/40 hover:text-foreground",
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
                    {d.name}
                    {d.id === RECOMMENDED && (
                      <span
                        className={cn(
                          "ml-1.5 text-[11px] font-bold",
                          isSel ? "text-white/75" : "text-primary",
                        )}
                      >
                        + Admission
                      </span>
                    )}
                  </label>
                );
              })}
            </div>

            <p className="text-[11.5px] text-muted-foreground">
              Pay once. No auto-renew, no card stored.
            </p>
          </div>
        </fieldset>

        {/* ── The two plans ───────────────────────────────────────────────── */}
        <div className="grid items-start gap-3 lg:grid-cols-[minmax(0,0.85fr)_minmax(0,2fr)]">
          {/* Free */}
          <section className="rounded-3xl border border-border/80 bg-white p-5 sm:p-6">
            <h2 className="text-[1.35rem] font-black tracking-tight">Free</h2>
            <p className="mt-2 flex items-baseline gap-1.5">
              <span className="text-[2rem] font-black leading-none tabular-nums">
                0
              </span>
              <span className="text-[13px] font-semibold text-muted-foreground">
                so&apos;m
              </span>
            </p>
            <p className="mt-1 text-[12px] text-muted-foreground">
              Start free, no card needed
            </p>

            <Link
              href="/home"
              className="btn-ghost mt-4 flex w-full items-center justify-center text-sm font-bold"
            >
              Continue free
            </Link>

            <p className="mt-5 text-[11px] font-black uppercase tracking-[0.12em] text-muted-foreground">
              What&apos;s included
            </p>
            <ul className="mt-2.5 space-y-2.5">
              {FREE_ROWS.map((row) => (
                <li key={row.label} className="flex items-start gap-2.5">
                  {row.included ? (
                    <Check
                      size={14}
                      weight="bold"
                      className="mt-[3px] shrink-0 text-foreground/70"
                    />
                  ) : (
                    <X
                      size={13}
                      weight="bold"
                      className="mt-[3px] shrink-0 text-border"
                    />
                  )}
                  <span
                    className={cn(
                      "text-[13px] leading-snug",
                      row.included ? "" : "text-muted-foreground",
                    )}
                  >
                    {row.label}
                  </span>
                </li>
              ))}
            </ul>
          </section>

          {/* Pro — gradient ring, the one card the page is selling */}
          <div className="rounded-[26px] bg-[linear-gradient(135deg,#6db802,#a3e635_28%,#4a90d9_68%,#ff6b6b)] p-[2px] shadow-[0_18px_46px_-24px_rgba(109,184,2,0.55)]">
            <section className="rounded-[24px] bg-white p-5 sm:p-6">
              <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,0.95fr)] lg:items-start">
                {/* Price block */}
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="text-[1.35rem] font-black tracking-tight">
                      Pro
                    </h2>
                    <span className="rounded-full bg-primary px-2 py-0.5 text-[9.5px] font-black uppercase tracking-[0.1em] text-white">
                      {chosen.months} month{chosen.months > 1 ? "s" : ""}
                    </span>
                    <span className="rounded-full border border-coral/35 bg-coral/10 px-2 py-0.5 text-[9.5px] font-black uppercase tracking-[0.1em] text-coral">
                      −{chosen.offListPct}% sale
                    </span>
                  </div>

                  <p className="mt-2 flex flex-wrap items-baseline gap-x-2">
                    <span className="text-[15px] font-bold text-muted-foreground line-through tabular-nums">
                      {chosen.formattedListPrice}
                    </span>
                    <span className="text-[2rem] font-black leading-none tabular-nums">
                      {chosen.formattedPrice}
                    </span>
                    <span className="text-[13px] font-semibold text-muted-foreground">
                      so&apos;m one-time
                    </span>
                  </p>

                  <p className="mt-1.5 text-[12px] text-muted-foreground">
                    {expiry ? `Access until ${expiry}` : " "}
                    {chosen.months > 1 && (
                      <> · ≈ {chosen.formattedMonthly} so&apos;m/mo</>
                    )}
                  </p>

                  <button
                    type="button"
                    onClick={() => setModal(selected)}
                    className="btn-solid mt-4 inline-flex w-full items-center justify-center gap-2 px-7 text-[15px] font-bold"
                  >
                    Get Pro · {chosen.formattedPrice} so&apos;m
                    <ArrowRight size={16} weight="bold" />
                  </button>

                  <p className="text-[12px] font-semibold text-primary">
                    You save {chosen.formattedListSavings} so&apos;m today
                  </p>

                  <ul className="mt-3 space-y-1.5">
                    {[
                      "7-day money-back guarantee",
                      "Activates in about 5 minutes",
                      "UzCard, Humo, Visa & Mastercard",
                    ].map((line) => (
                      <li
                        key={line}
                        className="flex items-center gap-2 text-[12px] text-muted-foreground"
                      >
                        <ShieldCheck
                          size={13}
                          weight="fill"
                          className="shrink-0 text-primary"
                        />
                        {line}
                      </li>
                    ))}
                  </ul>
                </div>

                {/* Admission — the 6-month bonus, framed as one */}
                <div
                  className={cn(
                    "rounded-2xl border p-4 transition-colors",
                    admissionSelected
                      ? "border-primary/30 bg-primary/[0.06]"
                      : "border-border/80 bg-secondary/25",
                  )}
                >
                  <div className="flex items-start gap-2.5">
                    <span
                      className={cn(
                        "flex h-8 w-8 shrink-0 items-center justify-center rounded-xl",
                        admissionSelected
                          ? "bg-primary/15 text-primary"
                          : "bg-white text-muted-foreground",
                      )}
                    >
                      <GraduationCap size={17} weight="fill" />
                    </span>
                    <div className="min-w-0">
                      <p className="text-[13.5px] font-black leading-tight">
                        Admission Center
                      </p>
                      <p className="text-[11px] font-black uppercase tracking-[0.1em] text-primary">
                        {admissionSelected ? "Included" : "6 months only"}
                      </p>
                    </div>
                  </div>

                  <ul className="mt-3 space-y-1.5">
                    {ADMISSION_POINTS.map((text) => (
                      <li key={text} className="flex items-start gap-2">
                        <Check
                          size={12}
                          weight="bold"
                          className={cn(
                            "mt-[3px] shrink-0",
                            admissionSelected ? "text-primary" : "text-border",
                          )}
                        />
                        <span
                          className={cn(
                            "text-[12px] font-semibold leading-snug",
                            admissionSelected ? "" : "text-muted-foreground",
                          )}
                        >
                          {text}
                        </span>
                      </li>
                    ))}
                  </ul>

                  {!admissionSelected && (
                    <button
                      type="button"
                      onClick={() => setSelected("6month")}
                      className="btn-ghost btn-ghost-sm mt-4 flex w-full items-center justify-center gap-1.5 text-[12.5px] font-bold text-primary"
                    >
                      Add it — 6 months, {sixMonth.formattedPrice} so&apos;m
                      <ArrowRight size={12} weight="bold" />
                    </button>
                  )}
                </div>
              </div>

              {/* Everything in Pro */}
              <div className="mt-5 grid gap-x-6 gap-y-4 border-t border-border/60 pt-5 sm:grid-cols-2 lg:grid-cols-3">
                {PRO_GROUPS.map((group) => (
                  <div key={group.title}>
                    <p className="text-[11px] font-black uppercase tracking-[0.12em] text-muted-foreground">
                      {group.title}
                    </p>
                    <ul className="mt-2 space-y-2">
                      {group.items.map(({ label, icon: RowIcon }) => (
                        <li key={label} className="flex items-start gap-2.5">
                          <RowIcon
                            size={15}
                            weight="duotone"
                            className="mt-[2px] shrink-0 text-primary"
                          />
                          <span className="text-[13px] leading-snug">
                            {label}
                          </span>
                        </li>
                      ))}
                    </ul>
                  </div>
                ))}
              </div>
            </section>
          </div>
        </div>

        {/* ── Teacher code, folded away ───────────────────────────────────── */}
        {codeOpen && (
          <div className="mx-auto mt-4 max-w-xl">
            <ReferralCodeBox
              initialCode={refParam}
              value={referral}
              onChange={setReferral}
            />
          </div>
        )}

        {!codeOpen && (
          <button
            type="button"
            onClick={() => setCodeOpen(true)}
            className="mx-auto mt-5 block cursor-pointer text-xs font-semibold text-muted-foreground underline underline-offset-2 transition-colors hover:text-primary"
          >
            Have a teacher code?
          </button>
        )}

        {/* ── FAQ ─────────────────────────────────────────────────────────── */}
        <section id="faq" className="mx-auto mt-10 max-w-2xl">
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
