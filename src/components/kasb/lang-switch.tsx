"use client";

import { useSyncExternalStore } from "react";

import { cn } from "@/lib/utils";
import type { Lang } from "@/data/kasb/layout";
import * as langStore from "@/lib/kasb/lang";

/**
 * The career map's UZ/EN switch.
 *
 * Two words, not a globe icon and a dropdown. The choice is binary and both
 * options are one short word, so a segmented pair spends less space than any
 * control that hides one behind the other — and the reader can see, without
 * clicking, that an English reading exists at all. That visibility is most of
 * the point: on a site selling IELTS, "this is also in English" is an
 * invitation, not a setting.
 *
 * **There is exactly one of these, on the hub beside the page title.** It sat
 * on the job panel too at first, which was one control too many: a reader who
 * wants English asks for it before reading fifty Uzbek cards to find their
 * field, not three clicks later — so the panel's copy was never what the
 * switch was for. Repeating it there also put a setting at the top of the
 * reading, on a panel whose whole argument is that nothing but the close
 * control comes before the title.
 *
 * `useKasbLang` is therefore the half most callers want: the hub sets the
 * preference, everything downstream reads it. It is one stored value, so the
 * choice survives the whole walk from hub to map to job and back.
 */
export function useKasbLang(): Lang {
  return useSyncExternalStore(
    langStore.subscribe,
    langStore.getSnapshot,
    langStore.getServerSnapshot,
  );
}

export function LangSwitch({
  lang,
  className,
}: {
  lang: Lang;
  className?: string;
}) {
  return (
    <div
      role="group"
      aria-label="Language"
      className={cn(
        "inline-flex overflow-hidden rounded-md ring-1 ring-foreground/10",
        className,
      )}
    >
      {(["uz", "en"] as const).map((l) => (
        <button
          key={l}
          type="button"
          aria-pressed={lang === l}
          onClick={() => langStore.setLang(l)}
          className={cn(
            "px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wide transition-colors",
            lang === l
              ? "bg-foreground/10 text-foreground"
              : "text-muted hover:text-foreground",
          )}
        >
          {l}
        </button>
      ))}
    </div>
  );
}
