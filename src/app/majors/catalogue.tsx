"use client";

import { useCallback, useMemo, useState, useSyncExternalStore } from "react";
import { useSearchParams } from "next/navigation";
import { Dialog } from "@base-ui/react/dialog";
import { Minus, Plus, Sparkle } from "@phosphor-icons/react";

import { LangSwitch, useKasbLang } from "@/components/kasb/lang-switch";
import { decodeAnswers, riasecProfile } from "@/lib/kasb/quiz-core";
import { fitsFromCode } from "@/lib/majors/quiz-match";
import {
  CLUSTERS,
  fit,
  fitPercent,
  meanProfile,
  profileOf,
  say,
  type Major,
  type Subject,
} from "@/data/majors/layout";
import { EMPTY_FILTER, fold, matches, type MajorFilter } from "@/lib/majors/filter";
import { ZOOM_MAX, ZOOM_MIN, ZOOM_STEP } from "@/data/majors/board";
import { BoardView } from "./board-view";
import { MajorFilterSheet } from "./filter-sheet";
import { MajorPanel } from "./major-panel";
import type { MajorUniversity } from "@/lib/majors/universities";
import { isMajorClusterFree } from "@/lib/pro/majors";
import * as seenStore from "@/lib/majors/seen";

/**
 * Every major, in ten ISCED sections, on one page.
 *
 * The plates are an ordinary responsive grid — nothing is positioned by hand —
 * which is what lets a filter *remove* rather than dim: the page closes up
 * behind whatever went, empty sections disappear entirely, and there is never
 * a field of greyed-out cards to read past. Two earlier cuts dimmed instead,
 * and dimming is why they needed three sliders and a legend to be usable.
 *
 * It sits in the **career map's shell** — one viewport, toolbar pinned, the
 * board scrolling inside a card — because this is the third map in the product
 * and the other two look like this. That costs vertical room, so every line of
 * chrome has to earn it, and the whole of it is now **one row**: the title, the
 * filter button, the count, the "ordered by your answers" note and the language
 * switch. Everything else that used to sit up there is gone — see the note on
 * the toolbar below for what went and why the map is the only view.
 */

const COPY = {
  title: { uz: "Yoʻnalishlar xaritasi", en: "Majors map" },
  found: { uz: "ta yoʻnalish", en: "majors" },
  none: {
    uz: "Bu shartlarga mos yoʻnalish yoʻq. Bitta shartni olib tashlab koʻring.",
    en: "Nothing matches all of these. Try dropping one condition.",
  },
  sortedByFit: { uz: "Sizga moslab tartiblandi", en: "Ordered for you" },
  zoomOut: { uz: "Kichraytirish", en: "Zoom out" },
  zoomIn: { uz: "Kattalashtirish", en: "Zoom in" },
  zoomReset: { uz: "Asl oʻlchamga qaytarish", en: "Back to full size" },
} as const;

const PARAM = "yonalish";
const TITLE_ID = "mm-major-title";

/* One frozen empty array rather than `[]` at the call site: the panel is
   remounted per major by its `key`, but a fresh literal would still break any
   memo added below it later, and this is the kind of thing that is invisible
   when it goes wrong. */
const EMPTY: MajorUniversity[] = [];

/** Chip order. Declared once so a toggle can never reshuffle the row. */
const SUBJECTS: Subject[] = [
  "math",
  "physics",
  "chemistry",
  "biology",
  "english",
  "history",
  "geography",
  "it",
  "art",
];

