"use client";

import { Dialog } from "@base-ui/react/dialog";
import { Popover } from "@base-ui/react/popover";
import { CaretDown, FunnelSimple, X } from "@phosphor-icons/react";

import { cn } from "@/lib/utils";
import { SUBJECT_LABEL, say, type Lang, type Subject } from "@/data/majors/layout";
import {
  clearFacets,
  facetCount,
  toggleSubject,
  type MajorFilter,
  type YearLimit,
} from "@/lib/majors/filter";

/**
 * The two folded filters — length and subjects — behind one button.
 *
 * ## Why they are folded
 *
 * The page is one viewport tall by design (see `page.tsx`), so every band of
 * chrome is paid for in plates. Length is four buttons and "I'm good at" is
 * nine chips: two permanent rows, about seventy pixels, for controls most
 * readers never touch. So they live behind this button.
 *
 * Search used to stay out on the toolbar beside it — one narrow field, the
 * most-used of the three, and the only one whose *current value* has to stay
 * readable. It is off the page entirely for now (`catalogue.tsx`), so this
 * button is the whole of the filtering. `MajorFilter.q` still exists and still
 * filters; nothing sets it.
 *
 * ## Why a popover on desktop and a sheet on the phone
 *
 * The whole point of ticking "Biologiya" is watching the board close up behind
 * it — this page filters by *removing*, never by dimming, which is the note in
 * `catalogue.tsx` that made three sliders and a legend unnecessary. A centred
 * modal covers the exact thing the control acts on, so every tick becomes
 * tick → close → look → reopen. An anchored popover keeps the board beside it.
 *
 * Below `sm` there is no width to anchor anything against, and a dropdown at
 * the top of a phone screen is the one place a thumb does not reach, so there
 * it becomes a bottom sheet. Both containers render the same `Fields`, and the
 * filter itself lives in the catalogue, so the two can never disagree.
 *
 * The trigger carries the count because a filter that is on and invisible is
 * the standard failure of this pattern. The badge counts the two conditions in
 * here and not the search — see `facetCount`. With search gone that is every
 * condition there is, which is why the badge can be trusted as the answer to
 * "why am I looking at six plates".
 */

const COPY = {
  filter: { uz: "Filtr", en: "Filter" },
  title: { uz: "Filtrlar", en: "Filters" },
  length: { uz: "Muddat", en: "Length" },
  anyLength: { uz: "Farqi yoʻq", en: "Any" },
  upTo: { uz: "yilgacha", en: "yrs or less" },
  strongAt: { uz: "Men kuchliman", en: "I'm good at" },
  clear: { uz: "Tozalash", en: "Clear" },
  done: { uz: "Tayyor", en: "Done" },
  close: { uz: "Yopish", en: "Close" },
} as const;

const YEAR_OPTIONS: YearLimit[] = [null, 2, 3, 4];

export interface FilterSheetProps {
  filter: MajorFilter;
  onChange: (next: MajorFilter) => void;
  lang: Lang;
  /** Chip order, declared by the caller so a toggle can never reshuffle the row. */
  subjects: readonly Subject[];
}

export function MajorFilterSheet(props: FilterSheetProps) {
  return (
    <>
      {/* Two roots, one hidden at each width. The button markup is one
          function and the fields are one component, so the only thing that
          differs between them is the container. */}
      <div className="sm:hidden">
        <Dialog.Root>
          <Dialog.Trigger className={triggerClass(props.filter)}>
            <TriggerFace {...props} />
          </Dialog.Trigger>
          <Dialog.Portal>
            <Dialog.Backdrop className="fixed inset-0 z-[100] bg-black/40 duration-200 animate-in fade-in" />
            <Dialog.Popup className="fixed inset-x-0 bottom-0 z-[110] max-h-[80dvh] overflow-y-auto rounded-t-2xl border-t border-border bg-card px-4 pb-[calc(env(safe-area-inset-bottom)+1rem)] pt-4 shadow-2xl outline-none duration-200 animate-in slide-in-from-bottom">
              <div className="mb-3 flex items-center justify-between">
                <Dialog.Title className="text-sm font-semibold tracking-tight">
                  {say(COPY.title, props.lang)}
                </Dialog.Title>
                <Dialog.Close
                  aria-label={say(COPY.close, props.lang)}
                  className="-mr-1 rounded-md p-1 text-muted-foreground transition-colors hover:text-foreground"
                >
                  <X size={16} weight="bold" />
                </Dialog.Close>
              </div>
              <Fields {...props} />
              <Dialog.Close className="mt-4 h-10 w-full rounded-lg bg-primary text-sm font-semibold text-white">
                {say(COPY.done, props.lang)}
              </Dialog.Close>
            </Dialog.Popup>
          </Dialog.Portal>
        </Dialog.Root>
      </div>

      <div className="hidden sm:block">
        <Popover.Root>
          <Popover.Trigger className={triggerClass(props.filter)}>
            <TriggerFace {...props} />
          </Popover.Trigger>
          <Popover.Portal>
            {/* No backdrop: the board has to stay legible while it is being
                filtered, which is the reason this is not a dialog. */}
            <Popover.Positioner side="bottom" align="start" sideOffset={6} className="z-[110]">
              <Popover.Popup className="w-[min(21rem,calc(100vw-2rem))] rounded-xl border border-border bg-card p-3.5 shadow-xl outline-none duration-150 animate-in fade-in zoom-in-95">
                <Fields {...props} />
              </Popover.Popup>
            </Popover.Positioner>
          </Popover.Portal>
        </Popover.Root>
      </div>
    </>
  );
}

