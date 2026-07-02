"use client";

import { useState } from "react";
import { X, Lightning, CircleNotch, CreditCard } from "@phosphor-icons/react";

interface Props {
  plan: "monthly" | "biannual";
  onClose: () => void;
}

const PLAN_LABEL: Record<Props["plan"], { title: string; uzAmount: string; usdAmount: string; desc: string }> = {
  monthly:  { title: "Monthly Pro",  uzAmount: "99 000 so'm",  usdAmount: "~$8",  desc: "Access for 1 month" },
  biannual: { title: "6-Month Pro",  uzAmount: "500 000 so'm", usdAmount: "~$40", desc: "Access for 6 months · saves 94 000 so'm" },
};

type Provider = "click" | "lemonsqueezy";

export function PaymentModal({ plan, onClose }: Props) {
  const [loading, setLoading] = useState<Provider | null>(null);
  const [error, setError] = useState<string | null>(null);
  const p = PLAN_LABEL[plan];

  async function handlePay(provider: Provider) {
    setLoading(provider);
    setError(null);
    try {
      const res = await fetch("/api/payments/create-order", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ plan, provider }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Something went wrong");
      window.location.href = data.url;
    } catch (e) {
      setError((e as Error).message);
      setLoading(null);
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
        {/* Close */}
        <button
          onClick={onClose}
          className="absolute right-4 top-4 flex h-8 w-8 items-center justify-center rounded-full bg-secondary text-muted-foreground hover:text-foreground transition-colors"
        >
          <X size={15} weight="bold" />
        </button>

        {/* Header */}
        <div className="mb-6">
          <p className="text-[11px] font-black uppercase tracking-widest text-brand-primary">Choose payment method</p>
          <h2 className="mt-1 text-xl font-black tracking-tight">{p.title}</h2>
          <p className="mt-0.5 text-sm text-muted-foreground">{p.desc}</p>
        </div>

        {error && (
          <p className="mb-4 rounded-xl bg-red-500/10 px-4 py-3 text-sm text-red-500">{error}</p>
        )}

        <div className="space-y-3">
          {/* Click — primary for Uzbek users */}
          <button
            onClick={() => handlePay("click")}
            disabled={loading !== null}
            className="group flex w-full items-center gap-4 rounded-2xl border-2 border-brand-primary/30 bg-brand-primary/5 px-5 py-4 text-left transition-all hover:border-brand-primary hover:bg-brand-primary/8 disabled:opacity-60"
          >
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand-primary/15">
              {loading === "click" ? (
                <CircleNotch size={18} className="animate-spin text-brand-primary" />
              ) : (
                <Lightning size={18} weight="fill" className="text-brand-primary" />
              )}
            </div>
            <div className="flex-1 min-w-0">
              <div className="flex items-center justify-between">
                <p className="text-sm font-black text-foreground">Click</p>
                <p className="text-sm font-black text-foreground">{p.uzAmount}</p>
              </div>
              <p className="mt-0.5 text-xs text-muted-foreground">Humo · UzCard · Click balance</p>
            </div>
          </button>

          {/* LemonSqueezy — international cards */}
          <button
            onClick={() => handlePay("lemonsqueezy")}
            disabled={loading !== null}
            className="group flex w-full items-center gap-4 rounded-2xl border border-border bg-card px-5 py-4 text-left transition-all hover:border-foreground/20 hover:bg-secondary/50 disabled:opacity-60"
          >
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-secondary">
              {loading === "lemonsqueezy" ? (
                <CircleNotch size={18} className="animate-spin text-muted-foreground" />
              ) : (
                <CreditCard size={18} weight="bold" className="text-muted-foreground" />
              )}
            </div>
            <div className="flex-1 min-w-0">
              <div className="flex items-center justify-between">
                <p className="text-sm font-black text-foreground">International card</p>
                <p className="text-sm font-black text-foreground">{p.usdAmount}</p>
              </div>
              <p className="mt-0.5 text-xs text-muted-foreground">Visa · Mastercard · via LemonSqueezy</p>
            </div>
          </button>
        </div>

        <p className="mt-4 text-center text-xs text-muted-foreground">
          30-day money-back guarantee · secure checkout
        </p>
      </div>
    </div>
  );
}
