"use client";

import { useState } from "react";
import { Path } from "@phosphor-icons/react";

export default function ComingSoon() {
  const [open, setOpen] = useState(true);
  if (!open) return null;

  return (
    <div className="fixed inset-0 z-[50] flex items-center justify-center p-4 min-[901px]:left-[180px]">
      <div className="absolute inset-0 bg-foreground/20 backdrop-blur-[2px]" />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="road-soon-title"
        className="pane pane-overlay relative z-10 w-full max-w-[360px] px-7 py-8 text-center"
      >
        <span className="mx-auto grid h-11 w-11 place-items-center rounded-xl bg-primary/10 text-primary">
          <Path size={22} weight="duotone" />
        </span>
        <h2 id="road-soon-title" className="mt-4 text-xl font-bold tracking-tight text-foreground">
          Coming very soon
        </h2>
        <p className="mt-1.5 text-sm leading-relaxed text-muted">
          The Road is almost ready. Have a look around — lessons land next.
        </p>
        <button
          type="button"
          onClick={() => setOpen(false)}
          className="mt-6 w-full rounded-lg bg-primary px-5 py-2.5 text-sm font-bold text-white transition-all hover:brightness-105 active:scale-[0.98]"
        >
          Got it
        </button>
      </div>
    </div>
  );
}
