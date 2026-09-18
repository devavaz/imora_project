import { Crown } from "@phosphor-icons/react/dist/ssr";

import { cn } from "@/lib/utils";

type Props = {
  isPro?: boolean;
  className?: string;
  size?: "sm" | "md";
};

/**
 * Student Pro chip only. Teacher partners live in get9partner — not this app.
 *
 * It sits beside `Hello, <name>` on /home, a hand's width from the stat rail,
 * and the three things that shape it are all about that neighbourhood:
 *
 * 1. **Ring, not shadow.** The app's elevation rule (globals.css, "App
 *    surfaces & elevation") is that only true overlays cast; everything at
 *    card level is a hairline ring on a flat fill. This chip used to carry
 *    `shadow-[0_2px_8px_rgba(245,158,11,0.25)]` — an amber glow, the one lit
 *    object on a page of flat panes.
 *
 * 2. **It must not out-shout the reader's own name.** A solid
 *    `from-amber-500 to-orange-500` slab beat a 24px `font-semibold` h1 for
 *    attention, which is backwards: this is a status mark on your own
 *    dashboard, not a call to action. You already paid. So it is the same
 *    tint/10 + ring/20 + coloured-ink chip the rest of the app uses for
 *    metadata (see `UniversityList`), and the crown is the thing that reads
 *    first.
 *
 * 3. **Amber is spoken for, twelve pixels to the right.** The stat rail sets
 *    its Total XP star in `text-amber-500` under its own rule — colour in the
 *    glyphs only. A saturated amber *fill* next to it made two different
 *    meanings share one hue at one weight. Keeping Pro's amber in a glyph and
 *    a wash puts it in the same register as its neighbour instead of
 *    competing with it.
 *
 * Amber stays because amber + `Crown` is already what Pro looks like at the
 * gate (`ProPaywall`); this makes the badge and the paywall one mark rather
 * than two. White on `amber-500` was 2.1:1 and unreadable at 10px besides —
 * the ink is `amber-800` on the wash now (6.6:1 light, 10.3:1 dark). The
 * crown is `amber-600` (2.95:1), which is a graphic threshold, not a text
 * one, and it is redundant with the word next to it.
 */
export function RoleBadge({ isPro, className, size = "md" }: Props) {
  if (!isPro) return null;

  const sm = size === "sm";

  return (
    <span
      className={cn(
        "inline-flex select-none items-center rounded-full font-bold uppercase leading-none tracking-[0.08em]",
        "bg-amber-500/10 text-amber-800 ring-1 ring-inset ring-amber-500/25",
        "dark:bg-amber-400/10 dark:text-amber-300 dark:ring-amber-400/25",
        sm ? "gap-1 px-1.5 py-1 text-[9px]" : "gap-1.5 px-2 py-1.5 text-[10px]",
        className,
      )}
    >
      <Crown
        size={sm ? 10 : 12}
        weight="fill"
        className="shrink-0 text-amber-600 dark:text-amber-400"
      />
      Pro
    </span>
  );
}
