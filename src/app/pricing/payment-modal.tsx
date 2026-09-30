"use client";

import { useEffect, useId, useState } from "react";
import {
  ArrowLeft,
  Check,
  CircleNotch,
  Copy,
  CreditCard,
  PaperPlaneTilt,
  ShieldCheck,
  X,
} from "@phosphor-icons/react";

import { useAuth } from "@/context/AuthContext";
import { type ModalPlan, calculatePlanMetrics, planDiscount } from "./config";
import {
  TELEGRAM_SUPPORT_HANDLE,
  proPaymentTelegramMessage,
  telegramChatUrl,
} from "@/lib/telegram";
import type { AppliedReferral } from "./referral-code-box";
import { track } from "@/lib/analytics/client";

interface Props {
  plan: ModalPlan;
  onClose: () => void;
  /** Active teacher referral for discounted UzCard amount + message. */
  referral?: AppliedReferral | null;
}

const PLAN_LABEL: Record<ModalPlan, { title: string; blurb: string }> = {
  "1month": { title: "1 month Pro", blurb: "Full access · 30 days" },
  "3month": { title: "3 months Pro", blurb: "Full access · priority support" },
  "6month": { title: "6 months Pro", blurb: "Full access · 180 days" },
  "12month": { title: "1 year Pro", blurb: "Best value · 365 days" },
};

/** Prefer env overrides in production if the card ever changes. */
const UZCARD_NUMBER =
  (typeof process !== "undefined" && process.env.NEXT_PUBLIC_UZCARD_NUMBER) ||
  "5614 6835 1021 6450";
const UZCARD_NAME =
  (typeof process !== "undefined" && process.env.NEXT_PUBLIC_UZCARD_NAME) ||
  "SOBIRJONOV AVAZBEK";

/**
 * Card checkout (LemonSqueezy) is off: every payment is a manual P2P transfer
 * for now. The row stays visible as "Coming soon" so the option reads as
 * planned rather than missing. Flip to true to switch it back on.
 */
const CARD_CHECKOUT_ENABLED = false;

type Step = "methods" | "uzcard";

