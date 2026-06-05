"use client";

import { Sparkle } from "@phosphor-icons/react";

// Set NEXT_PUBLIC_SHOW_DEV_BANNER=true in .env.local to show the dev/credits banner.
// Off by default so beta testers and production users don't see in-progress messaging.
export default function Banner() {
  if (process.env.NEXT_PUBLIC_SHOW_DEV_BANNER !== "true") return null;

  return (
    <div className="flex w-full items-center justify-center bg-[#FDFBF7] px-4 pt-2 pb-2.5 text-center text-[13px] font-medium border-b border-border/60 z-[65]">
      <span className="flex items-center gap-2.5 max-md:gap-1.5 line-clamp-1 max-md:line-clamp-2">
        <Sparkle size={18} weight="fill" className="text-primary animate-pulse shrink-0 max-md:size-[14px]" />
        <span className="text-foreground">
          Platform still under development by <a href="https://www.avaz.dev" target="_blank" rel="noopener noreferrer" className="font-bold text-primary hover:underline transition-colors hover:text-primary-hover">Sobirjonov Avazbek</a>. Lessons are currently being recorded by professional IELTS mentor <a href="https://dilnavoz.uz" target="_blank" rel="noopener noreferrer" className="font-bold text-primary hover:underline transition-colors hover:text-primary-hover">Po&apos;latboyeva Dilnavoz</a>.
        </span>
      </span>
    </div>
  );
}
