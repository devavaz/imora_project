"use client";

import { useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  ArrowLeft,
  ArrowRight,
  BadgeCheck,
  Check,
  CheckCircle2,
  Clock,
  Lock,
  MessageCircle,
  ShieldCheck,
} from "lucide-react";
import { ProPaywall } from "@/components/ProPaywall";
import { usePro } from "@/hooks/usePro";
import { pricingHref } from "@/lib/pro/return-path";
import {
  admissionStrategyTelegramMessage,
  telegramChatUrl,
} from "@/lib/telegram";
import { cn } from "@/lib/utils";

/**
 * Admission → 1-on-1 Strategy, built as an onboarding flow that lives on the
 * page rather than in a modal: a persistent step rail on the left, one idea at
 * a time on the right, ending on the booking step so the last screen is the
 * action. Type scale and weights follow `OnboardingModal` so the two read as
 * the same product.
 *
 * Anyone can read the first three steps — that's the pitch. Booking a
 * consultant is the Pro half, so the last step swaps the picker for the shared
 * `ProPaywall` when the viewer isn't Pro.
 *
 * ── The skin it wears, and the card it no longer matches ───────────────────
 * The fanned sheets behind the surface, the large faint icon watermark, the
 * accent ring, the accent check marks and the dashed-circle mentor slot were
 * shared with `package-course-card.tsx`, which the destination posters
 * (`destination-card.tsx`) replaced — so this panel is now the only thing
 * wearing that treatment. That is not automatically wrong: this is a *pitch*
 * for a person's time, not one of thirty comparable destinations, and a page
 * built on the assumption that everything must match is how the packages grid
 * came to be twenty-nine pictures of the same object. But if it is ever
 * restyled, nothing else has a stake in these values any more.
 *
 * The rotations never transferred verbatim in any case. A card is ~320px wide
 * and can afford 3–5°; this panel is the width of the page, where the same
 * angle would throw the corners tens of pixels off the grid, so the leaves sit
 * at well under a degree.
 */

/** Shared with the package cards — the 1-on-1 wears the brand green. */
const ACCENT = "#6db802";

const STEPS = [
  "How it works",
  "What you get",
  "Who you'll meet",
  "Pick your slot",
];

/** Topics a consultant actually takes on — a marked list, not chips. */
const HELPS_WITH = [
  "Choosing universities and programs",
  "Essays, SOP and personal statements",
  "Scholarships and funding options",
  "Visa documents and interview prep",
];

const OUTCOMES = [
  {
    title: "A shortlist that fits you",
    body: "Universities matched to your band, budget and field — not a generic top-10.",
  },
  {
    title: "A plan with real dates",
    body: "Written down: what to submit, and by when, from now until you apply.",
  },
  {
    title: "An answer to what's stuck",
    body: "The question you keep putting off — asked and answered on the call.",
  },
];

const TIME_OPTIONS = ["Morning", "Afternoon", "Evening"] as const;

type Day = { label: string; sub: string; iso: string };

function nextDays(count: number): Day[] {
  const out: Day[] = [];
  const today = new Date();
  for (let i = 0; i < count; i++) {
    const d = new Date(today);
    d.setDate(d.getDate() + i);
    out.push({
      label:
        i === 0
          ? "Today"
          : i === 1
            ? "Tomorrow"
            : d.toLocaleDateString("en-US", { weekday: "short" }),
      sub: d.toLocaleDateString("en-US", { month: "short", day: "numeric" }),
      iso: d.toISOString().slice(0, 10),
    });
  }
  return out;
}

/* Days depend on "now" and the local timezone, so they can't be server
   rendered without a hydration mismatch — `null` is the server snapshot. */
let cachedDays: Day[] | null = null;
const getDays = (): Day[] => (cachedDays ??= nextDays(4));
const getNoDays = () => null;
const subscribeNever = () => () => {};