export function PaymentModal({ plan, onClose, referral = null }: Props) {
  const titleId = useId();
  const { user } = useAuth();
  const [step, setStep] = useState<Step>("methods");
  const [copied, setCopied] = useState<"card" | "name" | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const p = PLAN_LABEL[plan];
  // Sale vs teacher code — one effective discount, never both.
  const discount = planDiscount(referral?.discountPct);
  const onSale = discount.source === "sale" && discount.pct > 0;
  const metrics = calculatePlanMetrics(plan, discount.pct);
  const catalogMetrics = calculatePlanMetrics(plan, 0);
  const uzAmount = `${metrics.formattedPrice} so'm`;
  const usdAmount = `~$${metrics.usdAmount}`;
  // Google / email sign-in → Firebase User.email. Telegram login → usually null.
  const userEmail = user?.email?.trim() || null;

  /** Opens @imorasupport with a ready-to-send receipt message (Telegram ?text=). */
  const telegramReceiptUrl = telegramChatUrl(
    undefined,
    proPaymentTelegramMessage({
      planTitle: p.title,
      amount: uzAmount,
      email: userEmail,
      promoCode: discount.source === "referral" ? referral?.code : null,
      // Tells ops why the transfer is under list price.
      discountNote: onSale
        ? `${discount.saleLabel ?? "Sale"} −${discount.pct}%`
        : null,
    }),
  );

  // Opening the modal is the checkout step; picking a method is the next one.
  // Both are needed: the gap between them is people who reached the payment
  // screen and could not see a way to pay they were willing to use.
  useEffect(() => {
    track("checkout_started", {
      plan,
      amount_som: metrics.totalPrice,
      discount_pct: discount.pct,
      discount_source: discount.source,
    });
    // Plan-scoped: reopening the modal on another plan is another checkout.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [plan]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        if (step === "uzcard") setStep("methods");
        else onClose();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [step, onClose]);

  async function copyText(text: string, kind: "card" | "name") {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(kind);
      setTimeout(() => setCopied(null), 2000);
    } catch {
      /* ignore */
    }
  }

  async function handleLemonSqueezy() {
    track("checkout_method_selected", { plan, method: "card" });
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/payments/create-order", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ plan }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Checkout failed. Try again.");
      window.location.href = data.url;
    } catch (e) {
      setError(e instanceof Error ? e.message : "Something went wrong");
      setLoading(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-[80] flex items-end justify-center sm:items-center p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
    >
      <button
        type="button"
        className="absolute inset-0 bg-slate-900/45 backdrop-blur-[2px] animate-in fade-in duration-150"
        aria-label="Close"
        onClick={onClose}
      />

      <div
        className="relative z-10 w-full max-w-[420px] rounded-t-2xl sm:rounded-2xl bg-white shadow-[0_24px_64px_rgba(0,0,0,0.18)] border border-slate-200/80 animate-in fade-in zoom-in-95 slide-in-from-bottom-4 sm:slide-in-from-bottom-0 duration-200"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-start gap-3 px-5 pt-5 pb-4 border-b border-slate-100">
          {step === "uzcard" ? (
            <button
              type="button"
              onClick={() => setStep("methods")}
              className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-slate-500 hover:bg-slate-100 hover:text-slate-900 transition-colors"
              aria-label="Back"
            >
              <ArrowLeft size={16} weight="bold" />
            </button>
          ) : (
            <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary">
              <ShieldCheck size={16} weight="fill" />
            </div>
          )}
          <div className="min-w-0 flex-1">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              {step === "methods" ? "Checkout" : "UzCard / Humo"}
            </p>
            <h2 id={titleId} className="text-lg font-black tracking-tight text-slate-900">
              {step === "methods" ? p.title : "Transfer payment"}
            </h2>
            {step === "methods" && (
              <p className="mt-0.5 text-sm text-slate-500">{p.blurb}</p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-slate-400 hover:bg-slate-100 hover:text-slate-700 transition-colors"
            aria-label="Close"
          >
            <X size={16} weight="bold" />
          </button>
        </div>

        <div className="px-5 py-5">
          {/* Plan price chip */}
          <div className="mb-4 flex items-center justify-between rounded-xl bg-slate-50 border border-slate-100 px-3.5 py-2.5">
            <span className="text-sm font-medium text-slate-600">Total</span>
            <div className="text-right">
              <p className="text-base font-black tabular-nums text-slate-900">{uzAmount}</p>
              {metrics.offListPct > 0 ? (
                // Anchored on the list price so the modal repeats the offer the
                // page promised, with any teacher code folded into one number.
                <p className="text-[11px] text-primary font-semibold">
                  {metrics.discountAmount > 0
                    ? `${onSale ? (discount.saleLabel ?? "Sale") : referral?.code} · `
                    : ""}
                  −{metrics.offListPct}% (was {metrics.formattedListPrice})
                </p>
              ) : (
                <p className="text-[11px] text-slate-400">{usdAmount} USD</p>
              )}
            </div>
          </div>

          {error && (
            <div className="mb-4 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-700">
              {error}
            </div>
          )}

          {step === "methods" && (
            <div className="space-y-2.5">
              {/* Local transfer */}
              <button
                type="button"
                onClick={() => {
                  track("checkout_method_selected", { plan, method: "uzcard" });
                  setError(null);
                  setStep("uzcard");
                }}
                className="group flex w-full items-center gap-3.5 rounded-xl border border-slate-200 bg-white px-4 py-3.5 text-left transition-all hover:border-primary/40 hover:bg-primary/[0.03] active:scale-[0.99]"
              >
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
                  <CreditCard size={20} weight="fill" />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-bold text-slate-900">Pay with UzCard</p>
                  <p className="text-xs text-slate-500 mt-0.5">Humo · UzCard · ~5 min activation</p>
                </div>
                <span className="text-xs font-bold text-primary opacity-0 group-hover:opacity-100 transition-opacity">
                  Next
                </span>
              </button>

              {/* International */}
              {CARD_CHECKOUT_ENABLED ? (
                <button
                  type="button"
                  onClick={handleLemonSqueezy}
                  disabled={loading}
                  className="group flex w-full items-center gap-3.5 rounded-xl border border-slate-200 bg-white px-4 py-3.5 text-left transition-all hover:border-slate-300 hover:bg-slate-50 active:scale-[0.99] disabled:opacity-60"
                >
                  <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-slate-600">
                    {loading ? (
                      <CircleNotch size={20} className="animate-spin" />
                    ) : (
                      <CreditCard size={20} weight="bold" />
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-bold text-slate-900">
                      {loading ? "Opening checkout…" : "International card"}
                    </p>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Visa · Mastercard · instant
                      {metrics.discountAmount > 0
                        ? onSale
                          ? " · sale price via UzCard (card is full list price)"
                          : " · teacher price via UzCard (card is full list price)"
                        : ""}
                    </p>
                  </div>
                  {!loading && (
                    <span className="text-xs font-semibold text-slate-400">
                      ~${catalogMetrics.usdAmount}
                    </span>
                  )}
                </button>
              ) : (
                <div
                  aria-disabled="true"
                  className="flex w-full cursor-not-allowed items-center gap-3.5 rounded-xl border border-dashed border-slate-200 bg-slate-50/60 px-4 py-3.5 text-left"
                >
                  <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-slate-400">
                    <CreditCard size={20} weight="bold" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-bold text-slate-400">International card</p>
                    <p className="text-xs text-slate-400 mt-0.5">Visa · Mastercard</p>
                  </div>
                  <span className="shrink-0 rounded-full bg-slate-200/70 px-2.5 py-1 text-[11px] font-semibold text-slate-500">
                    Coming soon
                  </span>
                </div>
              )}
            </div>
          )}

          {step === "uzcard" && (
            <div className="space-y-4">
              <p className="text-sm text-slate-600 leading-snug">
                Transfer exactly{" "}
                <strong className="text-slate-900">{uzAmount}</strong> to:
              </p>

              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 space-y-3">
                <div>
                  <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1">
                    Card number
                  </p>
                  <div className="flex items-center justify-between gap-2">
                    <code className="font-mono text-[15px] font-bold tracking-wider text-slate-900">
                      {UZCARD_NUMBER}
                    </code>
                    <button
                      type="button"
                      onClick={() => copyText(UZCARD_NUMBER.replace(/\s/g, ""), "card")}
                      className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-white border border-slate-200 px-2.5 py-1.5 text-xs font-bold text-slate-700 hover:border-primary/40 hover:text-primary transition-colors"
                    >
                      {copied === "card" ? (
                        <>
                          <Check size={14} weight="bold" className="text-primary" />
                          Copied
                        </>
                      ) : (
                        <>
                          <Copy size={14} weight="bold" />
                          Copy
                        </>
                      )}
                    </button>
                  </div>
                </div>
                <div className="border-t border-slate-200/80 pt-3">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1">
                    Cardholder name
                  </p>
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-sm font-bold tracking-wide text-slate-900">
                      {UZCARD_NAME}
                    </p>
                    <button
                      type="button"
                      onClick={() => copyText(UZCARD_NAME, "name")}
                      className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-white border border-slate-200 px-2.5 py-1.5 text-xs font-bold text-slate-700 hover:border-primary/40 hover:text-primary transition-colors"
                    >
                      {copied === "name" ? (
                        <>
                          <Check size={14} weight="bold" className="text-primary" />
                          Copied
                        </>
                      ) : (
                        <>
                          <Copy size={14} weight="bold" />
                          Copy
                        </>
                      )}
                    </button>
                  </div>
                </div>
              </div>

              <ol className="space-y-2.5 text-sm text-slate-600">
                <li className="flex gap-3">
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-primary/10 text-[11px] font-black text-primary">
                    1
                  </span>
                  <span className="pt-0.5 leading-snug">Send the transfer (exact amount)</span>
                </li>
                <li className="flex gap-3">
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-primary/10 text-[11px] font-black text-primary">
                    2
                  </span>
                  <span className="pt-0.5 leading-snug">Screenshot the receipt</span>
                </li>
                <li className="flex gap-3">
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-primary/10 text-[11px] font-black text-primary">
                    3
                  </span>
                  <span className="pt-0.5 leading-snug">
                    Tap below — Telegram opens with a ready message to{" "}
                    <strong className="text-slate-900">{TELEGRAM_SUPPORT_HANDLE}</strong>. Attach
                    the screenshot and send.
                  </span>
                </li>
              </ol>

              <a
                href={telegramReceiptUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#2AABEE] py-3.5 text-sm font-bold text-white shadow-sm transition-all hover:bg-[#1c9ce0] active:scale-[0.99]"
              >
                <PaperPlaneTilt size={18} weight="fill" />
                Open Telegram with message
              </a>
              <p className="text-center text-[11px] text-slate-400 leading-relaxed">
                Message is pre-filled · attach your receipt · Pro activates in ~5 min
              </p>
            </div>
          )}

          {step === "methods" && (
            <p className="mt-4 flex items-center justify-center gap-1.5 text-[11px] text-slate-400">
              <ShieldCheck size={12} weight="fill" className="text-primary" />
              Secure · 7-day money-back
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
