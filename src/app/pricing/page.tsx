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
  GraduationCap,
  Lightning,
  BookOpen,
  Target,
  Sparkle,
  Clock,
  CreditCard,
  Exam,
  Cards,
  Path,
  Briefcase,
  PenNib,
  Microphone,
  Headphones,
  CalendarCheck,
  Trophy,
  ChatsCircle,
  TrendDown,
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
import { useAuth } from "@/context/AuthContext";
import { usePro } from "@/hooks/usePro";
import { cn } from "@/lib/utils";

/* ─── The three cards ─────────────────────────────────────────────────────
   Free, Pro and Pro for a year, side by side, each carrying its own price,
   its own button and its own list. One Pro plan comes in three lengths, and
   every length buys the same product — the Admission Center and the
   consultant call included (owner, 2026-09-30; they used to be the six-month
   plan's own card). The short lengths, 1 and 3 months, share the middle
   card with a switch. The long lengths, 6 months and 1 year, share the
   third card with its own switch, and it opens on the year: what the long
   plans buy over the others is time and a lower monthly price, and the year
   is the lowest of all, so that card is the best-value one.

   Each list says only what that card adds over the one to its left: Free is
   the real limits, Pro is those limits lifted plus the admission work, the
   year is "everything in Pro" for longer and cheaper. The full row-by-row
   diff lives in the table further down. Every figure here is one of the
   counted figures from that table (see the note on COMPARE) — change them
   together. */

type Feature = { icon: Icon; text: string };

const FREE_FEATURES: Feature[] = [
  { icon: Exam, text: "1 mock test pack per category" },
  { icon: Target, text: "1 drill per question type" },
  { icon: BookOpen, text: "1 course per skill" },
  { icon: Cards, text: "Essential vocabulary deck" },
  { icon: Path, text: "IELTS Challenge" },
  { icon: Briefcase, text: "Job Map — 800+ careers" },
];

const PRO_FEATURES: Feature[] = [
  { icon: Exam, text: "All 200+ mock test packs" },
  { icon: Target, text: "2,700+ drills across all 16 types" },
  { icon: PenNib, text: "AI Writing marking, 50 essays a month" },
  { icon: Microphone, text: "Speaking gym with AI examiner notes" },
  { icon: BookOpen, text: "23 courses, 360+ lessons" },
  { icon: Cards, text: "21 Band 7 decks + 5 games" },
  { icon: Headphones, text: "The full podcast library" },
  { icon: CalendarCheck, text: "Study plan, band tracker & reminders" },
  { icon: Trophy, text: "Streaks, XP & the leaderboard" },
  { icon: GraduationCap, text: "The Admission Center — 30 package courses" },
  { icon: ChatsCircle, text: "1-on-1 call with an admission consultant" },
];

type ProLength = "1month" | "3month";

const PRO_LENGTHS: { id: ProLength; label: string }[] = [
  { id: "1month", label: "1 month" },
  { id: "3month", label: "3 months" },
];

type LongLength = "6month" | "12month";

const LONG_LENGTHS: { id: LongLength; label: string }[] = [
  { id: "6month", label: "6 months" },
  { id: "12month", label: "1 year" },
];