export function MajorsCatalogue({
  majors,
  universities,
}: {
  majors: Major[];
  /**
   * The majors → universities join, resolved on the server (`page.tsx`).
   *
   * Keyed by major id, and a major with nothing researched behind it is
   * **absent** rather than mapped to `[]` — so this is `{}` today and the
   * panel reads a miss as "not filled in yet", which is what it is.
   */
  universities: Record<string, MajorUniversity[]>;
}) {
  const lang = useKasbLang();
  const t = useCallback((k: keyof typeof COPY) => say(COPY[k], lang), [lang]);

  const [filter, setFilter] = useState<MajorFilter>(EMPTY_FILTER);

  /**
   * Board zoom is held here because it controls the sibling `BoardView`. Its
   * controls float over the board in the same top-right position as the career
   * map's controls.
   *
   * It opens at 1, the authored size, and stays there until a reader moves it:
   * the board is *sized* to fit a desktop frame (`data/majors/board.ts`), so
   * there is nothing to fit to on arrival. Rounded at each step because the
   * percentage is on screen — 0.2 added to 0.6 in binary is 0.8000000000000001,
   * and that reads as 80.00000000000001% the moment anything formats it wrong.
   */
  const [zoom, setZoom] = useState(1);
  const nudgeZoom = useCallback((delta: number) => {
    setZoom((z) => Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, Number((z + delta).toFixed(2)))));
  }, []);

  const params = useSearchParams();
  const [selectedId, setSelectedId] = useState<string | null>(() => {
    const id = params.get(PARAM);
    return id && majors.some((m) => m.id === id) ? id : null;
  });

  const seen = useSyncExternalStore(
    seenStore.subscribe,
    seenStore.getSnapshot,
    seenStore.getServerSnapshot,
  );

  /* Two doors onto the ordered map, and they are not equal.
   *
   * `?y=` is this map's own quiz (`/majors/test`) and is the good one: three
   * channels, scored by a likelihood that can tell the corpus apart.
   *
   * `?j=` is the career quiz's code, kept as a weaker second door so a reader
   * arriving from `/job/test` still gets something. It folds twenty-four
   * answers into six RIASEC means and correlates them against a three-letter
   * Holland code — which cannot separate the 59 majors of 85 that share a code,
   * and prints mechanical, automotive and electrical engineering the same
   * number for everybody. It is a hint, not a ranking, which is why `?y=` wins
   * whenever both are present. */
  const majorsFits = useMemo(() => fitsFromCode(params.get("y")), [params]);

  const you = useMemo(() => {
    if (majorsFits) return null;
    const answers = decodeAnswers(params.get("j"));
    return answers ? riasecProfile(answers) : null;
  }, [params, majorsFits]);

  const fits = useMemo(() => {
    if (majorsFits) return majorsFits;
    if (!you) return null;
    const out = new Map<string, number>();
    for (const m of majors) out.set(m.id, fitPercent(fit(you, profileOf(m.code))));
    return out;
  }, [majorsFits, you, majors]);

  const sections = useMemo(() => {
    const rows = CLUSTERS.map((cluster) => {
      const mine = majors
        .filter((m) => m.cluster === cluster.slug)
        /* Shortest first — see the ordering note in `data/majors/layout.ts`.
         * Lean is the tie-break, so two four-year programmes come out in a
         * meaningful and stable order rather than alphabetically. */
        .sort((a, b) => a.years - b.years || a.lean - b.lean || a.id.localeCompare(b.id));
      /* A section is ranked by the *neighbourhood*, not by its best plate: ten
       * programmes are ten programmes and one outlier should not carry the
       * other nine to the top of the page. With the majors quiz that is the
       * mean of the section's own scores; with the career code it is the
       * correlation against the cluster's mean Holland profile, which is all
       * six numbers can support. */
      const scored = majorsFits
        ? mine.reduce((sum, m) => sum + (majorsFits.get(m.id) ?? 0), 0) / Math.max(1, mine.length)
        : you
          ? fit(you, meanProfile(mine))
          : 0;
      return {
        cluster,
        all: mine,
        rank: scored,
        /* Folded once per section rather than once per row per keystroke. */
        clusterName: fold(`${say(cluster.name, "uz")} ${say(cluster.name, "en")}`),
      };
    });
    return you || majorsFits ? [...rows].sort((a, b) => b.rank - a.rank) : rows;
  }, [majors, you, majorsFits]);

  const visible = useMemo(
    () =>
      sections
        .map((s) => ({
          ...s,
          majors: s.all.filter((major) => matches({ major, clusterName: s.clusterName }, filter)),
        }))
        .filter((s) => s.majors.length > 0),
    [sections, filter],
  );

  /* The board takes a flat list, fed from the grouped sections so the fit
   * ordering they carry survives into it. */
  const shownMajors = useMemo(() => visible.flatMap((s) => s.majors), [visible]);
  const shown = shownMajors.length;

  const select = useCallback((id: string | null) => {
    setSelectedId(id);
    if (id) seenStore.markSeen(id);
    /* `replaceState`, not a router navigation: the corpus is already in memory
     * and re-rendering the route to read the id back out of the URL would throw
     * the filter and the scroll position away for nothing. */
    const url = new URL(window.location.href);
    if (id) url.searchParams.set(PARAM, id);
    else url.searchParams.delete(PARAM);
    window.history.replaceState(null, "", url);
  }, []);

  const selected = selectedId ? (majors.find((m) => m.id === selectedId) ?? null) : null;
  const freeSampleId = majors.find((major) => isMajorClusterFree(major.cluster))?.id ?? null;

  return (
    <>
      {/* **One row, and almost nothing on it.** It was three — title, then
          search beside the length control, then nine subject chips — in a frame
          that is deliberately one viewport tall, so every band of chrome was
          paid for in plates. Length and subjects went behind the filter button
          (`filter-sheet.tsx`), and the lead sentence went with them; it was
          truncating mid-word at the width it was written for.

          Then the rest went too: the search field, the map/list switch and the
          "take the test" link are all off the toolbar for now. The board is the
          only view, so there is nothing to switch between, and what is left up
          here is the title, the filter, how many plates survived it and the
          language — the four things a reader looking at the board needs.

          `flex-wrap` is the whole responsive story: everything fits on one line
          well before 1280px, and below that it breaks by itself rather than by
          a breakpoint someone has to keep true. */}
      <div className="flex shrink-0 flex-wrap items-center gap-x-3 gap-y-2">
        <h1 className="min-w-0 text-lg font-semibold leading-tight tracking-tight">{t("title")}</h1>

        <MajorFilterSheet filter={filter} onChange={setFilter} lang={lang} subjects={SUBJECTS} />

        <div className="ml-auto flex items-center gap-2.5">
          <span className="text-xs tabular-nums text-muted-foreground">
            {shown} {t("found")}
          </span>
          {/* Only shown when the quiz has actually ordered the board. There is
              no pitch in its place: a reader who has not taken the test is
              looking at the map they came for, not at an ad for something
              else. */}
          {you && (
            <span className="hidden items-center gap-1 text-xs font-medium text-primary sm:flex">
              <Sparkle size={12} weight="fill" />
              {t("sortedByFit")}
            </span>
          )}
          <LangSwitch lang={lang} />
        </div>
      </div>
      {/* The frame the career map uses: one card, the content scrolling inside
          it, and no page scroll on desktop.
          The scroller carries no *top* padding, because the section headers
          below stick to its own edge — any padding above the first one is a gap
          plates slide up through. The room they need is their own. */}
      {shown === 0 ? (
        <div className="min-h-0 flex-1 rounded-xl bg-card shadow-sm ring-1 ring-foreground/10">
          <p className="px-4 py-16 text-center text-sm text-muted-foreground">{t("none")}</p>
        </div>
      ) : (
        /* The board brings its own frame — it has to own the scroller so the
           years rail can sit outside it. See `board-view.tsx`. */
        <div className="relative min-h-0 flex-1">
          <BoardView
            majors={shownMajors}
            lang={lang}
            zoom={zoom}
            selectedId={selectedId}
            seen={seen}
            fits={fits}
            onSelect={select}
          />
          {/* Same board-local control as `/job/[field]`: identical corner,
              spacing, surface and button sizes. The percentage resets this
              authored-to-fit board to its full-size view. */}
          <div className="absolute top-3 right-3 z-10 flex items-center gap-1 rounded-lg bg-card/95 p-1 shadow-sm ring-1 ring-foreground/10 backdrop-blur-sm">
            <ZoomButton
              label={t("zoomOut")}
              onClick={() => nudgeZoom(-ZOOM_STEP)}
              disabled={zoom <= ZOOM_MIN}
            >
              <Minus size={13} weight="bold" />
            </ZoomButton>
            <button
              type="button"
              onClick={() => setZoom(1)}
              title={t("zoomReset")}
              className="h-7 min-w-[46px] rounded-md px-1.5 text-xs font-semibold tabular-nums text-muted-foreground hover:bg-surface hover:text-foreground"
            >
              {Math.round(zoom * 100)}%
            </button>
            <ZoomButton
              label={t("zoomIn")}
              onClick={() => nudgeZoom(ZOOM_STEP)}
              disabled={zoom >= ZOOM_MAX}
            >
              <Plus size={13} weight="bold" />
            </ZoomButton>
          </div>
        </div>
      )}

      <Dialog.Root open={!!selected} onOpenChange={(open) => !open && select(null)}>
        <Dialog.Portal>
          <Dialog.Backdrop className="fixed inset-0 z-[100] bg-black/40 duration-200 animate-in fade-in" />
          <Dialog.Popup
            aria-labelledby={selected ? TITLE_ID : undefined}
            className="fixed inset-y-0 right-0 z-[110] flex h-full w-full max-w-xl flex-col overflow-hidden border-l border-border bg-card shadow-2xl outline-none duration-300 animate-in slide-in-from-right"
          >
            {selected && (
              <MajorPanel
                key={selected.id}
                major={selected}
                lang={lang}
                titleId={TITLE_ID}
                fit={fits?.get(selected.id)}
                universities={universities[selected.id] ?? EMPTY}
                onClose={() => select(null)}
                onSelectFreeSample={() => select(freeSampleId)}
              />
            )}
          </Dialog.Popup>
        </Dialog.Portal>
      </Dialog.Root>
    </>
  );
}

/** Mirrors the career map's zoom button exactly. */
function ZoomButton({
  label,
  onClick,
  disabled,
  children,
}: {
  label: string;
  onClick: () => void;
  disabled: boolean;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={label}
      className="grid h-7 w-7 place-items-center rounded-md text-muted-foreground transition-colors hover:bg-surface hover:text-foreground disabled:opacity-35 disabled:hover:bg-transparent"
    >
      {children}
    </button>
  );
}
