"use client";

/**
 * /partners — the partner programme, calculator-led.
 *
 * The page answers one question first: how much does this pay me? So a dial
 * ("how many students do you teach?") sits at the top and everything else is
 * derived from it — the tier, the student discount, the monthly payout. The
 * tier rows below are the same selectable-row pattern as the plan lengths on
 * /pricing, and clicking one moves the dial to that cohort, so picking a level
 * and dragging the dial are the same gesture.
 *
 * Chrome is the product system (white cards on --background, border-border
 * hairlines, one primary green, Phosphor icons) so this reads as a sibling of
 * /pricing rather than a second landing page.
 */

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import Navbar from "@/components/Navbar";
import {
  ArrowLeft,
  ArrowRight,
  Buildings,
  CaretDown,
  Chalkboard,
  Check,
  HandCoins,
  ShieldCheck,
  Sparkle,
  UsersThree,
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

// ─── Dial ranges ──────────────────────────────────────────────────────────────
// Breakpoints mirror the cohort sizes in config.ts — 10/30 students, 30/150
// seats — so the tier the dial lands on always matches the range printed on
// its row. `pick` is where a row click parks the dial inside its own band.

const TEACHER_DIAL = {
  min: 1,
  max: 60,
  step: 1,
  start: 18,
  marks: [10, 30],
  pick: [6, 20, 45],
};
const BUSINESS_DIAL = {
  min: 5,
  max: 300,
  step: 5,
  start: 60,
  marks: [30, 150],
  pick: [20, 80, 220],
};

function teacherTierIndex(students: number) {
  if (students <= 10) return 0;
  if (students <= 30) return 1;
  return 2;
}

function businessTierIndex(seats: number) {
  if (seats <= 30) return 0;
  if (seats <= 150) return 1;
  return 2;
}

// ─── Copy ─────────────────────────────────────────────────────────────────────

const STEPS = {
  teachers: [
    {
      title: "Claim your free teacher pass",
      body: "Ten seconds, no card. You get a personal promo code and an invite link to share with your group.",
    },
    {
      title: "Hand the marking over",
      body: "Students join at a discount. Imora marks writing and speaking, scores every mock, tracks the band trend.",
    },
    {
      title: "Get paid every month",
      body: "Commission lands on your UzCard or Humo on the 1st, for as long as each student stays active.",
    },
  ],
  business: [
    {
      title: "Sign one partner contract",
      body: "Wholesale seats on invoice, or revenue share on what students pay directly. Setup takes 15 minutes.",
    },
    {
      title: "Put every branch on one dashboard",
      body: "Teachers assign mocks and drills; managers watch class accuracy and band growth per cohort.",
    },
    {
      title: "Bill it, brand it, keep the margin",
      body: "Official invoice or UzCard, a co-branded student portal, and a dedicated manager on Telegram.",
    },
  ],
} as const;

const TEACHER_FAQ = [
  {
    q: "Is it really free for teachers?",
    a: "Yes. Teachers never pay a single so'm. The dashboard, student tracking, assignment tools and your referral code are free forever.",
  },
  {
    q: "How is the commission calculated?",
    a: "You earn 20–30% of what each active Pro student actually pays, after their discount, every month they stay subscribed. The calculator above uses exactly that arithmetic.",
  },
  {
    q: "How does this save me time?",
    a: "Instead of marking essays by hand, recording speaking feedback and checking paper mocks, you get instant AI band evaluations with a full breakdown. You review the dashboard instead of the papers.",
  },
  {
    q: "How do my students get their discount?",
    a: "They enter your code or sign up through your link, and 10–15% comes off automatically at checkout.",
  },
  {
    q: "When do payouts arrive?",
    a: "Directly to your UzCard or Humo on the 1st of every month. Top Educator partners can withdraw on request.",
  },
  {
    q: "Can I assign homework and mock tests?",
    a: "Yes — Master Instructor and Top Educator partners assign full mocks, listening drills or reading passages to a group and track completion live.",
  },
  {
    q: "What if a student stops paying?",
    a: "Commission pauses for that student and resumes if they re-subscribe. Nothing is clawed back.",
  },
  {
    q: "Do I need a website or any technical setup?",
    a: "No. You get a ready-to-share link and code you can paste straight into a Telegram channel.",
  },
];

const BUSINESS_FAQ = [
  {
    q: "Seats or revenue share — which should we take?",
    a: "Take wholesale seats if you bundle IELTS practice into your tuition fee, and revenue share if your students pay Imora directly. The calculator above prices both on your real student count.",
  },
  {
    q: "What does it change for our teachers?",
    a: "It removes mock checking and drill tracking from their week. They get class dashboards, leaderboards and one-click assignment instead of a pile of papers.",
  },
  {
    q: "Can we put our own logo on it?",
    a: "Yes. Premier Academy and Enterprise support a co-branded student portal, and Enterprise adds a custom domain and white-label options.",
  },
  {
    q: "Can we pay by official bank invoice?",
    a: "Yes — corporate transfer, invoice or card, with full documentation for your accounting.",
  },
  {
    q: "Can we run several branches on one account?",
    a: "Yes. From Premier Academy up, branch managers and teachers get delegated control over their own cohorts under one organisation.",
  },
  {
    q: "How long does onboarding take?",
    a: "Under 15 minutes to issue your portal link and codes, plus a 20-minute session for your teaching staff and help importing your first students.",
  },
  {
    q: "Is student data private?",
    a: "Yes. Attempts, essays and band trajectories are visible only to the teachers and admins you assign in your own centre.",
  },
];

// ─── Bits ─────────────────────────────────────────────────────────────────────

/**
 * Tween a number toward its target so the payout counts rather than jumps.
 * Restarting on every dial change makes a drag read as one trailing motion
 * instead of a stutter of discrete values; reduced motion lands it in a frame.
 */
function useCountUp(target: number, ms = 320) {
  const [display, setDisplay] = useState(target);
  const displayRef = useRef(target);

  useEffect(() => {
    const from = displayRef.current;
    if (from === target) return;

    const duration = window.matchMedia("(prefers-reduced-motion: reduce)")
      .matches
      ? 0
      : ms;

    let raf = 0;
    const start = performance.now();
    const step = (now: number) => {
      const t = duration > 0 ? Math.min(1, (now - start) / duration) : 1;
      const value = from + (target - from) * (1 - Math.pow(1 - t, 3));
      displayRef.current = value;
      setDisplay(value);
      if (t < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [target, ms]);

  return display;
}

/** One figure in the calculator's readout strip. */
function Stat({
  label,
  value,
  note,
  tinted,
}: {
  label: string;
  value: React.ReactNode;
  note?: React.ReactNode;
  tinted?: boolean;
}) {
  return (
    <div className={cn("px-4 py-3", tinted && "bg-primary/[0.05]")}>
      <p
        className={cn(
          "text-[10.5px] font-black uppercase tracking-[0.12em]",
          tinted ? "text-primary" : "text-muted-foreground",
        )}
      >
        {label}
      </p>
      <div className="mt-1">{value}</div>
      {note && (
        <p className="mt-0.5 text-[11.5px] leading-snug text-muted-foreground">
          {note}
        </p>
      )}
    </div>
  );
}

// ─── Page ─────────────────────────────────────────────────────────────────────

export default function PartnersPage() {
  const router = useRouter();
  const [audience, setAudience] = useState<PartnerAudience>("teachers");
  const [students, setStudents] = useState(TEACHER_DIAL.start);
  const [seats, setSeats] = useState(BUSINESS_DIAL.start);
  const [modalTier, setModalTier] = useState<TeacherTier | null>(null);

  const isTeachers = audience === "teachers";
  const dial = isTeachers ? TEACHER_DIAL : BUSINESS_DIAL;
  const count = isTeachers ? students : seats;
  const setCount = isTeachers ? setStudents : setSeats;

  const activeIndex = isTeachers
    ? teacherTierIndex(students)
    : businessTierIndex(seats);
  const teacherTier: TeacherTier = TEACHER_TIERS[teacherTierIndex(students)];
  const businessTier: BusinessTier = BUSINESS_TIERS[businessTierIndex(seats)];
  const tier = isTeachers ? teacherTier : businessTier;

  /**
   * Commission is paid on what the student actually hands over — so their
   * partner discount comes off the list price before the percentage, both for
   * a teacher's payout and for an academy's revenue share.
   */
  const math = useMemo(() => {
    const netPrice = BASE_MONTHLY_PRICE * (1 - tier.studentDiscountPct / 100);
    const monthly = count * netPrice * (tier.commissionPct / 100);
    const seatCost =
      !isTeachers && businessTier.perSeat != null
        ? businessTier.perSeat * seats
        : null;
    return { netPrice, monthly, yearly: monthly * 12, seatCost };
  }, [tier, count, isTeachers, businessTier, seats]);

  const monthly = useCountUp(math.monthly);
  const yearly = useCountUp(math.yearly);

  const businessCtaUrl = telegramChatUrl(
    undefined,
    businessInquiryTelegramMessage({
      tierName: businessTier.name,
      seats: `${seats}${seats === BUSINESS_DIAL.max ? "+" : ""} seats`,
    }),
  );

  const goBack = () => {
    if (typeof window !== "undefined" && window.history.length > 1) {
      router.back();
      return;
    }
    router.push("/pricing");
  };

  const fill = ((count - dial.min) / (dial.max - dial.min)) * 100;

  return (
    <div className="min-h-dvh bg-background text-foreground">
      <Navbar />

      <main className="relative mx-auto w-full max-w-2xl px-4 pb-16 pt-3 md:px-6 md:pt-5">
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

        {/* ── Hero ──────────────────────────────────────────────────────── */}
        <header className="mb-5 text-center">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-primary/25 bg-primary/[0.08] px-3 py-1 text-[11px] font-black uppercase tracking-[0.1em] text-primary">
            <Sparkle size={12} weight="fill" />
            {isTeachers ? "100% free for teachers" : "Academy partner programme"}
          </span>
          <h1 className="mt-3 text-balance text-[1.7rem] font-black leading-[1.15] tracking-tight sm:text-[2rem]">
            {isTeachers ? (
              <>
                Stop marking mocks.{" "}
                <span className="text-primary">Start earning from them.</span>
              </>
            ) : (
              <>
                One contract.{" "}
                <span className="text-primary">Every branch on it.</span>
              </>
            )}
          </h1>
          <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-muted-foreground">
            {isTeachers
              ? "Your students practise on Imora at a discount, the AI marks everything, and you keep 20–30% of what they pay — every month they stay."
              : "Wholesale seats or revenue share, a dashboard for every class, and the mock-checking off your teachers' desks."}
          </p>
        </header>

        {/* ── Audience toggle ───────────────────────────────────────────── */}
        <div className="mb-5 flex justify-center">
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
                { id: "business", label: "Academies", icon: Buildings },
              ] as const
            ).map(({ id, label, icon: Icon }) => (
              <button
                key={id}
                type="button"
                onClick={() => setAudience(id)}
                aria-pressed={audience === id}
                className={cn(
                  "relative z-10 inline-flex min-w-[120px] cursor-pointer items-center justify-center gap-1.5 rounded-full px-5 py-2 text-sm font-bold transition-colors sm:min-w-[136px]",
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

        {/* ── The calculator ────────────────────────────────────────────── */}
        <section className="overflow-hidden rounded-2xl border-2 border-primary bg-white shadow-[0_10px_28px_-12px_rgba(46,204,113,0.35)]">
          <div className="px-4 pb-3 pt-4 sm:px-5">
            <div className="flex flex-wrap items-end justify-between gap-x-4 gap-y-1">
              <label
                htmlFor="partner-dial"
                className="text-[11px] font-black uppercase tracking-[0.12em] text-muted-foreground"
              >
                {isTeachers ? "I teach" : "We enrol"}
              </label>
              <p className="flex items-baseline gap-1.5">
                <span className="text-[1.6rem] font-black leading-none tracking-tight tabular-nums">
                  {count}
                  {count === dial.max && "+"}
                </span>
                <span className="text-xs font-semibold text-muted-foreground">
                  {isTeachers ? "active students" : "students / seats"}
                </span>
              </p>
            </div>

            <input
              id="partner-dial"
              type="range"
              className="dial mt-1"
              style={{ ["--fill" as string]: `${fill}%` }}
              min={dial.min}
              max={dial.max}
              step={dial.step}
              value={count}
              onChange={(e) => setCount(Number(e.target.value))}
              aria-label={
                isTeachers ? "Active students" : "Students or seats enrolled"
              }
              aria-valuetext={`${count} ${isTeachers ? "students" : "seats"}`}
            />

            {/* Tier boundaries printed on the rail, so the rows below read as
                a consequence of the dial rather than a separate choice. */}
            <div className="relative h-4">
              {dial.marks.map((m) => (
                <span
                  key={m}
                  className="absolute -translate-x-1/2 text-[10.5px] font-semibold tabular-nums text-muted-foreground"
                  style={{
                    left: `${((m - dial.min) / (dial.max - dial.min)) * 100}%`,
                  }}
                >
                  {m}
                </span>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 divide-y divide-border/60 border-t border-border/70 sm:grid-cols-3 sm:divide-x sm:divide-y-0">
            {isTeachers ? (
              <>
                <Stat
                  label="Your level"
                  value={
                    <p className="text-[15px] font-black leading-tight">
                      {teacherTier.name}
                    </p>
                  }
                  note={`${teacherTier.commissionPct}% recurring · free for you`}
                />
                <Stat
                  label="Students pay"
                  value={
                    <p className="text-[15px] font-black leading-tight tabular-nums">
                      {formatCurrency(math.netPrice)}{" "}
                      <span className="text-[11px] font-medium text-muted-foreground">
                        so&apos;m/mo
                      </span>
                    </p>
                  }
                  note={
                    <>
                      <span className="line-through">
                        {formatCurrency(BASE_MONTHLY_PRICE)}
                      </span>{" "}
                      · they save {teacherTier.studentDiscountPct}%
                    </>
                  }
                />
                <Stat
                  label="You earn"
                  tinted
                  value={
                    <p className="text-[1.5rem] font-black leading-none tracking-tight tabular-nums text-foreground">
                      {formatCurrency(monthly)}{" "}
                      <span className="text-[11px] font-medium text-muted-foreground">
                        so&apos;m
                      </span>
                    </p>
                  }
                  note="every month they stay"
                />
              </>
            ) : (
              <>
                <Stat
                  label="Your contract"
                  value={
                    <p className="text-[15px] font-black leading-tight">
                      {businessTier.name}
                    </p>
                  }
                  note={`${businessTier.seatRange} · ${businessTier.commissionPct}% share`}
                />
                <Stat
                  label="Wholesale seats"
                  value={
                    <p className="text-[15px] font-black leading-tight tabular-nums">
                      {math.seatCost != null ? (
                        <>
                          {formatCurrency(math.seatCost)}{" "}
                          <span className="text-[11px] font-medium text-muted-foreground">
                            so&apos;m/mo
                          </span>
                        </>
                      ) : (
                        "By agreement"
                      )}
                    </p>
                  }
                  note={
                    businessTier.perSeat != null
                      ? `${formatCurrency(businessTier.perSeat)} so'm per seat · −${Math.round(
                          (1 - businessTier.perSeat / BASE_MONTHLY_PRICE) * 100,
                        )}%`
                      : "Custom volume licence at this size"
                  }
                />
                <Stat
                  label="Or you earn"
                  tinted
                  value={
                    <p className="text-[1.5rem] font-black leading-none tracking-tight tabular-nums text-foreground">
                      {formatCurrency(monthly)}{" "}
                      <span className="text-[11px] font-medium text-muted-foreground">
                        so&apos;m
                      </span>
                    </p>
                  }
                  note="every month, on revenue share"
                />
              </>
            )}
          </div>

          <div className="border-t border-border/70 bg-secondary/25 px-4 py-3.5 sm:px-5">
            <p className="text-center text-[12.5px] leading-snug text-muted-foreground">
              That is{" "}
              <span className="font-black tabular-nums text-foreground">
                {formatCurrency(yearly)} so&apos;m
              </span>{" "}
              a year
              {isTeachers
                ? " — while you stop marking mocks by hand."
                : " of revenue share, plus the teaching hours you get back."}
            </p>

            {isTeachers ? (
              <button
                type="button"
                onClick={() => setModalTier(teacherTier)}
                className="mt-3 flex w-full cursor-pointer items-center justify-center gap-2 rounded-2xl bg-primary py-3.5 text-[15px] font-black text-white shadow-[0_8px_22px_-6px_rgba(46,204,113,0.45)] transition-all hover:bg-primary-hover active:scale-[0.99]"
              >
                {teacherTier.cta}
                <ArrowRight size={16} weight="bold" />
              </button>
            ) : (
              <a
                href={businessCtaUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="mt-3 flex w-full items-center justify-center gap-2 rounded-2xl bg-primary py-3.5 text-[15px] font-black text-white shadow-[0_8px_22px_-6px_rgba(46,204,113,0.45)] transition-all hover:bg-primary-hover active:scale-[0.99]"
              >
                {businessTier.cta}
                <ArrowRight size={16} weight="bold" />
              </a>
            )}
          </div>
        </section>

        {/* ── Trust line ────────────────────────────────────────────────── */}
        <p className="mt-4 flex flex-wrap items-center justify-center gap-x-3 gap-y-1.5 text-center text-xs text-muted-foreground">
          <span className="inline-flex items-center gap-1.5">
            <ShieldCheck size={14} weight="fill" className="text-primary" />
            {isTeachers ? "Free teacher account" : "Invoice or UzCard billing"}
          </span>
          <span className="text-border">·</span>
          <span>{isTeachers ? "Card payouts on the 1st" : "No setup fee"}</span>
          <span className="text-border">·</span>
          <span>{isTeachers ? "No lock-in" : "Cancel anytime"}</span>
        </p>

        {/* ── The three levels ──────────────────────────────────────────── */}
        <section className="mt-9">
          <h2 className="mb-1 text-[11px] font-black uppercase tracking-[0.12em] text-muted-foreground">
            {isTeachers ? "Your level" : "Your contract"}
          </h2>
          <p className="mb-3 text-[12.5px] leading-snug text-muted-foreground">
            You never have to pick one — the dial lands on yours. The rate rises
            as your {isTeachers ? "student list" : "centre"} grows.
          </p>

          <div className="space-y-2.5">
            {(isTeachers ? TEACHER_TIERS : BUSINESS_TIERS).map((t, i) => {
              const isActive = i === activeIndex;
              const range = isTeachers
                ? (t as TeacherTier).activeStudents
                : (t as BusinessTier).seatRange;

              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setCount(dial.pick[i])}
                  aria-pressed={isActive}
                  className={cn(
                    "flex w-full cursor-pointer items-center gap-3 rounded-2xl bg-white px-4 py-3.5 text-left transition-all sm:px-5",
                    isActive
                      ? "border-2 border-primary shadow-[0_8px_24px_-10px_rgba(46,204,113,0.35)]"
                      : "border border-border/80 hover:border-border",
                  )}
                >
                  <span
                    className={cn(
                      "flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded-full border-2 transition-colors",
                      isActive ? "border-primary bg-primary" : "border-border",
                    )}
                    aria-hidden
                  >
                    {isActive && (
                      <span className="h-1.5 w-1.5 rounded-full bg-white" />
                    )}
                  </span>

                  <span className="min-w-0 flex-1">
                    <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
                      <span className="text-[15px] font-black">{t.name}</span>
                      {t.highlight && (
                        <span className="rounded-full bg-primary px-2 py-0.5 text-[9.5px] font-black uppercase tracking-[0.1em] text-white">
                          Most popular
                        </span>
                      )}
                    </span>
                    <span className="mt-0.5 block text-[11.5px] leading-snug text-muted-foreground">
                      {range} · students save {t.studentDiscountPct}%
                    </span>
                  </span>

                  <span className="shrink-0 text-right">
                    <span className="block text-[17px] font-black leading-tight tabular-nums">
                      {t.commissionPct}%
                    </span>
                    <span className="mt-0.5 block text-[11px] text-muted-foreground">
                      {isTeachers ? "recurring" : "revenue share"}
                    </span>
                  </span>
                </button>
              );
            })}
          </div>

          {/* What the active level unlocks */}
          <div className="mt-3 overflow-hidden rounded-2xl border border-primary/35 bg-primary/[0.05]">
            <div className="flex items-start gap-3 px-4 pt-4 sm:px-5">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-primary/12 text-primary">
                <HandCoins size={19} weight="fill" />
              </span>
              <div className="min-w-0 flex-1">
                <h3 className="text-[15px] font-black">
                  What {tier.name} unlocks
                </h3>
                <p className="mt-0.5 text-[12px] leading-snug text-muted-foreground">
                  {tier.tagline}
                </p>
              </div>
            </div>

            <ul className="mt-3 grid gap-x-5 gap-y-2 px-4 pb-4 sm:grid-cols-2 sm:px-5">
              {tier.features.map((f) => (
                <li key={f} className="flex items-start gap-2">
                  <Check
                    size={13}
                    weight="bold"
                    className="mt-[3px] shrink-0 text-primary"
                  />
                  <span className="text-[12.5px] font-semibold leading-snug">
                    {f}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        </section>

        {/* ── How it works ──────────────────────────────────────────────── */}
        <section className="mt-9">
          <h2 className="mb-3 text-[11px] font-black uppercase tracking-[0.12em] text-muted-foreground">
            How it works
          </h2>
          <ol className="space-y-2.5">
            {(isTeachers ? STEPS.teachers : STEPS.business).map((s, i) => (
              <li
                key={s.title}
                className="flex items-start gap-3 rounded-2xl border border-border/80 bg-white px-4 py-3.5 shadow-[0_1px_2px_rgba(15,23,42,0.04)] sm:px-5"
              >
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-[13px] font-black text-primary">
                  {i + 1}
                </span>
                <div className="min-w-0">
                  <p className="text-[14px] font-black leading-tight">
                    {s.title}
                  </p>
                  <p className="mt-1 text-[12.5px] leading-snug text-muted-foreground">
                    {s.body}
                  </p>
                </div>
              </li>
            ))}
          </ol>
        </section>

        {/* ── FAQ ───────────────────────────────────────────────────────── */}
        <section id="faq" className="mt-9">
          <h2 className="mb-3 text-[11px] font-black uppercase tracking-[0.12em] text-muted-foreground">
            Questions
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

        <p className="mt-8 flex flex-wrap items-center justify-center gap-x-2 gap-y-1 text-center text-xs text-muted-foreground">
          <UsersThree size={14} weight="fill" className="text-primary" />
          {isTeachers ? "Running a learning centre?" : "Teaching on your own?"}{" "}
          <button
            type="button"
            onClick={() => setAudience(isTeachers ? "business" : "teachers")}
            className="cursor-pointer font-semibold text-foreground underline underline-offset-2 transition-colors hover:text-primary"
          >
            {isTeachers ? "See academy contracts" : "See teacher rates"}
          </button>
          <span className="text-border">·</span>
          <Link
            href="/pricing"
            className="font-semibold text-foreground underline underline-offset-2 transition-colors hover:text-primary"
          >
            Student pricing
          </Link>
        </p>
      </main>

      {modalTier && (
        <TeacherPartnerModal
          tier={modalTier}
          onClose={() => setModalTier(null)}
        />
      )}
    </div>
  );
}