/* ─── Free vs Pro ────────────────────────────────────────────────────────────
   One table, not two lists. The page used to print a Free column and a Pro
   column as separate cards, which left the reader diffing "1 drill per
   question type" against "2,700+ drills across all 16 question types" across
   six inches of screen. Those two strings are a *row*, and the difference
   between them is the entire product pitch.

   Every figure is a shipped surface with its real number, counted from the
   data rather than rounded up: 206 test files under data/cambridge/books, 23
   public courses / 362 lessons in courses/curriculum.json, 21 decks beyond
   the free Essential one in
   vocabulary/data.ts plus the five games in VOCAB_GAME_PATHS, 24 admission
   packages, 55 fields in kasb/fields.ts. Re-count before editing a figure
   here — a number nobody can verify on the page it promises is worse than no
   number.

   The Free cells state the real shipped limits (access.ts: 1 pack per
   category, 1 drill per type, 1 course per skill, the Essential deck,
   1 podcast per show; grade-quota.ts: AI marking is Pro-only). The Job Map
   and the Roadmap are genuinely ungated, so they read ✓/✓ — which is worth a
   row precisely because they are the large things that are not being sold.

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
        label: "IELTS Challenge — words, pronunciation, dictation, shadowing",
        free: true,
        pro: true,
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
        label: "Admission Center + 1-on-1 consultant call",
        free: false,
        pro: true,
      },
    ],
  },
];

const FAQ_ITEMS = [
  {
    q: "What do I get on every plan?",
    a: "Full Pro: every mock test pack, AI Writing & Speaking, Listening & Reading exams in the real test-day interface, all drills, courses, vocabulary, band tracker and your personal study plan. The Admission Center and a 1-on-1 call with an admission consultant come with every plan too. Only the length differs.",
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

type Metrics = ReturnType<typeof calculatePlanMetrics>;

/** A card's feature list — one icon, one line, nothing under it. */
function FeatureList({
  items,
  dark = false,
}: {
  items: Feature[];
  dark?: boolean;
}) {
  return (
    <ul className="space-y-3">
      {items.map(({ icon: RowIcon, text }) => (
        <li key={text} className="flex items-start gap-3">
          <RowIcon
            size={18}
            weight="duotone"
            className={cn(
              "mt-px shrink-0",
              dark ? "text-[var(--rail-accent)]" : "text-primary",
            )}
            aria-hidden
          />
          <span
            className={cn(
              "text-[13.5px] leading-snug",
              dark ? "text-white/90" : "text-foreground/85",
            )}
          >
            {text}
          </span>
        </li>
      ))}
    </ul>
  );
}

/**
 * The big number. What is paid, set large; the length it buys set small
 * beside it; and one line under it with the struck list price and the
 * per-month figure — the two numbers that make the ladder readable.
 */
function PlanPrice({
  m,
  dark = false,
}: {
  m: Metrics;
  dark?: boolean;
}) {
  return (
    <div>
      <p className="flex items-end gap-2">
        <span className="text-[2.6rem] font-black leading-[0.95] tracking-tight tabular-nums">
          {m.formattedPrice}
        </span>
        <span
          className={cn(
            "pb-1 text-[11.5px] font-semibold leading-tight",
            dark ? "text-[var(--rail-fg)]" : "text-muted-foreground",
          )}
        >
          so&apos;m
          <br />
          for {m.months} month{m.months > 1 ? "s" : ""}
        </span>
      </p>
      <p className="mt-2.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-[12px] font-semibold tabular-nums">
        <span
          className={cn(
            "line-through",
            dark ? "text-[var(--rail-dim)]" : "text-muted-foreground",
          )}
        >
          {m.formattedListPrice}
        </span>
        <span
          className={cn(
            "rounded-full px-1.5 py-[1px] text-[10px] font-black",
            dark
              ? "bg-white/12 text-white"
              : "border border-coral/30 bg-coral/10 text-coral",
          )}
        >
          −{m.offListPct}%
        </span>
        <span className={dark ? "text-[var(--rail-fg)]" : "text-muted-foreground"}>
          · {m.formattedMonthly} / month
        </span>
      </p>
    </div>
  );
}

// ─── Page ─────────────────────────────────────────────────────────────────────

