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
  Minus,
  ArrowLeft,
  CheckCircle,
  ShieldCheck,
  CaretDown,
  ArrowRight,
  GraduationCap,
  Lightning,
  BookOpen,
  Target,
  Sparkle,
  Clock,
  CreditCard,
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
   One Pro plan, three lengths, each a one-time payment (no auto-renew).

   **All three prices are on screen at once**, which reverses an earlier call
   here (pills carrying the length only, the price living in a single card).
   The argument for one number at a time was focus; what it actually cost was
   the comparison. The ladder — 59 000 / 49 667 / 41 500 a month — *is* the
   sales argument for the long plan, and it only exists when the three are
   read side by side. Hiding two thirds of it behind a click meant the page
   asked the reader to remember numbers instead of showing them.

   Each card therefore carries exactly one *kind* of number twice: the price
   paid, and that price per month. The length is what differs; `subtitle` is
   what the length buys, and it is the only line that is not identical across
   the three. */

type Duration = { id: ModalPlan; name: string; subtitle: string };

const DURATIONS: Duration[] = [
  { id: "1month", name: "1 month", subtitle: "Full Pro access" },
  { id: "3month", name: "3 months", subtitle: "Full Pro access" },
  { id: "6month", name: "6 months", subtitle: "Full Pro + Admission Center" },
];

/* ─── Free vs Pro ────────────────────────────────────────────────────────────
   One table, not two lists. The page used to print a Free column and a Pro
   column as separate cards, which left the reader diffing "1 drill per
   question type" against "2,700+ drills across all 16 question types" across
   six inches of screen. Those two strings are a *row*, and the difference
   between them is the entire product pitch.

   Every figure is a shipped surface with its real number, counted from the
   data rather than rounded up: 206 test files under data/cambridge/books, 23
   public courses / 362 lessons in courses/curriculum.json, 43 nodes in
   grammar/nodes.ts, 21 decks beyond the free Essential one in
   vocabulary/data.ts plus the five games in VOCAB_GAME_PATHS, 24 admission
   packages, 55 fields in kasb/fields.ts. Re-count before editing a figure
   here — a number nobody can verify on the page it promises is worse than no
   number.

   The Free cells state the real shipped limits (access.ts: 1 pack per
   category, 1 drill per type, 1 course per skill, 1 grammar lesson, the
   Essential deck, 1 podcast per show; grade-quota.ts: AI marking is Pro-only).
   The Job Map is genuinely ungated, so it reads ✓/✓ — which is worth a row
   precisely because it is the one large thing that is not being sold.

   The AI tutor is not here on purpose: /ai still ships the "coming soon"
   greeting. Nothing goes in the Pro column before it answers. */

type Cell = boolean | string;
type CompareRow = { label: string; free: Cell; pro: Cell };
type CompareGroup = { title: string; icon: Icon; rows: CompareRow[] };

const COMPARE: CompareGroup[] = [
  {
    title: "Mock tests & drills",
    icon: Target,
    rows: [
      {
        label: "Full mock test packs",
        free: "1 per category",
        pro: "All 200+ — Cambridge, ZIM, real-exam, Gold",
      },
      {
        label: "The real test-day exam interface, server-scored",
        free: true,
        pro: true,
      },
      {
        label: "Question-type drills",
        free: "1 per type",
        pro: "2,700+ across all 16 types",
      },
      {
        label: "Daily drills in easy, medium and hard",
        free: false,
        pro: true,
      },
    ],
  },
  {
    title: "Courses & roadmaps",
    icon: BookOpen,
    rows: [
      {
        label: "Grammar roadmap with tap-through exercises",
        free: "1 lesson",
        pro: "All 43 lessons",
      },
      {
        label: "Skill courses — listening → speaking",
        free: "1 per skill",
        pro: "23 courses, 360+ lessons",
      },
      {
        label: "Vocabulary decks with spaced repetition",
        free: "Essential deck + your word list",
        pro: "21 Band 7 decks + 5 games",
      },
      {
        label: "Podcast room — BBC audio, karaoke transcripts",
        free: "1 episode per show",
        pro: "The full library",
      },
    ],
  },
  {
    title: "Coaching & tools",
    icon: Sparkle,
    rows: [
      {
        label: "AI Writing band + line-by-line fixes",
        free: false,
        pro: "50 essays a month",
      },
      {
        label: "Speaking gym with AI examiner notes",
        free: false,
        pro: "50 a month",
      },
      {
        label: "Study plan, band tracker & Telegram reminders",
        free: false,
        pro: true,
      },
      {
        label: "Planner canvas, streaks, XP & the leaderboard",
        free: false,
        pro: true,
      },
      {
        label: "Job Map — 55 fields, 800+ researched careers",
        free: true,
        pro: true,
      },
      {
        label: "Admission Center",
        free: false,
        pro: "6-month plan",
      },
    ],
  },
];

