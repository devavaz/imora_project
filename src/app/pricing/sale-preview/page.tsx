"use client";

// TEMPORARY design preview for the sale countdown bar. Lives under /pricing so
// AuthGate lets it through without a session. Delete once signed off.

import { useState } from "react";
import { SaleBar } from "@/components/SaleBanner";
import { useSaleCountdown } from "@/hooks/useSaleCountdown";
import { SALE, countdownParts, formatCountdown } from "@/lib/sale";

function Fixed({ ms }: { ms: number }) {
  return (
    <SaleBar
      label={SALE.label}
      pct={SALE.pct}
      parts={countdownParts(ms)}
      countdown={formatCountdown(ms)}
      href="/pricing"
      onDismiss={() => {}}
    />
  );
}

export default function SalePreviewPage() {
  const { countdown, parts } = useSaleCountdown();
  const [hidden, setHidden] = useState(false);

  return (
    <div className="min-h-screen bg-background">
      {/* Live bar in the real shell position. */}
      {!hidden && (
        <SaleBar
          label={SALE.label}
          pct={SALE.pct}
          parts={parts}
          countdown={countdown}
          href="/pricing"
          onDismiss={() => setHidden(true)}
        />
      )}

      {/* A slice of dashboard content so the bar is judged against the app. */}
      <div className="border-b border-border/70 bg-white px-8 py-5">
        <p className="text-lg font-black text-foreground">
          Good evening, Avazbek
        </p>
        <div className="mt-3 flex gap-2">
          <span className="rounded-xl bg-primary px-3.5 py-2 text-xs font-black text-white">
            Start today&apos;s session
          </span>
          <span className="rounded-xl border border-border px-3.5 py-2 text-xs font-bold text-foreground">
            View weekly plan
          </span>
        </div>
      </div>

      <div className="mx-auto max-w-5xl space-y-4 p-8">
        <p className="text-sm text-muted-foreground">
          Live bar above ({SALE.label} · {SALE.pct}% · id {SALE.id}).
          {hidden && " Dismissed — reload to bring it back."}
        </p>

        <p className="pt-2 text-xs font-black uppercase tracking-wider text-muted-foreground">
          Under a day
        </p>
        <Fixed ms={(23 * 3600 + 46 * 60 + 3) * 1000} />

        <p className="pt-2 text-xs font-black uppercase tracking-wider text-muted-foreground">
          Multi-day
        </p>
        <Fixed ms={(6 * 86_400 + 4 * 3600) * 1000} />

        <p className="pt-2 text-xs text-muted-foreground">
          Resize under 640px to check the compact layout.
        </p>
      </div>
    </div>
  );
}
