"use client";

import { ArrowLeft } from "@phosphor-icons/react/dist/ssr";
import { useEffect, useRef } from "react";

export default function ActivityShell({
  title,
  current,
  total,
  onBack,
  children,
}: {
  title: string;
  current: number;
  total: number;
  onBack: () => void;
  children: React.ReactNode;
}) {
  const barRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (barRef.current) {
      barRef.current.style.transform = `scaleX(${total > 0 ? current / total : 0})`;
    }
  }, [current, total]);

  return (
    <section className="flex h-full min-h-0 flex-col overflow-hidden bg-white">
      <header className="shrink-0 px-5 pb-2.5 pt-3.5 max-md:px-4">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1.5 text-[11px] font-bold text-muted transition-colors hover:text-foreground"
          >
            <ArrowLeft size={12} weight="bold" />
            Back
          </button>
          <span className="text-[13px] font-semibold text-foreground">{title}</span>
          <span className="ml-auto text-[12px] font-semibold tabular-nums text-muted">
            {current}/{total}
          </span>
        </div>
        <div className="mt-2.5 h-[3px] overflow-hidden rounded-full bg-border/60">
          <div
            ref={barRef}
            className="h-full origin-left rounded-full bg-primary/70 transition-transform duration-500 ease-out"
            style={{ transform: "scaleX(0)" }}
          />
        </div>
      </header>

      <div className="flex min-h-0 flex-1 flex-col overflow-y-auto">
        {children}
      </div>
    </section>
  );
}