export function StrategyPanel() {
  const days = useSyncExternalStore(subscribeNever, getDays, getNoDays);
  const { hasAdmission, loading: proLoading } = usePro();
  const pathname = usePathname();
  const pricingUrl = pricingHref(pathname || "/admission");

  const [step, setStep] = useState(0);
  const [dayIso, setDayIso] = useState("");
  const [time, setTime] = useState("");

  const isLast = step === STEPS.length - 1;
  const chosenDay = days?.find((d) => d.iso === dayIso);
  const dateLabel = chosenDay ? `${chosenDay.label}, ${chosenDay.sub}` : "";

  // Only show the lock once we actually know — never flash a paywall.
  const locked = !proLoading && !hasAdmission;

  const bookUrl = telegramChatUrl(
    undefined,
    admissionStrategyTelegramMessage({
      dateLabel: dateLabel || "Not sure yet",
      timeLabel: time,
    }),
  );

  return (
    <div className="relative pt-2">
      {/* Bundled sheets behind the panel — same idea as the package cards, at
          panel scale (see the header note on why the angles are so much
          smaller). Inset from the top by the wrapper's own pt-2. */}
      <span
        aria-hidden
        className="absolute inset-x-0 bottom-0 top-2 rounded-2xl border border-border/60 bg-card [transform:rotate(-0.25deg)_translate(9px,10px)]"
      />
      <span
        aria-hidden
        className="absolute inset-x-0 bottom-0 top-2 rounded-2xl border [transform:rotate(0.2deg)_translate(-9px,7px)]"
        style={{
          backgroundColor: `color-mix(in oklab, ${ACCENT} 6%, var(--color-card))`,
          borderColor: `color-mix(in oklab, ${ACCENT} 18%, var(--color-border))`,
        }}
      />

      <div
        className="relative overflow-hidden rounded-2xl border border-transparent bg-card"
        style={{ boxShadow: `0 0 0 1.5px ${ACCENT}, 0 1px 2px rgb(0 0 0 / 0.06)` }}
      >
        {/* Watermark — the tab's own icon as a large tonal mark, the same
            treatment the package cards give their skill icon. Before the
            content in DOM order so it stays under the text without z-index. */}
        <MessageCircle
          size={250}
          strokeWidth={1.1}
          className="pointer-events-none absolute -bottom-12 -right-10 opacity-[0.09]"
          style={{ color: ACCENT }}
          aria-hidden
        />

        <div className="relative grid lg:grid-cols-[248px_1fr]">
          {/* ── Step rail ─────────────────────────────────────────────── */}
          <div className="border-b border-border bg-surface/50 p-6 lg:border-b-0 lg:border-r lg:p-7">
            {/* The chip that used to head this rail said "1-on-1 Strategy",
                which was this pane's only name while it was a tab on a page
                titled "Admission". It has its own route and its own page
                header now, so the chip was the third copy of the same words
                on one screen — after the rail row and the page title. */}

            {/* Desktop: full vertical rail. */}
            <ol className="relative hidden lg:block">
              {STEPS.map((label, i) => {
                const done = i < step;
                const current = i === step;
                const showLock = locked && i === STEPS.length - 1;
                return (
                  <li key={label} className="relative flex gap-3 pb-6 last:pb-0">
                    {i < STEPS.length - 1 && (
                      <span
                        aria-hidden
                        className={cn(
                          "absolute bottom-1 left-[11px] top-6 w-px",
                          done ? "bg-primary/40" : "bg-border",
                        )}
                      />
                    )}
                    <button
                      onClick={() => setStep(i)}
                      className="flex flex-1 items-start gap-3 text-left"
                    >
                      <span
                        className={cn(
                          "relative z-10 flex size-[23px] shrink-0 items-center justify-center rounded-full border text-[10px] font-black tabular-nums transition-colors",
                          done
                            ? "border-primary bg-primary text-white"
                            : current
                              ? "border-primary bg-card text-primary shadow-[0_0_0_3px_rgba(109,184,2,0.12)]"
                              : "border-border bg-card text-muted-foreground",
                        )}
                      >
                        {done ? <Check size={11} strokeWidth={3.5} /> : i + 1}
                      </span>
                      <span
                        className={cn(
                          "flex items-center gap-1.5 pt-0.5 text-[13px] leading-tight tracking-tight transition-colors",
                          current
                            ? "font-black text-foreground"
                            : done
                              ? "font-semibold text-foreground/70"
                              : "font-semibold text-muted-foreground",
                        )}
                      >
                        {label}
                        {showLock && (
                          <Lock
                            size={11}
                            strokeWidth={2.75}
                            className="text-amber-500"
                            aria-label="Pro only"
                          />
                        )}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ol>

            {/* Mobile: compact progress bar. Was `mt-5`, clearing the chip
                that headed this rail; it is the first thing in the pane now. */}
            <div className="lg:hidden">
              <div className="flex gap-1.5">
                {STEPS.map((label, i) => (
                  <span
                    key={label}
                    className="h-1 flex-1 overflow-hidden rounded-full bg-border/70"
                  >
                    <span
                      className="block h-full rounded-full bg-primary transition-all duration-500"
                      style={{ width: i <= step ? "100%" : "0%" }}
                    />
                  </span>
                ))}
              </div>
              <p className="mt-2.5 flex items-center gap-1.5 text-[12px] font-black tracking-tight text-foreground">
                Step {step + 1} of {STEPS.length} · {STEPS[step]}
                {locked && isLast && (
                  <Lock size={11} strokeWidth={2.75} className="text-amber-500" aria-label="Pro only" />
                )}
              </p>
            </div>

            <p className="mt-6 hidden items-center gap-1.5 text-[11.5px] font-semibold text-muted-foreground lg:flex">
              <ShieldCheck size={13} strokeWidth={2.25} className="text-primary" aria-hidden />
              Free with 6-month Pro
            </p>
          </div>

          {/* ── Step body ─────────────────────────────────────────────── */}
          <div className="flex flex-col p-6 sm:p-9">
            <div key={step} className="flex-1 animate-[onb-step-in_0.28s_ease-out]">
              {step === 0 && (
                <StepHead
                  eyebrow="How it works"
                  title="A consultant, not another course."
                  subtitle="Courses hand you the same material as everyone else. This is one person who reads your situation and answers for it — which university actually fits your band, whether your essay is working, what to do about the deadline you're worried about."
                >
                  <p className="mb-3 text-[13.5px] leading-relaxed text-muted-foreground">
                    You book a call below, talk it through, and keep the line
                    open on Telegram afterwards. They can help you with:
                  </p>
                  {/* Accent check marks, exactly as the package cards mark
                      their highlights — the two lists are the same promise. */}
                  <ul className="space-y-2.5">
                    {HELPS_WITH.map((t) => (
                      <li key={t} className="flex items-start gap-2.5">
                        <CheckCircle2
                          size={15}
                          strokeWidth={2.5}
                          className="mt-[3px] shrink-0"
                          style={{ color: ACCENT }}
                          aria-hidden
                        />
                        <span className="text-[13.5px] leading-snug text-foreground">
                          {t}
                        </span>
                      </li>
                    ))}
                  </ul>
                </StepHead>
              )}

              {step === 1 && (
                <StepHead
                  eyebrow="What you get"
                  title="What you leave the call with"
                  subtitle="One call. Three concrete things in hand."
                >
                  <ul className="space-y-4">
                    {OUTCOMES.map((item) => (
                      <li key={item.title} className="flex gap-3">
                        <CheckCircle2
                          size={17}
                          strokeWidth={2.5}
                          className="mt-0.5 shrink-0"
                          style={{ color: ACCENT }}
                          aria-hidden
                        />
                        <div className="min-w-0">
                          <p className="text-[14px] font-black leading-tight tracking-tight text-foreground">
                            {item.title}
                          </p>
                          <p className="mt-1 max-w-md text-[13px] leading-relaxed text-muted-foreground">
                            {item.body}
                          </p>
                        </div>
                      </li>
                    ))}
                  </ul>
                </StepHead>
              )}

              {step === 2 && (
                <StepHead
                  eyebrow="Who you'll meet"
                  title="The person on the other end"
                  subtitle="You're matched with one consultant and stay with them — not a support queue where you re-explain yourself every time."
                >
                  {/* Mentor slot — the package cards' dashed-circle placeholder,
                      at the larger size this panel has room for. It stays a
                      placeholder until real consultant profiles are wired up. */}
                  <div className="flex items-start gap-4 rounded-xl border border-border bg-surface/50 p-4">
                    <span className="relative shrink-0">
                      <span
                        className="flex size-11 items-center justify-center rounded-full border border-dashed"
                        style={{
                          borderColor: `color-mix(in oklab, ${ACCENT} 45%, var(--color-border))`,
                          backgroundColor: `color-mix(in oklab, ${ACCENT} 8%, transparent)`,
                          color: ACCENT,
                        }}
                      >
                        <BadgeCheck size={20} strokeWidth={2.25} aria-hidden />
                      </span>
                      <span
                        aria-hidden
                        className="absolute -bottom-0.5 -right-0.5 size-3 rounded-full border-2 border-card"
                        style={{ backgroundColor: ACCENT }}
                      />
                    </span>
                    <div className="min-w-0">
                      <p className="text-[13.5px] font-black leading-tight text-foreground">
                        Your admission consultant
                      </p>
                      <p className="mt-1.5 text-[13px] leading-relaxed text-muted-foreground">
                        A real person who has placed students abroad. Assigned
                        when you book, and reachable on Telegram after the call.
                      </p>
                    </div>
                  </div>
                </StepHead>
              )}

              {step === 3 && (
                <StepHead
                  eyebrow="Pick your slot"
                  title="When suits you?"
                  subtitle="Pick roughly when — we'll confirm the exact time on Telegram."
                >
                  {proLoading ? (
                    <div aria-hidden className="space-y-2">
                      <div className="h-[54px] rounded-xl border border-border bg-surface/40" />
                      <div className="h-[42px] w-2/3 rounded-xl border border-border bg-surface/40" />
                    </div>
                  ) : locked ? (
                    <ProPaywall
                      variant="inline"
                      title="Booking a consultant is a 6-month exclusive"
                      description="Everything above is free to read. The 1-on-1 call and your own consultant on Telegram come with the 6-month plan."
                      freeHint="Admission Center: 6-month Pro exclusive"
                    />
                  ) : (
                    <>
                      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                        {days === null
                          ? Array.from({ length: 4 }).map((_, i) => (
                              <span
                                key={i}
                                aria-hidden
                                className="h-[54px] rounded-xl border border-border bg-surface/40"
                              />
                            ))
                          : days.map((d) => {
                              const on = d.iso === dayIso;
                              return (
                                <button
                                  key={d.iso}
                                  onClick={() => setDayIso(on ? "" : d.iso)}
                                  aria-pressed={on}
                                  className={cn(
                                    "rounded-xl border px-3 py-2.5 text-left transition-all",
                                    on
                                      ? "border-primary bg-primary/8 shadow-[0_0_0_3px_rgba(109,184,2,0.10)]"
                                      : "border-border bg-card hover:border-primary/40",
                                  )}
                                >
                                  <span
                                    className={cn(
                                      "block text-[13px] font-black leading-tight tracking-tight",
                                      on ? "text-primary" : "text-foreground",
                                    )}
                                  >
                                    {d.label}
                                  </span>
                                  <span className="mt-0.5 block text-[11.5px] font-medium tabular-nums text-muted-foreground">
                                    {d.sub}
                                  </span>
                                </button>
                              );
                            })}
                      </div>

                      <p className="mb-2.5 mt-5 text-[11px] font-black uppercase tracking-[0.12em] text-muted-foreground">
                        Time of day
                      </p>
                      <div className="grid max-w-md grid-cols-3 gap-2">
                        {TIME_OPTIONS.map((t) => {
                          const on = t === time;
                          return (
                            <button
                              key={t}
                              onClick={() => setTime(on ? "" : t)}
                              aria-pressed={on}
                              className={cn(
                                "rounded-xl border px-2 py-2.5 text-center text-[12.5px] font-bold transition-all",
                                on
                                  ? "border-primary bg-primary/8 text-primary shadow-[0_0_0_3px_rgba(109,184,2,0.10)]"
                                  : "border-border bg-card text-foreground hover:border-primary/40",
                              )}
                            >
                              {t}
                            </button>
                          );
                        })}
                      </div>

                      <p className="mt-5 text-[13px] leading-relaxed text-muted-foreground">
                        {dateLabel || time ? (
                          <>
                            You&apos;re asking for{" "}
                            <span className="font-black text-foreground">
                              {dateLabel || "any day"}
                            </span>
                            {time ? (
                              <>
                                {" "}
                                ·{" "}
                                <span className="font-black text-foreground">
                                  {time.toLowerCase()}
                                </span>
                              </>
                            ) : null}
                            . We&apos;ll confirm on Telegram.
                          </>
                        ) : (
                          "No slot picked yet — that's fine, we'll find one together."
                        )}
                      </p>
                    </>
                  )}
                </StepHead>
              )}
            </div>

            {/* Footer controls */}
            <div className="mt-8 flex items-center justify-between gap-3 border-t border-border pt-5">
              {step > 0 ? (
                <button
                  onClick={() => setStep((s) => s - 1)}
                  className="flex items-center gap-1.5 rounded-lg px-2.5 py-2.5 text-sm font-bold text-muted-foreground transition-colors hover:text-foreground"
                >
                  <ArrowLeft size={15} strokeWidth={2.5} aria-hidden />
                  Back
                </button>
              ) : (
                /* Same mono meta line the package cards run under their
                   highlights, so both tabs state their time cost the same way. */
                <span className="inline-flex items-center gap-1.5 font-mono text-[11px] font-semibold text-muted-foreground/70">
                  <Clock size={12} aria-hidden />
                  30-min call · takes a minute to book
                </span>
              )}

              {!isLast ? (
                <button
                  onClick={() => setStep((s) => s + 1)}
                  className="btn-solid inline-flex items-center gap-2 px-5 text-sm font-bold"
                >
                  Continue
                  <ArrowRight size={16} strokeWidth={2.5} aria-hidden />
                </button>
              ) : locked ? (
                /* The paywall card above owns the single Unlock CTA — a second
                   button here would just duplicate it. */
                <Link
                  href={pricingUrl}
                  className="flex items-center gap-1.5 rounded-lg px-2.5 py-2.5 text-sm font-bold text-muted-foreground transition-colors hover:text-foreground"
                >
                  See plans
                  <ArrowRight size={15} strokeWidth={2.5} aria-hidden />
                </Link>
              ) : (
                <a
                  href={bookUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={cn(
                    "btn-solid inline-flex items-center gap-2 px-5 text-sm font-bold",
                    proLoading && "pointer-events-none opacity-60",
                  )}
                >
                  Message on Telegram
                  <ArrowRight size={16} strokeWidth={2.5} aria-hidden />
                </a>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function StepHead({
  eyebrow,
  title,
  subtitle,
  children,
}: {
  eyebrow: string;
  title: string;
  subtitle: string;
  children: React.ReactNode;
}) {
  return (
    <div>
      <p className="text-[11px] font-black uppercase tracking-[0.16em] text-primary">
        {eyebrow}
      </p>
      <h2 className="mt-1.5 text-xl font-black tracking-tight text-foreground sm:text-[1.4rem]">
        {title}
      </h2>
      {/* Two lines' worth, so a one-line subtitle doesn't shift the panel. */}
      <p className="mt-2 min-h-[44px] max-w-lg text-[13.5px] leading-relaxed text-muted-foreground">
        {subtitle}
      </p>
      {/* Reserve height so the panel doesn't jump between steps. */}
      <div className="mt-6 min-h-[186px]">{children}</div>
    </div>
  );
}
