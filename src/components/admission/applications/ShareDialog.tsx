"use client";

import { useState } from "react";
import { Dialog } from "@base-ui/react/dialog";
import { Check, Copy, X } from "@phosphor-icons/react";

import { cn } from "@/lib/utils";
import { COUNTRIES, FlagChip } from "@/components/admission/country-flags";
import { FOCUS_RING } from "@/components/admission/universities-shared";
import { formatBand, qualifyCount, tierFor } from "@/lib/admission/applications";
import { entryLabel, type UniRow } from "@/lib/admission/university-row";

import { TierBadge } from "./parts";

/**
 * "My universities" as a card worth screenshotting.
 *
 * Copy-as-text is the one share path that works without a backend; a hosted
 * image card and link come with the shared result cards once the list is
 * stored server-side.
 */
export function ShareDialog({
  open,
  onOpenChange,
  unis,
  band,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  unis: readonly UniRow[];
  band: number | null;
}) {
  const [copied, setCopied] = useState(false);
  const countries = new Set(unis.map((u) => u.country)).size;

  const copy = async () => {
    const lines = unis.map(
      (u, i) => `${i + 1}. ${u.name} (${COUNTRIES[u.country].name}) · ${entryLabel(u)}`,
    );
    const text = [`My ${unis.length} universities`, ...lines, "", "Built on imora.uz"].join("\n");
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      /* clipboard blocked — nothing to recover */
    }
  };

  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Backdrop className="fixed inset-0 z-[100] bg-black/50 backdrop-blur-[2px] duration-200 animate-in fade-in" />
        <Dialog.Popup className="fixed left-1/2 top-1/2 z-[110] w-[calc(100%-2rem)] max-w-sm -translate-x-1/2 -translate-y-1/2 outline-none duration-200 animate-in fade-in zoom-in-95">
          <Dialog.Title className="sr-only">Share my list</Dialog.Title>
          <Dialog.Close
            className={cn(
              "absolute -top-11 right-0 flex h-9 w-9 items-center justify-center rounded-full bg-white/15 text-white hover:bg-white/25",
              FOCUS_RING,
            )}
          >
            <X className="h-4 w-4" />
            <span className="sr-only">Close</span>
          </Dialog.Close>

          <div className="overflow-hidden rounded-3xl bg-card shadow-2xl">
            <div className="relative overflow-hidden bg-[linear-gradient(160deg,#8fce07_0%,#6db802_55%,#4a9f02_100%)] px-6 pb-5 pt-6 text-white">
              <div className="pointer-events-none absolute -right-10 -top-12 h-40 w-40 rounded-full bg-white/15 blur-2xl" />
              <p className="relative text-[11px] font-bold uppercase tracking-[0.14em] text-white/80">My applications</p>
              <p className="relative mt-1.5 text-[26px] font-semibold leading-tight tracking-tight">
                {unis.length} universities
                <span className="text-white/75">, {countries} {countries === 1 ? "country" : "countries"}</span>
              </p>
              {band !== null && (
                <p className="relative mt-1 text-[13px] font-medium text-white/90">
                  IELTS {formatBand(band)} · qualifies for {qualifyCount(unis, band)} of {unis.length}
                </p>
              )}
            </div>
            <ol className="divide-y divide-border/50 px-3 py-2">
              {unis.map((u, i) => (
                <li key={u.id} className="flex items-center gap-3 px-3 py-2">
                  <span className="w-4 text-right text-[11px] font-semibold tabular-nums text-muted-foreground">{i + 1}</span>
                  <FlagChip code={u.country} className="h-[12px] w-[18px] flex-none" />
                  <span className="min-w-0 flex-1 truncate text-[13px] font-medium text-foreground">{u.name}</span>
                  {band !== null && <TierBadge tier={tierFor(u, band)} />}
                </li>
              ))}
            </ol>
            <p className="border-t border-border/50 px-6 py-3 text-[11px] font-semibold text-muted-foreground">imora.uz</p>
          </div>

          <button
            type="button"
            onClick={copy}
            className="btn-solid mt-4 flex w-full items-center justify-center gap-2 text-sm font-bold"
          >
            {copied ? <Check weight="bold" className="h-4 w-4" /> : <Copy weight="bold" className="h-4 w-4" />}
            {copied ? "Copied" : "Copy as text"}
          </button>
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