/* ─── Admission, the 6-month exclusive ───────────────────────────────────── */

const ADMISSION_POINTS = [
  "Admission roadmap from band to offer letter",
  "30 package courses: Foundation + 29 countries",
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

const GUARANTEES: { icon: Icon; label: string }[] = [
  { icon: ShieldCheck, label: "7-day money-back guarantee" },
  { icon: Clock, label: "Activates in about 5 minutes" },
  { icon: CreditCard, label: "UzCard, Humo, Visa & Mastercard" },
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

// ─── Pieces ───────────────────────────────────────────────────────────────────

function SectionHead({
  eyebrow,
  title,
  sub,
}: {
  eyebrow: string;
  title: string;
  sub?: string;
}) {
  return (
    <div className="mb-5 text-center">
      <p className="text-[11px] font-black uppercase tracking-[0.14em] text-primary">
        {eyebrow}
      </p>
      <h2 className="mt-1.5 text-balance text-[1.35rem] font-black tracking-tight sm:text-[1.6rem]">
        {title}
      </h2>
      {sub && (
        <p className="mx-auto mt-2 max-w-lg text-pretty text-[13.5px] leading-relaxed text-muted-foreground">
          {sub}
        </p>
      )}
    </div>
  );
}

/**
 * One cell of the comparison table.
 *
 * `true`/`false` are drawn rather than written, because a column of "Yes"/"No"
 * is read word by word and a column of marks is read at a glance; a string is
 * the *limit* or the *number*, which is the only thing worth spelling out.
 */
function CompareCell({ value, pro }: { value: Cell; pro: boolean }) {
  // The mark is decorative and the word beside it is what a screen reader
  // reads: an `aria-label` on a bare <svg> carries no role, so it is announced
  // by nothing.
  if (value === true) {
    return (
      <>
        <Check
          size={15}
          weight="bold"
          className={pro ? "text-primary" : "text-foreground/60"}
          aria-hidden
        />
        <span className="sr-only">Included</span>
      </>
    );
  }
  if (value === false) {
    return (
      <>
        <Minus size={15} weight="bold" className="text-border" aria-hidden />
        <span className="sr-only">Not included</span>
      </>
    );
  }
  return (
    <span
      className={cn(
        "text-[12.5px] leading-snug",
        pro ? "font-semibold text-foreground" : "text-muted-foreground",
      )}
    >
      {value}
    </span>
  );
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

  const buy = (
    <button
      type="button"
      onClick={() => setModal(selected)}
      className="btn-solid inline-flex w-full items-center justify-center gap-2 px-7 text-[15px] font-bold sm:w-auto"
    >
      Get Pro · {chosen.formattedPrice} so&apos;m
      <ArrowRight size={16} weight="bold" />
    </button>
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

      <main className="relative mx-auto w-full max-w-5xl px-4 pb-20 pt-3 md:px-6 md:pt-5">
        {/* Soft brand wash */}
        <div
          aria-hidden
          className="pointer-events-none absolute inset-x-0 -top-6 -z-10 h-[340px]"
          style={{
            background:
              "radial-gradient(ellipse 70% 55% at 50% 0%, rgba(109,184,2,0.13), transparent 72%)",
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
          <div className="mx-auto mb-6 flex max-w-xl items-start gap-3 rounded-2xl border border-primary/25 bg-primary/[0.08] px-4 py-3">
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
          <h1 className="mt-3.5 text-balance text-[1.85rem] font-black leading-[1.12] tracking-tight sm:text-[2.4rem]">
            Everything unlocked,{" "}
            <span className="text-primary">at half the price.</span>
          </h1>
          <p className="mx-auto mt-2.5 max-w-md text-pretty text-[14.5px] leading-relaxed text-muted-foreground">
            One Pro plan, the whole library. The only choice left is how long
            you train.
          </p>
        </header>

        {/* ── The ladder ──────────────────────────────────────────────────── */}
        <fieldset>
          <legend className="sr-only">Choose plan length</legend>

          <div className="grid gap-3 pt-3 sm:grid-cols-3">
            {DURATIONS.map((d) => {
              const m = planMetrics[d.id];
              const isSel = d.id === selected;
              const isBest = d.id === RECOMMENDED;
              return (
                <label
                  key={d.id}
                  className={cn(
                    "relative flex cursor-pointer flex-col rounded-2xl border-2 bg-white p-4 transition-all sm:p-5",
                    isSel
                      ? "border-primary bg-primary/[0.035] shadow-[0_14px_34px_-22px_rgba(109,184,2,0.75)]"
                      : "border-border/80 hover:border-primary/35",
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

                  {isBest && (
                    <span className="absolute -top-2.5 left-4 rounded-full bg-primary px-2.5 py-1 text-[9.5px] font-black uppercase tracking-[0.1em] text-white shadow-[0_4px_12px_-4px_rgba(109,184,2,0.8)] sm:left-5">
                      Best value
                    </span>
                  )}

                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-[15px] font-black leading-tight">
                        {d.name}
                      </p>
                      <p
                        className={cn(
                          "mt-0.5 text-[11.5px] font-semibold leading-snug",
                          isBest ? "text-primary" : "text-muted-foreground",
                        )}
                      >
                        {d.subtitle}
                      </p>
                    </div>
                    <span
                      className={cn(
                        "mt-0.5 flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded-full border-2 transition-colors",
                        isSel
                          ? "border-primary bg-primary"
                          : "border-border bg-white",
                      )}
                      aria-hidden
                    >
                      {isSel && (
                        <Check size={10} weight="bold" className="text-white" />
                      )}
                    </span>
                  </div>

                  <p className="mt-4 flex items-baseline gap-1.5">
                    <span className="text-[1.75rem] font-black leading-none tabular-nums">
                      {m.formattedPrice}
                    </span>
                    <span className="text-[12px] font-semibold text-muted-foreground">
                      so&apos;m
                    </span>
                  </p>

                  <p className="mt-1.5 flex items-center gap-2">
                    <span className="text-[12.5px] font-semibold tabular-nums text-muted-foreground line-through">
                      {m.formattedListPrice}
                    </span>
                    <span className="rounded-full border border-coral/30 bg-coral/10 px-1.5 py-[1px] text-[10px] font-black tabular-nums text-coral">
                      −{m.offListPct}%
                    </span>
                  </p>

                  <p className="mt-4 border-t border-border/70 pt-3 text-[12px] font-semibold tabular-nums text-muted-foreground">
                    {m.formattedMonthly} so&apos;m
                    <span className="font-medium"> / month</span>
                  </p>
                </label>
              );
            })}
          </div>
        </fieldset>

        {/* ── Checkout ────────────────────────────────────────────────────── */}
        <section className="mt-3 rounded-3xl border border-border/80 bg-white p-5 sm:p-6">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <p className="text-[15.5px] font-black tracking-tight">
                  Imora Pro · {chosen.months} month
                  {chosen.months > 1 ? "s" : ""}
                </p>
                <span className="rounded-full bg-primary/10 px-2 py-0.5 text-[10.5px] font-black tabular-nums text-primary">
                  Save {chosen.formattedListSavings} so&apos;m
                </span>
              </div>
              <p className="mt-1.5 text-[13px] leading-relaxed text-muted-foreground">
                {expiry ? (
                  <>
                    Access until{" "}
                    <span className="font-semibold text-foreground">
                      {expiry}
                    </span>
                    {" · "}
                  </>
                ) : null}
                pay once, no auto-renew, no card stored.
              </p>
            </div>
            <div className="shrink-0">{buy}</div>
          </div>

          <ul className="mt-5 grid gap-2.5 border-t border-border/60 pt-4 sm:grid-cols-3">
            {GUARANTEES.map(({ icon: RowIcon, label }) => (
              <li
                key={label}
                className="flex items-center gap-2 text-[12.5px] text-muted-foreground"
              >
                <RowIcon
                  size={15}
                  weight="fill"
                  className="shrink-0 text-primary"
                />
                {label}
              </li>
            ))}
          </ul>
        </section>

        {/* ── Teacher code, folded away ───────────────────────────────────── */}
        {codeOpen ? (
          <div className="mx-auto mt-4 max-w-xl">
            <ReferralCodeBox
              initialCode={refParam}
              value={referral}
              onChange={setReferral}
            />
          </div>
        ) : (
          <button
            type="button"
            onClick={() => setCodeOpen(true)}
            className="mx-auto mt-4 block cursor-pointer text-xs font-semibold text-muted-foreground underline underline-offset-2 transition-colors hover:text-primary"
          >
            Have a teacher code?
          </button>
        )}

        {/* ── Admission Center ─────────────────────────────────────────────
            The page's one dark surface, and it is the rail's own teal rather
            than a new colour — the chrome already owns that ground, so the
            band reads as part of the product instead of as a second brand.
            It is spent here and nowhere else because this is the one thing a
            length actually buys; emphasis that appears twice stops being
            emphasis. Text tones are the rail's derived set (--rail-fg 5.2:1,
            --rail-dim 4.6:1) and --rail-accent is graphic-only at 4.43:1 on
            this ground — do not set body copy in it. */}
        <section className="relative mt-12 overflow-hidden rounded-3xl bg-[var(--rail-bg)] p-6 text-white sm:p-8">
          <div
            aria-hidden
            className="pointer-events-none absolute -right-24 -top-24 h-72 w-72 rounded-full"
            style={{
              background:
                "radial-gradient(circle, rgba(142,209,31,0.16), transparent 68%)",
            }}
          />

          <div className="relative grid gap-7 lg:grid-cols-[minmax(0,0.95fr)_minmax(0,1.05fr)] lg:gap-12">
            <div>
              <span className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/[0.07] px-2.5 py-1 text-[10px] font-black uppercase tracking-[0.12em] text-[var(--rail-accent)]">
                <GraduationCap size={12} weight="fill" />
                6-month plan only
              </span>

              <h2 className="mt-3.5 text-balance text-[1.5rem] font-black leading-tight tracking-tight sm:text-[1.8rem]">
                The Admission Center
              </h2>
              <p className="mt-2.5 max-w-sm text-pretty text-[13.5px] leading-relaxed text-[var(--rail-fg)]">
                The band is half the work. This is the other half — the roadmap,
                the shortlist and the paperwork that turn a score into an offer
                letter.
              </p>

              {admissionSelected ? (
                <p className="mt-5 inline-flex items-center gap-2 rounded-xl border border-[var(--rail-accent)]/35 bg-[var(--rail-accent)]/10 px-3.5 py-2.5 text-[13px] font-bold text-white">
                  <CheckCircle
                    size={16}
                    weight="fill"
                    className="text-[var(--rail-accent)]"
                  />
                  Included in the plan you picked
                </p>
              ) : (
                <button
                  type="button"
                  onClick={() => setSelected("6month")}
                  className="mt-5 inline-flex cursor-pointer items-center justify-center gap-2 rounded-xl bg-white px-4 py-2.5 text-[13px] font-black text-[var(--rail-bg)] transition-colors hover:bg-white/90"
                >
                  Switch to 6 months — {sixMonth.formattedPrice} so&apos;m
                  <ArrowRight size={14} weight="bold" />
                </button>
              )}
            </div>

            <ul className="grid gap-x-6 gap-y-3.5 self-center sm:grid-cols-2">
              {ADMISSION_POINTS.map((text) => (
                <li key={text} className="flex items-start gap-2.5">
                  <Check
                    size={13}
                    weight="bold"
                    className="mt-[3px] shrink-0 text-[var(--rail-accent)]"
                  />
                  <span className="text-[12.5px] font-semibold leading-snug text-[var(--rail-fg)]">
                    {text}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        </section>

        {/* ── Free vs Pro ─────────────────────────────────────────────────── */}
        <section className="mt-12">
          <SectionHead
            eyebrow="Free vs Pro"
            title="Line by line, what changes"
            sub="Free is a real product, not a trailer — the exam interface and the whole Job Map are ungated. Pro is the same app with the limits taken off."
          />

          <div className="overflow-hidden rounded-3xl border border-border/80 bg-white">
            {/* Column heads — the labels the mobile rows carry inline */}
            <div className="hidden grid-cols-[minmax(0,1fr)_178px_minmax(0,0.95fr)] border-b border-border/70 bg-secondary/30 md:grid">
              <span className="px-5 py-2.5 text-[11px] font-black uppercase tracking-[0.12em] text-muted-foreground">
                What you get
              </span>
              <span className="px-4 py-2.5 text-[11px] font-black uppercase tracking-[0.12em] text-muted-foreground">
                Free
              </span>
              <span className="bg-primary/[0.055] px-4 py-2.5 text-[11px] font-black uppercase tracking-[0.12em] text-primary">
                Pro
              </span>
            </div>

            {COMPARE.map((group, gi) => (
              <div key={group.title}>
                <div
                  className={cn(
                    "flex items-center gap-2 border-b border-border/60 bg-secondary/25 px-5 py-2.5",
                    gi > 0 && "border-t border-border/60",
                  )}
                >
                  <group.icon
                    size={14}
                    weight="duotone"
                    className="shrink-0 text-primary"
                  />
                  <p className="text-[11.5px] font-black uppercase tracking-[0.1em] text-foreground/75">
                    {group.title}
                  </p>
                </div>

                {group.rows.map((row) => (
                  <div
                    key={row.label}
                    className="grid grid-cols-2 border-b border-border/45 last:border-b-0 md:grid-cols-[minmax(0,1fr)_178px_minmax(0,0.95fr)]"
                  >
                    <p className="col-span-2 flex items-center px-5 pb-1 pt-3 text-[13px] font-semibold leading-snug md:col-span-1 md:py-3.5">
                      {row.label}
                    </p>
                    <div className="flex flex-col items-start justify-center px-5 pb-3 pt-1 md:px-4 md:py-3.5">
                      <span className="mb-1 text-[9.5px] font-black uppercase tracking-[0.1em] text-muted-foreground/70 md:hidden">
                        Free
                      </span>
                      <CompareCell value={row.free} pro={false} />
                    </div>
                    <div className="flex flex-col items-start justify-center bg-primary/[0.045] px-5 pb-3 pt-1 md:px-4 md:py-3.5">
                      <span className="mb-1 text-[9.5px] font-black uppercase tracking-[0.1em] text-primary/70 md:hidden">
                        Pro
                      </span>
                      <CompareCell value={row.pro} pro />
                    </div>
                  </div>
                ))}
              </div>
            ))}
          </div>

          <p className="mt-4 text-center text-[12.5px] text-muted-foreground">
            Not ready?{" "}
            <Link
              href="/home"
              className="font-semibold text-foreground underline underline-offset-2 transition-colors hover:text-primary"
            >
              Keep going on the free plan
            </Link>
          </p>
        </section>

        {/* ── FAQ ─────────────────────────────────────────────────────────── */}
        <section id="faq" className="mt-12">
          <SectionHead eyebrow="Before you pay" title="The short answers" />

          <div className="mx-auto max-w-2xl space-y-2">
            {FAQ_ITEMS.map(({ q, a }) => (
              <details
                key={q}
                className="group rounded-2xl border border-border/80 bg-white transition-colors open:border-primary/25 open:bg-primary/[0.02]"
              >
                <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-4 py-3.5 text-[13.5px] font-bold [&::-webkit-details-marker]:hidden">
                  {q}
                  <CaretDown
                    size={14}
                    weight="bold"
                    className="shrink-0 text-muted-foreground transition-transform group-open:rotate-180 group-open:text-primary"
                  />
                </summary>
                <p className="border-t border-border/60 px-4 pb-4 pt-3 text-[13.5px] leading-relaxed text-muted-foreground">
                  {a}
                </p>
              </details>
            ))}
          </div>
        </section>

        {/* ── Close ───────────────────────────────────────────────────────── */}
        <section className="mt-12 rounded-3xl border border-primary/20 bg-primary/[0.055] px-6 py-8 text-center">
          <h2 className="text-balance text-[1.35rem] font-black tracking-tight sm:text-[1.6rem]">
            {chosen.months} month{chosen.months > 1 ? "s" : ""} of everything,
            for {chosen.formattedPrice} so&apos;m.
          </h2>
          <p className="mx-auto mt-2 max-w-sm text-pretty text-[13.5px] leading-relaxed text-muted-foreground">
            {expiry
              ? `Paid once today, yours until ${expiry}.`
              : "Paid once today, no auto-renew."}
          </p>
          <div className="mt-5 flex justify-center">{buy}</div>
        </section>

        <p className="mt-10 text-center text-xs text-muted-foreground">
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