function triggerClass(filter: MajorFilter) {
  const on = facetCount(filter) > 0;
  return cn(
    "flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-xs font-semibold outline-none transition-colors",
    "ring-1 focus-visible:ring-2 focus-visible:ring-primary",
    on
      ? "bg-primary/10 text-primary ring-primary/30 hover:bg-primary/15"
      : "bg-surface text-muted-foreground ring-foreground/10 hover:text-foreground",
  );
}

function TriggerFace({ filter, lang }: FilterSheetProps) {
  const n = facetCount(filter);
  return (
    <>
      <FunnelSimple size={14} weight="bold" />
      <span>{say(COPY.filter, lang)}</span>
      {n > 0 && (
        <span className="rounded-full bg-primary px-1.5 text-[0.6875rem] leading-[1.15rem] tabular-nums text-white">
          {n}
        </span>
      )}
      <CaretDown size={11} weight="bold" className="opacity-60" />
    </>
  );
}

/**
 * The panel body, shared by both containers.
 *
 * Clearing here resets only what this panel owns. Search has its own clear —
 * the native one `type="search"` draws — and it is on screen, so a "clear
 * everything" hidden in here would silently empty a field the reader can see.
 */
function Fields({ filter, onChange, lang, subjects }: FilterSheetProps) {
  const n = facetCount(filter);

  return (
    <div className="flex flex-col gap-3.5">
      <section>
        <h3 className="mb-1.5 text-[0.6875rem] font-semibold uppercase tracking-wide text-muted-foreground">
          {say(COPY.length, lang)}
        </h3>
        <div className="grid grid-cols-4 overflow-hidden rounded-lg ring-1 ring-foreground/10">
          {YEAR_OPTIONS.map((y) => (
            <button
              key={String(y)}
              type="button"
              aria-pressed={filter.maxYears === y}
              onClick={() => onChange({ ...filter, maxYears: y })}
              className={cn(
                "px-1 py-1.5 text-center text-xs font-semibold transition-colors",
                filter.maxYears === y
                  ? "bg-foreground/10 text-foreground"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              {y === null ? say(COPY.anyLength, lang) : `${y} ${say(COPY.upTo, lang)}`}
            </button>
          ))}
        </div>
      </section>

      <section>
        <h3 className="mb-1.5 text-[0.6875rem] font-semibold uppercase tracking-wide text-muted-foreground">
          {say(COPY.strongAt, lang)}
        </h3>
        <div className="flex flex-wrap gap-1.5">
          {subjects.map((s) => {
            const on = filter.subjects.includes(s);
            return (
              <button
                key={s}
                type="button"
                aria-pressed={on}
                onClick={() =>
                  onChange({ ...filter, subjects: toggleSubject(filter.subjects, s, subjects) })
                }
                className={cn(
                  "rounded-full px-2.5 py-1 text-xs font-medium ring-1 transition-colors",
                  on
                    ? "bg-primary text-white ring-primary"
                    : "text-muted-foreground ring-foreground/10 hover:text-foreground",
                )}
              >
                {say(SUBJECT_LABEL[s], lang)}
              </button>
            );
          })}
        </div>
      </section>

      {n > 0 && (
        <button
          type="button"
          onClick={() => onChange(clearFacets(filter))}
          className="flex items-center justify-center gap-1 rounded-lg py-1.5 text-xs font-semibold text-muted-foreground transition-colors hover:bg-foreground/[0.06] hover:text-foreground"
        >
          <X size={11} weight="bold" />
          {say(COPY.clear, lang)} ({n})
        </button>
      )}
    </div>
  );
}
