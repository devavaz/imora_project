"use client";

import { useState } from "react";
import { Path } from "@phosphor-icons/react";

export default function ComingSoon() {
  const [open, setOpen] = useState(true);
  if (!open) return null;

  return (
    <div className="fixed inset-0 z-[50] flex items-center justify-center p-4 min-[901px]:left-[var(--rail)]">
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
          className="btn-solid mt-6 inline-flex w-full items-center justify-center px-5 text-sm font-bold"
        >
          Got it
        </button>
      </div>
    </div>
  );
}
