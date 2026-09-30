"use client";

import { useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ArrowRight, CheckCircle, Clock } from "@phosphor-icons/react";
import { ProPaywall } from "@/components/ProPaywall";
import { usePro } from "@/hooks/usePro";
import { pricingHref } from "@/lib/pro/return-path";
import {
  admissionStrategyTelegramMessage,
  telegramChatUrl,
} from "@/lib/telegram";
import { cn } from "@/lib/utils";

/**
 * Admission → 1-on-1 Strategy, one screen: what you leave the call with, when
 * you want it, one button.
 *
 * It used to be a four-step onboarding rail (How it works / What you get / Who
 * you'll meet / Pick your slot) inside a fanned-sheet card with a watermark.
 * Three of those steps were the same promise said three ways, and the fourth
 * was the only one a reader came for, so the screen now leads with the
 * outcomes and ends on the slot. Reading is free; booking is the Pro half, so
 * a viewer who isn't Pro sees the shared `ProPaywall` where the slot picker
 * would be.
 */

const OUTCOMES = [
  {
    title: "A shortlist that fits you",
    body: "Universities matched to your band, budget and field — not a generic top-10.",
  },
  {
    title: "A plan with real dates",
    body: "What to submit, and by when, from now until you apply.",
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

  const [dayIso, setDayIso] = useState("");
  const [time, setTime] = useState("");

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
    <div className="rounded-2xl border border-border bg-card p-6 sm:p-9">
      <ul className="grid gap-6 sm:grid-cols-3">
        {OUTCOMES.map((item) => (
          <li key={item.title} className="flex gap-3">
            <CheckCircle
              size={17}
              weight="fill"
              className="mt-0.5 shrink-0 text-primary"
              aria-hidden
            />
            <div className="min-w-0">
              <p className="text-[14px] font-black leading-tight tracking-tight text-foreground">
                {item.title}
              </p>
              <p className="mt-1 text-[13px] leading-relaxed text-muted-foreground">
                {item.body}
              </p>
            </div>
          </li>
        ))}
      </ul>

      <div className="mt-8 border-t border-border pt-7">
        {proLoading ? (
          <div aria-hidden className="space-y-2">
            <div className="h-[54px] rounded-xl border border-border bg-surface/40" />
            <div className="h-[42px] w-2/3 rounded-xl border border-border bg-surface/40" />
          </div>
        ) : locked ? (
          <ProPaywall
            variant="inline"
            title="Booking a consultant comes with Pro"
            description="The 1-on-1 call and your own consultant on Telegram come with every Pro plan."
            freeHint="Admission Center: included with Pro"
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

            <div className="mt-2 grid max-w-md grid-cols-3 gap-2">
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
          </>
        )}
      </div>

      <div className="mt-8 flex flex-wrap items-center justify-between gap-3">
        <span className="inline-flex items-center gap-1.5 font-mono text-[11px] font-semibold text-muted-foreground/70">
          <Clock size={12} aria-hidden />
          30-min call · exact time confirmed on Telegram
        </span>

        {locked ? (
          /* The paywall card above owns the single Unlock CTA — a second
             button here would just duplicate it. */
          <Link
            href={pricingUrl}
            className="flex items-center gap-1.5 rounded-lg px-2.5 py-2.5 text-sm font-bold text-muted-foreground transition-colors hover:text-foreground"
          >
            See plans
            <ArrowRight size={15} aria-hidden />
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
            <ArrowRight size={16} aria-hidden />
          </a>
        )}
      </div>
    </div>
  );
}
