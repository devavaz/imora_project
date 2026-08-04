"use client";

import { useState } from "react";
import OnboardingModal, { type OnboardingValues } from "@/components/OnboardingModal";

// Preview harness for the first-run onboarding modal. Renders it standalone with
// no-op persistence so you can click through the flow and replay it at will.
// Visit /onboarding-preview.
export default function OnboardingPreviewPage() {
  const [show, setShow] = useState(true);
  const [last, setLast] = useState<OnboardingValues | null>(null);

  return (
    <div className="min-h-screen w-full bg-background text-foreground flex flex-col items-center justify-center p-6 min-[901px]:-ml-[180px] min-[901px]:w-screen">
      <div className="max-w-md w-full text-center space-y-4">
        <div>
          <p className="text-[11px] font-black uppercase tracking-[0.16em] text-primary">Preview</p>
          <h1 className="mt-1 text-2xl font-black tracking-tight">Onboarding modal</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Click through the 5-step flow. Finishing or skipping logs the values below — nothing is saved.
          </p>
        </div>

        <button
          onClick={() => setShow(true)}
          className="rounded-xl bg-primary px-6 py-3 text-sm font-bold text-white transition-all hover:bg-primary-hover active:scale-[0.98]"
        >
          {show ? "Showing…" : "Replay onboarding"}
        </button>

        {last && (
          <pre className="mt-4 rounded-xl border border-border bg-card p-4 text-left text-xs text-foreground overflow-auto">
            {JSON.stringify(last, null, 2)}
          </pre>
        )}
      </div>

      {show && (
        <OnboardingModal
          firstName="Avazbek"
          onComplete={(v) => {
            setLast(v);
            setShow(false);
          }}
          onSkip={() => {
            setLast(null);
            setShow(false);
          }}
        />
      )}
    </div>
  );
}
