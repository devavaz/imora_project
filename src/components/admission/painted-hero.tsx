import type { ReactNode } from "react";

import { cn } from "@/lib/utils";

/**
 * A painted scene behind a page title — the admission pages' banner.
 *
 * Same recipe as the roadmap's step cards (`roadmap/daily-preview.tsx`): the
 * scene fills the frame, and a blurred, saturated copy of the *same* file
 * fades in from the left, so the title sits on a wash taken from the picture
 * itself rather than on a fixed scrim colour. Every scene is painted with its
 * detail on the right two-thirds and open sky on the left third, which is
 * where the type goes.
 *
 * `src` is a pair — `<name>.webp` at 1920 wide and `<name>-960.webp` — so a
 * phone never downloads the large one, and each has an `.avif` twin beside it
 * that browsers able to read it take first (about a third smaller on these
 * paintings). Pass the path without the extension. Both sets are written by
 * `scripts/admission/build-package-banners.mjs`.
 */
export function PaintedHero({
  src,
  title,
  children,
  actions,
  focus = "68% 50%",
  className,
  contentClassName,
}: {
  src: string;
  title: ReactNode;
  children?: ReactNode;
  actions?: ReactNode;
  /** `object-position` on narrow screens, where the crop loses the sides. */
  focus?: string;
  className?: string;
  contentClassName?: string;
}) {
  return (
    <header
      className={cn("relative isolate overflow-hidden rounded-[24px]", className)}
      style={{ boxShadow: "0 18px 36px -20px rgba(26,26,46,0.55)" }}
    >
      <picture>
        <source
          type="image/avif"
          srcSet={`${src}-960.avif 960w, ${src}.avif 1920w`}
          sizes="(min-width: 1200px) 1200px, 100vw"
        />
        <img
          src={`${src}.webp`}
          srcSet={`${src}-960.webp 960w, ${src}.webp 1920w`}
          sizes="(min-width: 1200px) 1200px, 100vw"
          alt=""
          fetchPriority="high"
          decoding="async"
          className="absolute inset-0 -z-10 h-full w-full object-cover duration-[1400ms] ease-out animate-in fade-in zoom-in-105 motion-reduce:animate-none sm:!object-center"
          style={{ objectPosition: focus }}
        />
      </picture>
      <picture>
        <source type="image/avif" srcSet={`${src}-960.avif`} />
        <img
          src={`${src}-960.webp`}
          alt=""
          aria-hidden
          decoding="async"
          className="absolute inset-0 -z-10 h-full w-full scale-150 object-cover object-left blur-2xl brightness-[0.78] saturate-[1.6] [mask-image:linear-gradient(to_left,transparent_35%,black_70%)]"
        />
      </picture>
      <span aria-hidden className="absolute inset-y-0 left-0 -z-10 w-2/3 bg-gradient-to-r from-black/35 to-transparent" />

      {actions && (
        <div className="absolute right-4 top-4 z-10 flex items-center gap-2 duration-500 ease-out animate-in fade-in fill-mode-both delay-300 motion-reduce:animate-none sm:right-5 sm:top-5">
          {actions}
        </div>
      )}

      <div
        className={cn(
          "flex h-full max-w-md flex-col justify-center px-6 text-white fill-mode-both delay-150 duration-700 ease-out animate-in fade-in slide-in-from-bottom-2 motion-reduce:animate-none sm:px-9",
          contentClassName,
        )}
      >
        <h1 className="text-[28px] font-semibold leading-tight tracking-tight [text-shadow:0_1px_12px_rgba(0,0,0,0.25)] sm:text-[34px]">
          {title}
        </h1>
        {children}
      </div>
    </header>
  );
}
