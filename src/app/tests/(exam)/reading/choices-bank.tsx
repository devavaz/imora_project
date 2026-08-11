"use client";

import React from "react";
import { cn } from "@/lib/utils";

export function ChoicesPool({ choices, title, titleClassName }: { choices: { label: string; text: string }[]; title?: string; titleClassName?: string }) {
  // Generic bank labels stay all-caps; paper names (Dolphins, Action) keep their casing.
  const genericTitle =
    !!title && /^(list of (options|endings|headings)|options)$/i.test(title.trim());
  return (
    <div className="border border-slate-800 bg-white">
      {title && (
        <div className="border-b border-slate-800 bg-slate-50 px-4 py-2">
          <h5
            className={cn(
              genericTitle
                ? "text-[11px] font-bold uppercase tracking-[0.14em] text-slate-900"
                : "text-center text-sm font-bold text-slate-900",
              // Author styling only overrides paper names, not generic bank labels.
              !genericTitle && titleClassName,
            )}
          >
            {title}
          </h5>
        </div>
      )}
      {/* Bare label pools (paragraph letters A–F) are a reference strip, not a
          list — a column of single letters was mostly empty space. */}
      {choices.every(
        (c) =>
          !c.text ||
          String(c.label).trim().toLowerCase() === String(c.text).trim().toLowerCase(),
      ) ? (
        <div className="flex flex-wrap gap-x-5 gap-y-1 px-4 py-3 text-[16px] font-mono font-bold text-slate-700">
          {choices.map((c) => (
            <span key={c.label}>{c.label}</span>
          ))}
        </div>
      ) : (
        <ul className="px-4 py-3 text-[16px] leading-relaxed text-slate-800">
          {choices.map((c) => (
            <li key={c.label} className="flex gap-3 py-0.5">
              <span className="w-5 shrink-0 font-mono font-bold text-slate-700">
                {c.label}
              </span>
              <span>{c.text}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/**
 * Letter bank that stays visible while the flow chart scrolls.
 * - Mobile: sticky top strip (scrolls with the exam panel, pins at top)
 * - Desktop: sticky sidebar next to the chart
 */
export function StickyChoicesBank({
  choices,
  title = "List of options",
}: {
  choices: { label: string; text: string }[];
  title?: string;
}) {
  return (
    <div
      className={[
        // Pin inside the questions overflow-y-auto pane
        "sticky top-0 z-20 border border-slate-800 bg-white/97 backdrop-blur-sm",
        // Desktop: sit as a sidebar column; still sticky for long charts
        "lg:top-2 lg:max-h-[min(70vh,36rem)] lg:overflow-y-auto",
      ].join(" ")}
    >
      <div className="border-b border-slate-800 bg-slate-50 px-4 py-2">
        <h5 className="text-[11px] font-bold uppercase tracking-[0.14em] text-slate-900">
          {title}
        </h5>
      </div>

      <ul className="max-h-[40vh] overflow-y-auto px-4 py-3 text-[16px] leading-relaxed lg:max-h-none">
        {choices.map((c) => {
          const same =
            !c.text ||
            String(c.label).trim().toLowerCase() ===
              String(c.text).trim().toLowerCase();
          return (
            <li key={c.label} className="flex gap-3 py-0.5">
              {!same && (
                <span className="w-5 shrink-0 font-mono font-bold text-slate-700">
                  {c.label}
                </span>
              )}
              <span className="text-slate-800">{same ? c.label : c.text}</span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

export function HeadingsList({ choices }: { choices: { label: string; text: string }[] }) {
  return (
    <div className="border border-slate-800 bg-white">
      <div className="border-b border-slate-800 bg-slate-50 px-4 py-2">
        <span className="text-[11px] font-bold uppercase tracking-[0.14em] text-slate-900">
          List of Headings
        </span>
      </div>
      <ul className="px-4 py-3 text-[16px] leading-relaxed text-slate-800">
        {choices.map((c) => (
          <li key={c.label} className="flex gap-3 py-0.5">
            <span className="w-6 shrink-0 font-mono font-bold text-slate-700">{c.label}</span>
            <span>{c.text}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
