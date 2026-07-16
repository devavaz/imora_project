"use client";

import { useState } from "react";
import { X, CreditCard, CircleNotch, Copy, CheckCircle } from "@phosphor-icons/react";

import { type ModalPlan, calculatePlanMetrics } from "./config";
import {
  TELEGRAM_SUPPORT_HANDLE,
  TELEGRAM_SUPPORT_URL,
} from "@/lib/telegram";

interface Props {
  plan: ModalPlan;
  onClose: () => void;
}

const PLAN_LABEL: Record<ModalPlan, { title: string; desc: string }> = {
  "1month": { title: "1 Month Pro", desc: "Full Pro — train like the real exam for 30 days" },
  "3month": {
    title: "3 Months Pro",
    desc: "Full Pro + university shortlist, SOP checklist & priority support",
  },
  "6month": {
    title: "6 Months Pro",
    desc: "Best value — full Pro + free 1-on-1 agency consultation & study-abroad pack",
  },
};

const UZCARD_NUMBER = "8600 0000 0000 0000"; // TODO: replace with real card number

type Provider = "uzcard" | "lemonsqueezy";

export function PaymentModal({ plan, onClose }: Props) {
  const [selected, setSelected] = useState<Provider | null>(null);
  const [copied, setCopied] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const p = PLAN_LABEL[plan];
  const metrics = calculatePlanMetrics(plan);
  const uzAmount = `${metrics.formattedPrice} so'm`;
  const usdAmount = `~$${metrics.usdAmount}`;

  async function copyCard() {
    await navigator.clipboard.writeText(UZCARD_NUMBER.replace(/\s/g, ""));
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  async function handleLemonSqueezy() {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/payments/create-order", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ plan }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Something went wrong");
      window.location.href = data.url;
    } catch (e) {
      setError((e as Error).message);
      setLoading(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-[80] flex items-end justify-center bg-black/40 backdrop-blur-sm sm:items-center"
      onClick={onClose}
    >
      <div
        className="relative w-full max-w-md rounded-t-3xl bg-background p-6 pb-8 shadow-2xl sm:rounded-3xl"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          onClick={onClose}
          className="absolute right-4 top-4 flex h-8 w-8 items-center justify-center rounded-full bg-secondary text-muted-foreground hover:text-foreground transition-colors"
        >
          <X size={15} weight="bold" />
        </button>

        <div className="mb-6">
          <p className="text-[11px] font-black uppercase tracking-widest text-brand-primary">Choose payment method</p>
          <h2 className="mt-1 text-xl font-black tracking-tight">{p.title}</h2>
          <p className="mt-0.5 text-sm text-muted-foreground">{p.desc}</p>
        </div>

        {error && (
          <p className="mb-4 rounded-xl bg-red-500/10 px-4 py-3 text-sm text-red-500">{error}</p>
        )}

        <div className="space-y-3">
          <div
            className={`rounded-2xl border-2 transition-all ${
              selected === "uzcard"
                ? "border-brand-primary bg-brand-primary/5"
                : "border-brand-primary/30 bg-brand-primary/5 cursor-pointer hover:border-brand-primary"
            }`}
          >
            <button
              onClick={() => setSelected(selected === "uzcard" ? null : "uzcard")}
              className="flex w-full items-center gap-4 px-5 py-4 text-left"
            >
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand-primary/15">
                <CreditCard size={18} weight="fill" className="text-brand-primary" />
              </div>
              <div className="flex-1 min-w-0">
                <div className="flex items-center justify-between">
                  <p className="text-sm font-black text-foreground">UzCard transfer</p>
                  <p className="text-sm font-black text-foreground">{uzAmount}</p>
                </div>
                <p className="mt-0.5 text-xs text-muted-foreground">Humo · UzCard</p>
              </div>
            </button>

            {selected === "uzcard" && (
              <div className="border-t border-brand-primary/20 px-5 pb-5 pt-4 space-y-4">
                <div>
                  <p className="mb-1.5 text-[11px] font-black uppercase tracking-wider text-muted-foreground">
                    Card number
                  </p>
                  <div className="flex items-center justify-between gap-3 rounded-xl bg-secondary px-4 py-3">
                    <span className="font-mono text-base font-bold tracking-widest text-foreground">
                      {UZCARD_NUMBER}
                    </span>
                    <button
                      onClick={copyCard}
                      className="shrink-0 flex items-center gap-1.5 text-xs font-semibold text-brand-primary hover:text-brand-wine transition-colors"
                    >
                      {copied ? (
                        <><CheckCircle size={14} weight="fill" /> Copied</>
                      ) : (
                        <><Copy size={14} weight="bold" /> Copy</>
                      )}
                    </button>
                  </div>
                </div>

                <div>
                  <p className="mb-1.5 text-[11px] font-black uppercase tracking-wider text-muted-foreground">
                    Amount to send
                  </p>
                  <div className="rounded-xl bg-secondary px-4 py-3">
                    <span className="text-base font-black text-foreground">{uzAmount}</span>
                  </div>
                </div>

                <div className="rounded-xl border border-brand-primary/20 bg-brand-primary/5 px-4 py-3 text-xs text-foreground/80 leading-relaxed space-y-1">
                  <p>1. Transfer the exact amount to the card above.</p>
                  <p>2. Screenshot your receipt.</p>
                  <p>
                    3. Send it to{" "}
                    <span className="font-bold text-foreground">{TELEGRAM_SUPPORT_HANDLE}</span> on
                    Telegram — we&apos;ll activate your account within 5 minutes.
                  </p>
                </div>

                <a
                  href={TELEGRAM_SUPPORT_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex w-full items-center justify-center gap-2 rounded-xl bg-brand-primary py-3 text-sm font-black text-white hover:bg-brand-wine transition-colors active:scale-[0.98]"
                >
                  Send receipt to {TELEGRAM_SUPPORT_HANDLE}
                </a>
              </div>
            )}
          </div>

          <button
            onClick={handleLemonSqueezy}
            disabled={loading}
            className="group flex w-full items-center gap-4 rounded-2xl border border-border bg-card px-5 py-4 text-left transition-all hover:border-foreground/20 hover:bg-secondary/50 disabled:opacity-60"
          >
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-secondary">
              {loading ? (
                <CircleNotch size={18} className="animate-spin text-muted-foreground" />
              ) : (
                <CreditCard size={18} weight="bold" className="text-muted-foreground" />
              )}
            </div>
            <div className="flex-1 min-w-0">
              <div className="flex items-center justify-between">
                <p className="text-sm font-black text-foreground">International card</p>
                <p className="text-sm font-black text-foreground">{usdAmount}</p>
              </div>
              <p className="mt-0.5 text-xs text-muted-foreground">Visa · Mastercard · via LemonSqueezy</p>
            </div>
          </button>
        </div>

        <p className="mt-4 text-center text-xs text-muted-foreground">
          Secure checkout · cancel anytime
        </p>
      </div>
    </div>
  );
}