function PricingContent() {
  const router = useRouter();
  const { user } = useAuth();
  const { isPro, loading: proLoading } = usePro();
  const [modal, setModal] = useState<ModalPlan | null>(null);
  const [proLength, setProLength] = useState<ProLength>("1month");
  const [longLength, setLongLength] = useState<LongLength>("12month");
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
  const pro = useMemo(
    () => calculatePlanMetrics(proLength, discountPct),
    [proLength, discountPct],
  );
  const long = useMemo(
    () => calculatePlanMetrics(longLength, discountPct),
    [longLength, discountPct],
  );
  const isYear = longLength === "12month";

  // "Access until" is a today-relative date: rendering it on the server would
  // hydrate against a different clock (and a different calendar day in
  // Tashkent), so it is held back until the client has mounted.
  const mounted = useSyncExternalStore(
    subscribeNever,
    () => true,
    () => false,
  );
  const until = (plan: ModalPlan) =>
    mounted ? `Access until ${accessUntil(PLANS[plan].durationDays)}` : null;

  // The Free card's button says where the reader stands. Signed in without
  // Pro, Free *is* their plan, and a button offering it back to them would
  // be a button that does nothing.
  const onFree = !!user && !proLoading && !isPro;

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

      <main className="relative mx-auto w-full max-w-6xl px-4 pb-20 pt-3 md:px-6 md:pt-5">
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
        <header className="mb-8 text-center">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-primary/25 bg-primary/[0.08] px-3 py-1 text-[11px] font-black uppercase tracking-[0.1em] text-primary">
            <Lightning size={12} weight="fill" />
            {LAUNCH_OFF_PCT}% off · launch price
          </span>
          <h1 className="mt-3.5 text-balance text-[1.9rem] font-black leading-[1.1] tracking-tight sm:text-[2.5rem]">
            Upgrade your plan
          </h1>
        </header>

        {/* ── The three cards ─────────────────────────────────────────────── */}
        <div className="grid items-stretch gap-4 lg:grid-cols-3">
          {/* Free */}
          <article className="flex flex-col rounded-3xl border border-border/80 bg-white p-6 sm:p-7">
            <h2 className="text-[1.5rem] font-black tracking-tight">Free</h2>
            <p className="mt-4 flex items-end gap-2">
              <span className="text-[2.6rem] font-black leading-[0.95] tracking-tight tabular-nums">
                0
              </span>
              <span className="pb-1 text-[11.5px] font-semibold leading-tight text-muted-foreground">
                so&apos;m
                <br />
                forever
              </span>
            </p>
            <p className="mt-2.5 text-[12px] font-semibold text-muted-foreground">
              No card needed
            </p>
            <p className="mt-5 text-[15px] font-bold">
              Try the real exam, free
            </p>

            <div className="mt-5">
              {onFree ? (
                <button
                  type="button"
                  disabled
                  className="btn-ghost w-full px-5 text-[14px] font-bold"
                >
                  Your current plan
                </button>
              ) : (
                <Link
                  href={user ? "/home" : "/login"}
                  className="btn-ghost flex w-full items-center justify-center px-5 text-[14px] font-bold"
                >
                  {user ? "Go to your dashboard" : "Start free"}
                </Link>
              )}
            </div>

            <div className="mt-6">
              <FeatureList items={FREE_FEATURES} />
            </div>
          </article>

          {/* Pro — 1 or 3 months, one card with a switch */}
          <article className="flex flex-col rounded-3xl border border-border/80 bg-white p-6 sm:p-7">
            <div className="flex items-center justify-between gap-3">
              <h2 className="text-[1.5rem] font-black tracking-tight">Pro</h2>
              <div
                role="radiogroup"
                aria-label="Pro plan length"
                className="flex rounded-full bg-secondary/70 p-1"
              >
                {PRO_LENGTHS.map((l) => {
                  const on = l.id === proLength;
                  return (
                    <button
                      key={l.id}
                      type="button"
                      role="radio"
                      aria-checked={on}
                      onClick={() => setProLength(l.id)}
                      className={cn(
                        "cursor-pointer rounded-full px-3 py-1 text-[12px] font-bold transition-all",
                        on
                          ? "bg-white text-foreground shadow-[0_1px_3px_rgba(12,23,17,0.14)]"
                          : "text-muted-foreground hover:text-foreground",
                      )}
                    >
                      {l.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="mt-4">
              <PlanPrice m={pro} />
            </div>
            <p className="mt-5 text-[15px] font-bold">
              Every mock, drill and course
            </p>

            <div className="mt-5">
              <button
                type="button"
                onClick={() => setModal(proLength)}
                className="btn-solid w-full px-5 text-[14.5px] font-bold"
              >
                Get Pro · {pro.months} month{pro.months > 1 ? "s" : ""}
              </button>
            </div>

            <p className="mt-6 mb-3.5 text-[13px] font-black">
              Everything in Free, unlocked:
            </p>
            <FeatureList items={PRO_FEATURES} />

            <p className="mt-auto pt-6 text-[11.5px] text-muted-foreground">
              {until(proLength) ?? "One-time payment"} · no auto-renew
            </p>
          </article>

          {/* Pro, 6 months or 1 year — the one surface on the page in the
              rail's teal. It is spent here and nowhere else because the year
              is the best-value length, the one the page recommends. Text tones are
              the rail's derived set (--rail-fg 5.2:1, --rail-dim 4.6:1);
              --rail-accent is graphic-only on this ground, so it colours
              icons and never body copy. */}
          <article className="relative flex flex-col overflow-hidden rounded-3xl bg-[var(--rail-bg)] p-6 text-white shadow-[0_24px_60px_-30px_rgba(31,85,96,0.9)] ring-1 ring-[var(--rail-accent)]/40 sm:p-7">
            <div
              aria-hidden
              className="pointer-events-none absolute -right-28 -top-28 h-80 w-80 rounded-full"
              style={{
                background:
                  "radial-gradient(circle, rgba(142,209,31,0.2), transparent 68%)",
              }}
            />
            <div
              aria-hidden
              className="pointer-events-none absolute -bottom-32 -left-24 h-72 w-72 rounded-full"
              style={{
                background:
                  "radial-gradient(circle, rgba(160,196,235,0.12), transparent 70%)",
              }}
            />

            <div className="relative flex flex-1 flex-col">
              <div className="flex items-center justify-between gap-3">
                <h2 className="text-[1.5rem] font-black tracking-tight">Pro</h2>
                <div
                  role="radiogroup"
                  aria-label="Long Pro plan length"
                  className="flex rounded-full bg-secondary/70 p-1"
                >
                  {LONG_LENGTHS.map((l) => {
                    const on = l.id === longLength;
                    return (
                      <button
                        key={l.id}
                        type="button"
                        role="radio"
                        aria-checked={on}
                        onClick={() => setLongLength(l.id)}
                        className={cn(
                          "cursor-pointer rounded-full px-3 py-1 text-[12px] font-bold transition-all",
                          on
                            ? "bg-white text-foreground shadow-[0_1px_3px_rgba(12,23,17,0.14)]"
                            : "text-muted-foreground hover:text-foreground",
                        )}
                      >
                        {l.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="mt-4">
                <PlanPrice m={long} dark />
              </div>
              <p className="mt-5 text-[15px] font-bold">
                From band score to offer letter
              </p>

              <div className="mt-5">
                <button
                  type="button"
                  onClick={() => setModal(longLength)}
                  className="btn-solid w-full px-5 text-[14.5px] font-bold"
                >
                  {isYear ? "Get 1 year" : "Get 6 months"}
                </button>
              </div>

              <p className="mt-6 mb-3.5 text-[13px] font-black">
                {isYear
                  ? "Everything in Pro, for a full year:"
                  : "Everything in Pro, for six months:"}
              </p>
              <FeatureList
                dark
                items={[
                  {
                    icon: CalendarCheck,
                    text: `${PLANS[longLength].durationDays} days on one payment`,
                  },
                  {
                    icon: GraduationCap,
                    text: "Time for the exam and the application season after it",
                  },
                  {
                    icon: TrendDown,
                    text: isYear
                      ? `The lowest price — ${long.formattedMonthly} so'm a month`
                      : `Less than 1 or 3 months — ${long.formattedMonthly} so'm a month`,
                  },
                ]}
              />

              <p className="mt-auto pt-6 text-[11.5px] text-[var(--rail-fg)]">
                {until(longLength) ?? "One-time payment"} · no auto-renew
              </p>
            </div>
          </article>
        </div>

        {/* ── Reassurance, and the code folded away ───────────────────────── */}
        <ul className="mt-6 flex flex-wrap items-center justify-center gap-x-6 gap-y-2">
          {GUARANTEES.map(({ icon: RowIcon, label }) => (
            <li
              key={label}
              className="flex items-center gap-2 text-[12.5px] text-muted-foreground"
            >
              <RowIcon size={15} weight="fill" className="shrink-0 text-primary" />
              {label}
            </li>
          ))}
        </ul>

        {codeOpen ? (
          <div className="mx-auto mt-5 max-w-xl">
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

        {/* ── Free vs Pro ─────────────────────────────────────────────────── */}
        <section className="mx-auto mt-16 max-w-5xl">
          <SectionHead
            eyebrow="Free vs Pro"
            title="Line by line, what changes"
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
        <section id="faq" className="mt-16">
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

        <p className="mt-12 text-center text-xs text-muted-foreground">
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
