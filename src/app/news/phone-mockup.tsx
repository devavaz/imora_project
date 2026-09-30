import Image from "next/image";
import type { NewsScreen } from "@/data/news";

/**
 * An iPhone frame around a screen — a real capture if the post names one, a
 * skeleton of the app's own layout if it does not.
 *
 * The placeholder is drawn rather than greyed out on purpose. A flat grey
 * rectangle says "image failed to load"; a status bar, a header, three cards
 * and a tab bar say "this screen exists and looks like this", which is what an
 * announcement written ahead of the build is actually claiming. Swapping in the
 * real thing is one `src` in `src/data/news.ts` — no markup changes here.
 *
 * Proportions are an iPhone's 9:19.5, so a real 1170×2532 capture drops in
 * without letterboxing.
 */

/** Per-phone accent, cycled by position so a row of five is not one colour. */
const TINTS = [
  { block: "bg-primary/25", chip: "bg-primary/40" },
  { block: "bg-blue/25", chip: "bg-blue/40" },
  { block: "bg-violet-500/25", chip: "bg-violet-500/40" },
  { block: "bg-amber-500/25", chip: "bg-amber-500/40" },
  { block: "bg-cyan-500/25", chip: "bg-cyan-500/40" },
];

function PlaceholderScreen({ label, index }: { label: string; index: number }) {
  const tint = TINTS[index % TINTS.length];

  return (
    <div className="flex h-full w-full flex-col bg-surface px-2.5 pb-2 pt-6">
      {/* Header */}
      <p className="truncate text-[9px] font-black tracking-tight text-foreground/70">
        {label}
      </p>

      {/* Hero tile, then a list — the shape every hub in the app has. Five rows
          is what fills a 9:19.5 frame at the smallest size this grid renders
          (148px wide, ~320px tall); more would clip against the tab bar. */}
      <div className={`mt-1.5 h-8 rounded-md ${tint.block}`} />
      <div className="mt-1.5 space-y-1.5">
        {[0, 1, 2, 3, 4].map((row) => (
          <div key={row} className="flex items-center gap-1.5 rounded-md bg-white p-1.5">
            <span className={`h-3.5 w-3.5 shrink-0 rounded ${tint.chip}`} />
            <span className="flex-1 space-y-1">
              <span className="block h-1 w-full rounded-full bg-foreground/15" />
              <span className="block h-1 w-2/3 rounded-full bg-foreground/10" />
            </span>
          </div>
        ))}
      </div>

      {/* Tab bar */}
      <div className="mt-auto flex items-center justify-between rounded-md bg-white px-2 py-1.5">
        {[0, 1, 2, 3].map((tab) => (
          <span
            key={tab}
            className={`h-2 w-2 rounded-[3px] ${tab === 0 ? tint.chip : "bg-foreground/12"}`}
          />
        ))}
      </div>
    </div>
  );
}

/** The frame alone, with no caption. The featured block on the feed stacks a
 *  few of these; the permalink's gallery wraps each in a {@link PhoneMockup}. */
export function PhoneFrame({
  screen,
  index,
  className = "",
}: {
  screen: NewsScreen;
  index: number;
  className?: string;
}) {
  return (
    <div
      className={`w-full max-w-[148px] rounded-[24px] bg-foreground p-[3px] shadow-[0_12px_28px_-14px_rgb(0_0_0/0.35)] ${className}`}
    >
      <div className="relative aspect-[9/19.5] w-full overflow-hidden rounded-[21px] bg-surface">
        {screen.src ? (
          <Image
            src={screen.src}
            alt={`${screen.label} screen`}
            fill
            sizes="148px"
            className="object-cover"
          />
        ) : (
          <PlaceholderScreen label={screen.label} index={index} />
        )}
        {/* Dynamic island, over either kind of screen. */}
        <span className="absolute left-1/2 top-1.5 h-[9px] w-[30px] -translate-x-1/2 rounded-full bg-foreground" />
      </div>
    </div>
  );
}

export default function PhoneMockup({
  screen,
  index,
}: {
  screen: NewsScreen;
  index: number;
}) {
  return (
    <figure className="flex flex-col items-center">
      <PhoneFrame screen={screen} index={index} />

      <figcaption className="mt-3.5 max-w-[160px] text-center">
        <span className="block text-[13px] font-medium text-foreground">
          {screen.label}
        </span>
        <span className="mt-1 block text-xs leading-snug text-muted">
          {screen.caption}
        </span>
      </figcaption>
    </figure>
  );
}
