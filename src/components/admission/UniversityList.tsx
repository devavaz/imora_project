"use client";

import { useMemo, useState, type ReactNode } from "react";
import Link from "next/link";
import { Dialog } from "@base-ui/react/dialog";
import {
  ArrowUpRight,
  Bookmark,
  CaretDown,
  CaretRight,
  FileText,
  MagnifyingGlass,
  X,
} from "@phosphor-icons/react";

import { cn } from "@/lib/utils";
import {
  COUNTRIES,
  FlagChip,
  type CountryCode,
} from "@/components/admission/country-flags";
import {
  BandScale,
  BookmarkButton,
  CONTROL_ACTIVE,
  CONTROL_BASE,
  CONTROL_QUIET,
  FOCUS_RING,
  useSavedUniversities,
} from "@/components/admission/universities-shared";
import { compareByDeadline, isPastDeadline } from "@/lib/admission/university-deadline";
import type {
  DegreeLevel,
  SourceField,
  UniRow,
  UniSource,
} from "@/lib/admission/university-row";

/**
 * Admission → Universities, as a **list rather than a grid of cards**.
 *
 * The whole value of this screen is comparison: a student is not reading one
 * university, they are asking which of forty they can afford and get into. A
 * card grid answers "tell me about this one" and actively fights the other
 * question — figures land at different x-positions in every card, so nothing
 * can be read down. A list puts every band in one column, every fee in the
 * next, and the eye does the filtering the toolbar cannot.
 *
 * So the columns are the design, and they are held by ONE grid template
 * (`ROW_GRID`) shared by the header row and every data row. Editing the
 * columns in one place and not the other is the only way this screen can
 * break, and sharing the constant is what makes that impossible.
 *
 * ## What is a column and what is not
 *
 * A column is a number or a short label that means the same thing in every
 * row: band, tuition, deadline. Everything a reader would need a sentence for
 * — living costs in context, which programmes, what English proof is taken
 * instead of IELTS — is in a **dialog over the list** (`UniversityDialog`).
 *
 * Over the list, not on a detail page: leaving costs the reader their scroll
 * position, their filters and the comparison they were in the middle of
 * making, and the list stays mounted behind the backdrop with all three
 * intact. And over it rather than *inside* it, which is what this was first
 * built as — an expanding row pushed every row beneath it half a screen down,
 * so looking at one university dismantled the column arrangement the reader
 * was using to choose between them, and closing it returned them somewhere
 * else in the page. The list is an instrument for reading down; nothing that
 * opens should move it.
 *
 * ## The band filter is "my band", not "minimum band"
 *
 * Asking a student for the score they already have and showing what it already
 * opens is the promise of the whole tab. The inverse filter ("universities
 * asking 7.0+") is the same control read backwards and nobody wants it.
 *
 * Data arrives as props from the server (`getUniversities()` in
 * `lib/content/universities.ts`): the researched corpus once `npm run
 * uni:index` has written records, the invented `universities-mock.ts` fixture
 * before that. The sample-data notice below stays until the researched corpus
 * replaces it.
 */

/* ── Formatting ──────────────────────────────────────────────────────── */

const MONTHS = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
];

/**
 * `2027-04-30` → `30 Apr 2027`, parsed from the string.
 *
 * Never `new Date()`: an instant renders as a different calendar day for a
 * reader in Tashkent and one in London, and a locale-formatted date differs
 * between the server and the browser, which is a hydration mismatch. Same rule
 * as `lib/news-core.ts`.
 */
export function formatDeadline(iso: string): string {
  const [y, m, d] = iso.split("-");
  const month = MONTHS[Number(m) - 1];
  if (!month) return iso;
  return `${Number(d)} ${month} ${y}`;
}

/** `4200` → `$4,200`. Grouped by hand — `toLocaleString` is locale-dependent. */
function usd(n: number): string {
  return `$${String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ",")}`;
}

function band(n: number): string {
  return n.toFixed(1);
}

/** Compact comparison mark; the full award name and amount remain beside it or in details. */
function ScholarshipCoverage({ percent }: { percent: number }) {
  return (
    <span
      aria-label={`Covers up to ${percent}% of annual tuition`}
      title={`Covers up to ${percent}% of annual tuition`}
      className="inline-flex h-6 min-w-[46px] items-center justify-center rounded-full bg-brand-primary/10 px-2 text-[12px] font-semibold tabular-nums leading-none text-brand-primary ring-1 ring-inset ring-brand-primary/20"
    >
      {percent}%
    </span>
  );
}

/* ── Columns ─────────────────────────────────────────────────────────── */

/**
 * The one grid template. Mobile keeps flag / name / chevron / bookmark and
 * drops the four comparison cells (`hidden md:flex`), so they take no grid
 * track there and the bookmark still lands in the last column.
 */
const ROW_GRID = cn(
  "grid items-center gap-x-3 grid-cols-[26px_minmax(0,1fr)_14px_36px]",
  "md:gap-x-4 md:grid-cols-[26px_minmax(0,1fr)_52px_116px_116px_104px_14px_36px]",
);

/** Right-aligned numeric cell, desktop only. */
const NUM_CELL = "hidden md:flex flex-col items-end justify-center";

type SortKey = "band" | "tuition" | "deadline" | "name";

const SORTS: Array<{ value: SortKey; label: string }> = [
  { value: "band", label: "IELTS: low to high" },
  { value: "tuition", label: "Tuition: low to high" },
  { value: "deadline", label: "Deadline: soonest" },
  { value: "name", label: "Name A–Z" },
];

const BANDS = ["5.5", "6", "6.5", "7", "7.5"];

/**
 * The degree filter, and why it is a filter rather than a column.
 *
 * A university's bachelor's and master's figures are different numbers on
 * different pages — different band, different fee, different deadline — so
 * the corpus holds them as two rows. Mixed into one list they would put a
 * master's fee directly under a bachelor's fee in the same column, which is
 * the comparison this screen was built to prevent. Filtering to one level
 * keeps every column readable down its length; "Both" is available for a
 * reader looking one university up rather than comparing forty, and labels
 * each row.
 *
 * The default is bachelor's because the reader this page was built for is
 * finishing school. A master's applicant is one click away and knows it.
 */
const DEGREES: Array<{ value: string; label: string }> = [
  { value: "bachelor", label: "Bachelor's" },
  { value: "master", label: "Master's" },
  { value: "all", label: "Both degrees" },
];

const LEVEL_LABEL: Record<DegreeLevel, string> = {
  bachelor: "Bachelor's",
  master: "Master's",
};

/**
 * The level pill, and why it only exists under "Both degrees".
 *
 * Filtered to one level the pill would fire on every row and say nothing —
 * that is the case the meta line handles, quietly. Under "Both" the list
 * holds two rows per university that differ in nothing the eye catches, and
 * the reader comparing a fee against the row above it has to know which fee
 * they are looking at before they read it. So the pill rides at the name,
 * where the eye lands first, and the two levels take different colours: the
 * master's rows can be picked out of the column without reading a word.
 */
const LEVEL_PILL =
  "shrink-0 rounded-full px-1.5 py-[3px] text-[10px] font-semibold uppercase leading-none tracking-wide ring-1 ring-inset";

const LEVEL_PILL_TONE: Record<DegreeLevel, string> = {
  bachelor: "bg-foreground/[0.06] text-muted-foreground ring-foreground/10",
  master: "bg-brand-primary/10 text-brand-primary ring-brand-primary/20",
};

/* ── Controls ────────────────────────────────────────────────────────── */

function Select({
  value,
  onChange,
  options,
  ariaLabel,
}: {
  value: string;
  onChange: (v: string) => void;
  options: Array<{ value: string; label: string }>;
  ariaLabel: string;
}) {
  return (
    /* A minimum width, because these are native selects: the browser sizes one
       to its longest option and then a crowded flex row squeezes it until
       "Bachelor's" renders as "Bachelo". Four controls plus the search box
       stopped fitting on one line the day the degree filter arrived. */
    <div className="group relative min-w-[136px]">
      <select
        aria-label={ariaLabel}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className={cn(
          CONTROL_BASE,
          CONTROL_QUIET,
          "h-10 w-full appearance-none pl-4 pr-9 text-foreground active:scale-100",
        )}
      >
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
      <CaretDown className="pointer-events-none absolute right-3.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground/70 transition-colors group-hover:text-foreground" />
    </div>
  );
}

/* ── Row ─────────────────────────────────────────────────────────────── */

function Row({
  uni,
  today,
  showLevel,
  onOpen,
  saved,
  onToggleSaved,
}: {
  uni: UniRow;
  today: string;
  /** True only under "Both degrees", where a row is a level and not a university. */
  showLevel: boolean;
  onOpen: () => void;
  saved: boolean;
  onToggleSaved: () => void;
}) {
  const country = COUNTRIES[uni.country];
  const past = isPastDeadline(uni.deadline, today);

  return (
    <li>
      {/* The hit target covers the row and stays a *sibling* of the bookmark
          rather than its parent: a button inside a button is invalid and
          swallows the inner click. */}
      <div className="relative">
        <button
          type="button"
          onClick={onOpen}
          aria-haspopup="dialog"
          className={cn(
            "absolute inset-0 z-0 cursor-pointer rounded-xl transition-colors",
            "hover:bg-black/[0.02]",
            FOCUS_RING,
          )}
        >
          {/* Two rows of the same university would otherwise read out as the
              same link. */}
          <span className="sr-only">
            Details for {uni.name}
            {showLevel && `, ${LEVEL_LABEL[uni.level]}`}
          </span>
        </button>

        <div
          className={cn(
            ROW_GRID,
            "pointer-events-none relative z-10 px-3 py-3 md:px-4",
          )}
        >
          <FlagChip code={uni.country} className="h-[17px] w-[26px]" />

          <div className="min-w-0">
            <div className="flex min-w-0 items-center gap-2">
              <span className="truncate text-[14px] font-semibold leading-snug tracking-tight text-foreground">
                {uni.name}
              </span>
              {showLevel && (
                <span className={cn(LEVEL_PILL, LEVEL_PILL_TONE[uni.level])}>
                  {LEVEL_LABEL[uni.level]}
                </span>
              )}
            </div>
            {/* Filtered to one degree the level stays down here, a quiet
                confirmation of the control the reader already set. It moves up
                to the pill under "Both degrees" and comes out of this line —
                printed in both places it is just noise in one of them. */}
            <p className="mt-0.5 truncate text-[12px] leading-snug text-muted-foreground">
              {uni.city}, {country.name} ·{" "}
              {uni.type === "public" ? "Public" : "Private"}
              {!showLevel && ` · ${LEVEL_LABEL[uni.level]}`}
            </p>
            {/* Phone: the columns collapse into one meta line rather than
              vanishing — the numbers are why the reader is here. */}
            <p className="mt-1 truncate text-[12px] tabular-nums text-muted-foreground md:hidden">
              IELTS {band(uni.band)}
              {uni.altProof.length > 0 && " or alt."} · {usd(uni.tuition.usd)}
              /yr ·{" "}
              {uni.scholarship
                ? `${uni.scholarship.coveragePercent}% scholarship`
                : "No scholarship listed"}{" "}
              · {formatDeadline(uni.deadline)}
              {past && " (passed)"}
            </p>
          </div>

          {/* The alternative-proof marker is a footnote on the band, not a badge
            on the name. Sorted by band — where it belongs — the low-band rows
            are *exactly* the ones that take an alternative, so a chip up in the
            name row fired on nearly every visible row and stopped meaning
            anything. Under the number it qualifies it still reads down the
            column, and the filter beside "Saved" is what makes it actionable. */}
          <div className={NUM_CELL}>
            <span className="text-[15px] font-semibold tabular-nums leading-none text-foreground">
              {band(uni.band)}
            </span>
            {uni.altProof.length > 0 && (
              <span className="mt-1 text-[10px] font-medium leading-none text-brand-wine">
                or alt.
              </span>
            )}
          </div>

          <div className={NUM_CELL}>
            <span className="text-[14px] font-semibold tabular-nums leading-none text-foreground">
              {usd(uni.tuition.usd)}
            </span>
            <span className="mt-1 max-w-full truncate text-[11px] leading-none text-muted-foreground/70">
              {uni.tuition.local}
            </span>
          </div>

          <div className={NUM_CELL}>
            {uni.scholarship ? (
              <>
                <ScholarshipCoverage percent={uni.scholarship.coveragePercent} />
                <span className="mt-1 max-w-full truncate text-[11px] leading-none text-muted-foreground/70">
                  {uni.scholarship.name}
                </span>
              </>
            ) : (
              <span className="text-[11px] leading-tight text-muted-foreground/60">
                Not listed
              </span>
            )}
          </div>

          {/* A passed deadline is struck through and labelled, not printed as
              though it were upcoming. Four rows were doing exactly that, and
              the column header says "Deadline" — a reader scanning down it has
              no way to tell an expired date from a future one unless the row
              says so. */}
          <div className={NUM_CELL}>
            <span
              className={cn(
                "text-[12.5px] tabular-nums leading-none",
                past ? "text-muted-foreground/60 line-through" : "text-foreground/80",
              )}
            >
              {formatDeadline(uni.deadline)}
            </span>
            {past && (
              <span className="mt-1 text-[10px] font-medium leading-none text-muted-foreground">
                passed
              </span>
            )}
          </div>

          {/* Points right, and never turns. A caret that rotates is the
              signature of a disclosure — it promises the thing it reveals will
              appear below, in the list, where the reader is looking. This one
              opens a dialog over the list, so it is the "goes somewhere"
              chevron instead, and has no state to show. */}
          <CaretRight
            aria-hidden
            className="h-3.5 w-3.5 text-muted-foreground/40"
          />

          <BookmarkButton
            saved={saved}
            onToggle={onToggleSaved}
            label={uni.name}
            className="pointer-events-auto relative z-20"
          />
        </div>
      </div>
    </li>
  );
}

/**
 * One university's detail, over the list rather than inside it.
 *
 * The list is a comparison instrument: one grid template, every band in a
 * column, every fee in the next, read *down*. An expanding row broke exactly
 * that — opening one pushed every row under it half a screen away, so the act
 * of looking at a university destroyed the arrangement the reader was using to
 * choose between them, and closing it dropped them somewhere else in the page.
 *
 * A dialog keeps the original argument (the list stays mounted behind it, with
 * its scroll position, its filters and its sort intact — none of which a detail
 * *page* would preserve) and drops the part that did not work. Nothing moves.
 *
 * One instance at the list level, not one per row: a dialog per row is a
 * thousand portals and a thousand focus traps for a reader who can only ever
 * open one.
 *
 * It renders only when a university is open, which keeps the citation list
 * correct for free — `DetailPanel` owns that state, so closing unmounts it and
 * the next university opens with its sources folded away.
 */
function UniversityDialog({
  uni,
  today,
  onClose,
}: {
  uni: UniRow | null;
  today: string;
  onClose: () => void;
}) {
  const country = uni ? COUNTRIES[uni.country] : null;

  return (
    <Dialog.Root
      open={uni !== null}
      onOpenChange={(next) => {
        if (!next) onClose();
      }}
    >
      <Dialog.Portal>
        <Dialog.Backdrop className="fixed inset-0 z-[100] bg-black/40 backdrop-blur-[2px] duration-200 animate-in fade-in" />
        {/* Bottom sheet on a phone, centred card above it. A centred dialog on
            a 430px screen either floats with dead space under it or is a
            full-screen takeover pretending to be a card; the sheet is the
            shape a phone already uses for "more about this row". */}
        <Dialog.Popup className="fixed inset-x-0 bottom-0 z-[110] flex max-h-[88vh] flex-col overflow-hidden rounded-t-2xl bg-background shadow-2xl outline-none duration-200 animate-in fade-in slide-in-from-bottom-4 sm:inset-x-auto sm:bottom-auto sm:left-1/2 sm:top-1/2 sm:w-[calc(100%-3rem)] sm:max-w-xl sm:-translate-x-1/2 sm:-translate-y-1/2 sm:rounded-2xl sm:slide-in-from-bottom-0 sm:zoom-in-95">
          {uni && country && (
            <>
              {/* The row is behind the backdrop now, so the identity it was
                  carrying has to be restated here — otherwise the panel opens
                  with five labelled figures and no name on them. */}
              <header className="flex items-start gap-3 border-b border-border/50 px-5 py-4 pr-14">
                <FlagChip
                  code={uni.country}
                  className="mt-0.5 h-[17px] w-[26px] flex-none"
                />
                <div className="min-w-0">
                  <Dialog.Title className="text-[15px] font-semibold leading-snug tracking-tight text-foreground">
                    {uni.name}
                  </Dialog.Title>
                  <Dialog.Description className="mt-0.5 text-[12px] leading-snug text-muted-foreground">
                    {uni.city}, {country.name} ·{" "}
                    {uni.type === "public" ? "Public" : "Private"} ·{" "}
                    {LEVEL_LABEL[uni.level]}
                  </Dialog.Description>
                </div>
              </header>

              <Dialog.Close
                className={cn(
                  "absolute right-4 top-4 flex h-8 w-8 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-black/[0.04] hover:text-foreground",
                  FOCUS_RING,
                )}
              >
                <X className="h-4 w-4" />
                <span className="sr-only">Close</span>
              </Dialog.Close>

              <div className="min-h-0 flex-1 overflow-y-auto px-5 pb-5">
                <DetailPanel uni={uni} today={today} id={`uni-${uni.id}-detail`} />
              </div>
            </>
          )}
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

/**
 * The body of the dialog: what the columns cannot carry.
 *
 * A component rather than a branch inside `UniversityDialog` because it owns
 * state — the citation list — and mounting it with the dialog is what makes
 * that state correct for free: closing unmounts it, so the next university
 * opens with its sources folded away. The alternative, an effect resetting a
 * flag the parent holds, is a cascading render to express "this belongs here".
 *
 * Carries no padding or indent of its own any more. It used to be inset to
 * clear the row's flag and bookmark columns (`md:pl-[54px]`), which was the
 * panel apologising for sitting inside a grid it was not part of; the dialog
 * gives it a plain box and the measurements went with the row.
 */
function DetailPanel({ uni, today, id }: { uni: UniRow; today: string; id: string }) {
  const country = COUNTRIES[uni.country];
  const sourcesId = `${id}-sources`;
  const [showSources, setShowSources] = useState(false);

  return (
    <div id={id}>
      <dl className="divide-y divide-border/40">
        {/* One coloured figure per section, and only the figure the section is
            about: the band that decides whether the reader is eligible, the
            money a scholarship gives back, the deadline that expires. Colour
            here is a pointer, not decoration — tint the whole panel and every
            number is emphasised, which is the same as none being. The prose
            around each one stays muted so the eye lands on the number first. */}
        <PanelRow label="Entry">
          <p className="text-[14px] leading-snug text-foreground">
            <span className="font-semibold tabular-nums text-brand-primary">
              IELTS {band(uni.band)}
            </span>{" "}
            <span className="text-muted-foreground">
              overall, or anything above it
            </span>
          </p>
          <div className="mt-2.5 max-w-[300px]">
            <BandScale required={uni.band} />
          </div>
          <p className="mt-2.5 text-[12.5px] leading-relaxed text-muted-foreground">
            {uni.altProof.length > 0
              ? `Also accepts ${uni.altProof.join(", ")}.`
              : "No alternative to IELTS."}{" "}
            {uni.acceptance != null
              ? `Takes ${uni.acceptance}% of applicants.`
              : "Acceptance rate not published."}
          </p>
        </PanelRow>

        <PanelRow label="Scholarship">
          {uni.scholarship ? (
            <div className="flex items-start gap-2.5">
              <ScholarshipCoverage percent={uni.scholarship.coveragePercent} />
              <p className="min-w-0 text-[14px] leading-snug text-foreground">
                <span className="font-semibold">{uni.scholarship.name}</span>{" "}
                <span className="text-muted-foreground">
                  offers up to{" "}
                  <span className="font-semibold tabular-nums text-brand-primary">
                    {uni.scholarship.local}
                  </span>
                  .
                </span>
              </p>
            </div>
          ) : (
            <p className="text-[12.5px] leading-relaxed text-muted-foreground">
              No broadly available university scholarship was published in
              this record.
            </p>
          )}
        </PanelRow>

        {/* The figure the columns cannot carry, and the reason this row
            opens at all: tuition alone decides nothing. Twelve months of
            living beside it reorders the shortlist — a €0 fee in an
            expensive city loses to a paid one in a cheap country, and the
            bar is what makes that swap visible without arithmetic. */}
        <PanelRow label="First year">
          <p className="text-[14px] leading-snug text-foreground">
            <span className="font-semibold tabular-nums">
              {usd(uni.tuition.usd + uni.livingUsd * 12)}
            </span>{" "}
            <span className="text-muted-foreground">
              tuition plus twelve months of living
            </span>
          </p>
          <CostBar tuition={uni.tuition.usd} living={uni.livingUsd * 12} />
          {/* The two figures are the bar's legend, so each carries the dot
              of the segment it fills — otherwise the reader has to guess
              which end of the bar is rent. The tuition figure takes the
              segment's own colour for the same reason the dot does; living
              stays in ink, because its segment is the grey one and a legend
              that does not match its bar is worse than no legend. */}
          <p className="mt-2.5 flex flex-wrap gap-x-4 gap-y-1 text-[12.5px] leading-relaxed text-muted-foreground">
            <span className="inline-flex items-center gap-1.5">
              <span
                aria-hidden
                className="h-1.5 w-1.5 shrink-0 rounded-full bg-brand-primary"
              />
              Tuition{" "}
              <span className="font-semibold tabular-nums text-brand-primary">
                {usd(uni.tuition.usd)}
              </span>
              <span className="tabular-nums">({uni.tuition.local})</span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span
                aria-hidden
                className="h-1.5 w-1.5 shrink-0 rounded-full bg-foreground/20"
              />
              Living{" "}
              <span className="font-semibold tabular-nums text-foreground">
                {usd(uni.livingUsd)}
              </span>
              a month
            </span>
          </p>
        </PanelRow>

        <PanelRow label="Dates">
          {/* Amber rather than the brand green, because this is the one figure
              on the panel that expires. Green reads as "you have this" — the
              band you clear, the money you are given — and a deadline is the
              opposite of a reassurance. It is the page's existing caution
              colour, the same one the unverified-data notice wears. */}
          {isPastDeadline(uni.deadline, today) ? (
            /* The sentence below is a claim, and on an expired row it is a
               false one — this is the whole defect, stated in words rather
               than implied by a number. Say it has gone and send the reader
               to the only page that can tell them what replaced it. */
            <p className="text-[14px] leading-snug text-foreground">
              <span className="font-semibold tabular-nums text-muted-foreground line-through">
                {formatDeadline(uni.deadline)}
              </span>{" "}
              <span className="text-muted-foreground">
                has passed — check the university&apos;s own page for the next intake.
              </span>
            </p>
          ) : (
            <p className="text-[14px] leading-snug text-foreground">
              <span className="font-semibold tabular-nums text-amber-700 dark:text-amber-400">
                {formatDeadline(uni.deadline)}
              </span>{" "}
              <span className="text-muted-foreground">
                is the next application deadline
              </span>
            </p>
          )}
          <p className="mt-2 text-[12.5px] leading-relaxed text-muted-foreground">
            Studies start in{" "}
            <span className="font-medium text-foreground">{uni.intake}</span>
            , taught in{" "}
            <span className="font-medium text-foreground">
              {uni.language}
            </span>
            .
          </p>
        </PanelRow>

        <PanelRow label="Programmes">
          <div className="flex flex-wrap gap-1.5">
            {uni.programs.map((p) => (
              <span
                key={p.name}
                className="rounded-full px-2.5 py-1 text-[12px] font-medium text-foreground/75 shadow-[0_0_0_1px_rgb(0_0_0/0.08)]"
              >
                {p.name}
              </span>
            ))}
          </div>
        </PanelRow>
      </dl>

      <div className="mt-4 flex flex-wrap items-center gap-2">
        {uni.packageSlug && (
          <Link
            href={`/admission/packages/${uni.packageSlug}`}
            className={cn(
              CONTROL_BASE,
              "h-9 bg-brand-primary px-4 font-semibold text-white hover:bg-brand-wine",
            )}
          >
            How to apply to {country.name}
          </Link>
        )}
        <a
          href={uni.website}
          target="_blank"
          rel="noopener noreferrer"
          className={cn(CONTROL_BASE, CONTROL_QUIET, "h-9 px-4")}
        >
          University site
          <ArrowUpRight className="h-3.5 w-3.5" />
        </a>

        {/* Every figure above is only as good as the page it came from, and
            a reader who is about to spend a year's salary on an application
            is exactly the reader who should be able to check one. The
            button is a peer of the two links rather than a footnote: it is
            the answer to "says who", which is a question about the whole
            panel. Sample rows have no citations and get the honest label
            instead — a "Sources" button that opens an empty list would be
            the worst of both. */}
        {uni.sources && uni.sources.length > 0 ? (
          <button
            type="button"
            onClick={() => setShowSources((v) => !v)}
            aria-expanded={showSources}
            aria-controls={sourcesId}
            className={cn(
              CONTROL_BASE,
              showSources ? CONTROL_ACTIVE : CONTROL_QUIET,
              "h-9 px-4",
            )}
          >
            <FileText className="h-3.5 w-3.5" />
            Sources
            <span className="tabular-nums opacity-60">
              {uni.sources.length}
            </span>
          </button>
        ) : (
          <span className="text-[12px] text-muted-foreground/70">
            Sample figures — not yet verified
          </span>
        )}
      </div>

      {showSources && uni.sources && (
        <SourceList id={sourcesId} sources={uni.sources} />
      )}
    </div>
  );
}

/** What each citation is evidence *for*, in the panel's own words. */
const SOURCE_FIELD_LABELS: Record<SourceField, string> = {
  band: "Entry",
  altProof: "Alternatives",
  tuition: "Tuition",
  scholarship: "Scholarship",
  living: "Living",
  deadline: "Deadline",
  intake: "Intake",
  language: "Teaching",
  acceptance: "Acceptance",
  programs: "Programmes",
};

/**
 * The citations behind one university, as pages a reader can open.
 *
 * Each row leads with the figures the page backs, because that is the question
 * being asked — not "what did you read" but "where does the fee come from".
 * The host is printed beside the title for the same reason the research
 * pipeline refuses an uncited fee: `tum.de` and `study-abroad-blog.com` are
 * different claims, and the reader can only tell them apart if the domain is
 * on screen.
 */
function SourceList({ id, sources }: { id: string; sources: UniSource[] }) {
  return (
    <ul id={id} className="mt-3 space-y-2 border-t border-border/40 pt-3">
      {sources.map((source) => (
        <li key={source.url}>
          <a
            href={source.url}
            target="_blank"
            rel="noopener noreferrer"
            className={cn(
              "group flex flex-wrap items-baseline gap-x-2 gap-y-0.5 rounded-lg py-0.5 text-[12.5px] leading-snug",
              FOCUS_RING,
            )}
          >
            <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground/60">
              {source.fields
                .map((f) => SOURCE_FIELD_LABELS[f] ?? f)
                .join(" · ")}
            </span>
            <span className="text-foreground group-hover:underline">
              {source.title}
            </span>
            <span className="text-muted-foreground/70">
              {hostOf(source.url)}
            </span>
            <span className="tabular-nums text-muted-foreground/50">
              checked {formatDeadline(source.checked)}
            </span>
            <ArrowUpRight className="h-3 w-3 shrink-0 text-muted-foreground/50" />
          </a>
        </li>
      ))}
    </ul>
  );
}

/** `https://www.tum.de/en/fees` → `tum.de`. Never throws on a bad string. */
function hostOf(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
}

/**
 * One line of the panel: a label in its own column, the answer beside it.
 *
 * The panel reads **down**, not across. Three side-by-side blocks made the
 * reader's eye jump left-right-left through three unrelated subjects at the
 * same size and weight, which is the card grid this whole screen was built to
 * avoid, rebuilt inside one row. A label column instead gives every answer the
 * same starting x — the reader scans the labels once and stops at the one they
 * came for — and the answers can be as long as they need to be, because
 * nothing is sharing their width.
 *
 * Each answer is one sentence with its figure bolded inside it, rather than a
 * number stacked over a caption: the numbers here are only meaningful with
 * their unit attached ("6.5 overall", "$14,150 for the first year"), and a
 * sentence carries the unit for free.
 */
function PanelRow({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="grid gap-x-6 gap-y-1.5 py-3.5 sm:grid-cols-[92px_minmax(0,1fr)]">
      <dt className="pt-0.5 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground/60">
        {label}
      </dt>
      <dd className="min-w-0">{children}</dd>
    </div>
  );
}

/**
 * Where the first year's money actually goes, as one bar.
 *
 * A student reading "$350 tuition" concludes Germany is cheap; the bar shows
 * that fee as the sliver it is against twelve months of Munich rent. The
 * tuition segment keeps a 3px floor so it never disappears entirely — a
 * segment with no width reads as missing data rather than as a small number.
 */
function CostBar({ tuition, living }: { tuition: number; living: number }) {
  const total = tuition + living;
  const tuitionPct = total > 0 ? (tuition / total) * 100 : 0;

  return (
    <div
      className="mt-2.5 flex h-2 max-w-[300px] overflow-hidden rounded-full bg-secondary"
      aria-hidden
    >
      <span
        className="min-w-[3px] bg-brand-primary"
        style={{ width: `${tuitionPct}%` }}
      />
      <span className="flex-1 bg-foreground/[0.12]" />
    </div>
  );
}

/* ── List ────────────────────────────────────────────────────────────── */

export function UniversityList({
  universities,
  sample,
  today,
}: {
  /** The corpus, loaded on the server — see `lib/content/universities.ts`. */
  universities: UniRow[];
  /** True while the list is running on the invented sample fixture. */
  sample: boolean;
  /**
   * Today, as `YYYY-MM-DD`, computed on the **server** and passed down.
   *
   * Never `new Date()` in here. This component is server-rendered and then
   * hydrated, so a date read in the browser can disagree with the one the
   * HTML was built with — a reader in Tashkent at 02:00 is on tomorrow while
   * the server is still on yesterday, and React tears the tree down and
   * re-renders it. Same rule `formatDeadline` above follows, and `news-core`.
   */
  today: string;
}) {
  const [query, setQuery] = useState("");
  const [country, setCountry] = useState("all");
  const [myBand, setMyBand] = useState("all");
  const [degree, setDegree] = useState("bachelor");
  const [sort, setSort] = useState<SortKey>("band");
  const [savedOnly, setSavedOnly] = useState(false);
  const [altOnly, setAltOnly] = useState(false);
  const [openId, setOpenId] = useState<string | null>(null);

  const { saved, toggle } = useSavedUniversities();

  const countries = useMemo(() => {
    const counts = new Map<CountryCode, number>();
    /* Counted after the degree filter — a country pill reading "Germany (12)"
       that shows six rows when clicked is worse than no count. */
    for (const u of universities) {
      if (degree !== "all" && u.level !== degree) continue;
      counts.set(u.country, (counts.get(u.country) ?? 0) + 1);
    }
    return [...counts.entries()]
      .map(([code, count]) => ({ code, name: COUNTRIES[code].name, count }))
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [universities, degree]);

  /* The corpus holds a row per university *per level*, so the headline count
     is distinct universities — otherwise researching master's entry at a
     university already listed would advertise it as a new university. */
  const universityCount = useMemo(
    () => new Set(universities.map((u) => u.name)).size,
    [universities],
  );

  /* Nothing at this level *at all* — as opposed to nothing matching the rest
     of the toolbar. The two need different empty states. */
  const noRowsAtLevel =
    degree !== "all" && !universities.some((u) => u.level === degree);

  const rows = useMemo(() => {
    const q = query.trim().toLowerCase();
    const ceiling = myBand === "all" ? null : Number(myBand);

    const list = universities.filter((u) => {
      if (degree !== "all" && u.level !== degree) return false;
      if (savedOnly && !saved.includes(u.id)) return false;
      if (altOnly && u.altProof.length === 0) return false;
      if (country !== "all" && u.country !== country) return false;
      if (ceiling != null && u.band > ceiling) return false;
      if (!q) return true;
      return (
        u.name.toLowerCase().includes(q) ||
        u.city.toLowerCase().includes(q) ||
        COUNTRIES[u.country].name.toLowerCase().includes(q) ||
        u.programs.some((p) => p.name.toLowerCase().includes(q))
      );
    });

    return [...list].sort((a, b) => {
      switch (sort) {
        case "band":
          return a.band - b.band || a.name.localeCompare(b.name);
        case "tuition":
          return a.tuition.usd - b.tuition.usd || a.name.localeCompare(b.name);
        /* Expired rows sink — the rule and its reasoning live in
           `university-deadline.ts`, where a test can actually select it. */
        case "deadline":
          return compareByDeadline(a, b, today);
        default:
          return a.name.localeCompare(b.name);
      }
    });
  }, [universities, degree, query, country, myBand, sort, savedOnly, altOnly, saved, today]);

  const reset = () => {
    setQuery("");
    setCountry("all");
    setMyBand("all");
    setSavedOnly(false);
    setAltOnly(false);
    /* The degree is deliberately NOT reset. It is the reader saying which
       list they are in, not a filter narrowing one — clearing it would drop a
       master's applicant back into school-leaver rows. */
  };

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-[26px] font-semibold leading-tight tracking-tight text-foreground">
          Universities
        </h1>
        <p className="mt-1.5 max-w-xl text-[14px] leading-relaxed text-muted-foreground">
          Where your IELTS band already gets you in. Entry requirement, tuition
          and next deadline for {universityCount}{" "}
          {universityCount === 1 ? "university" : "universities"},
          bachelor&rsquo;s and master&rsquo;s, in one column each.
        </p>
      </div>

      {/* The notice is driven by the loader, not by a flag someone has to
          remember to flip: `getUniversities()` reports "sample" only while the
          researched corpus is empty, and the page's `robots.noindex` reads the
          same value. A researched row carries its own citations instead —
          "Sources" in the expanded panel. */}
      {sample && (
        <p className="rounded-xl bg-amber-500/10 px-3.5 py-2.5 text-[12px] leading-relaxed text-amber-700">
          <span className="font-semibold">Sample data.</span> Bands, fees and
          deadlines below are placeholders for the layout — not yet verified
          against each university.
        </p>
      )}

      {/* Toolbar. The search sits on its own row at every width and the
          controls flow beneath it, left-aligned. Side by side, the six
          controls plus the field are ~1,100px against the ~950px this column
          actually gets, so the row wrapped: the field was squeezed until its
          placeholder clipped mid-word, and the overflow hung as a short
          right-aligned block under nothing. Wrapping from the left keeps a
          second row reading as a continuation of the first. */}
      <div className="space-y-2.5">
        <div className="relative">
          <MagnifyingGlass className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground/50" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search university, city or programme…"
            className={cn(
              "h-10 w-full rounded-full bg-card pl-11 pr-4 text-[13px] text-foreground",
              "shadow-[0_0_0_1px_rgb(0_0_0/0.06)] transition-shadow",
              "placeholder:text-muted-foreground/60 hover:shadow-[0_0_0_1px_rgb(0_0_0/0.14)]",
              FOCUS_RING,
            )}
          />
        </div>

        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:flex lg:flex-wrap lg:items-center">
          <Select
            ariaLabel="Show bachelor's or master's entry"
            value={degree}
            onChange={setDegree}
            options={DEGREES}
          />
          <Select
            ariaLabel="Filter by country"
            value={country}
            onChange={setCountry}
            options={[
              { value: "all", label: "All countries" },
              ...countries.map((c) => ({
                value: c.code,
                label: `${c.name} (${c.count})`,
              })),
            ]}
          />
          <Select
            ariaLabel="Filter by the IELTS band you already have"
            value={myBand}
            onChange={setMyBand}
            options={[
              { value: "all", label: "Any band" },
              ...BANDS.map((b) => ({
                value: b,
                label: `My band ${Number(b).toFixed(1)}`,
              })),
            ]}
          />
          <Select
            ariaLabel="Sort universities"
            value={sort}
            onChange={(v) => setSort(v as SortKey)}
            options={SORTS}
          />
          <button
            type="button"
            onClick={() => setAltOnly((v) => !v)}
            aria-pressed={altOnly}
            title="Universities that accept a test other than IELTS"
            className={cn(
              CONTROL_BASE,
              "h-10 px-3.5",
              altOnly ? CONTROL_ACTIVE : CONTROL_QUIET,
            )}
          >
            IELTS alternative
          </button>
          <button
            type="button"
            onClick={() => setSavedOnly((v) => !v)}
            aria-pressed={savedOnly}
            className={cn(
              CONTROL_BASE,
              "h-10 px-3.5",
              savedOnly ? CONTROL_ACTIVE : CONTROL_QUIET,
            )}
          >
            <Bookmark
              className={cn("h-3.5 w-3.5", saved.length > 0 && "fill-current")}
            />
            Saved
            <span className="tabular-nums opacity-60">{saved.length}</span>
          </button>
        </div>
      </div>

      <div className="flex items-baseline justify-between gap-4">
        {/* With one degree selected a row *is* a university and says so. With
            both, it is not — two rows can be the same university — and a count
            that still said "universities" would be a wrong number, not a loose
            word. */}
        <span className="text-[12px] tabular-nums text-muted-foreground">
          {degree === "all"
            ? `${rows.length} listings · ${new Set(rows.map((r) => r.name)).size} universities`
            : `${rows.length} ${rows.length === 1 ? "university" : "universities"}`}
        </span>
        {(query ||
          country !== "all" ||
          myBand !== "all" ||
          savedOnly ||
          altOnly) && (
          <button
            type="button"
            onClick={reset}
            className={cn(
              "cursor-pointer text-[12px] font-medium text-muted-foreground underline-offset-4 hover:text-foreground hover:underline",
              FOCUS_RING,
            )}
          >
            Clear filters
          </button>
        )}
      </div>

      {rows.length === 0 ? (
        <div className="pane px-6 py-16 text-center">
          {/* An empty master's list is not a filter that matched nothing — it
              is a level the corpus has not been researched at yet, and telling
              the reader to "try another country" would send them hunting for a
              row that does not exist anywhere. */}
          <p className="text-[15px] font-semibold text-foreground">
            {savedOnly && saved.length === 0
              ? "Nothing saved yet"
              : noRowsAtLevel
                ? `No ${LEVEL_LABEL[degree as DegreeLevel].toLowerCase()} entry yet`
                : "No universities match"}
          </p>
          <p className="mx-auto mt-1.5 max-w-sm text-[13px] leading-relaxed text-muted-foreground">
            {savedOnly && saved.length === 0
              ? "Tap the bookmark on any row to keep it here for later."
              : noRowsAtLevel
                ? "This list is being researched one degree level at a time. Switch the degree back to see what is ready."
                : "Try another country, another degree, or raise the band filter."}
          </p>
          <button
            type="button"
            onClick={() => {
              reset();
              if (noRowsAtLevel) setDegree("bachelor");
            }}
            className={cn(
              CONTROL_BASE,
              "mt-6 h-9 bg-brand-primary px-4 font-semibold text-white hover:bg-brand-wine",
            )}
          >
            {noRowsAtLevel ? "Back to bachelor\u2019s" : "Clear filters"}
          </button>
        </div>
      ) : (
        <div className="pane overflow-hidden">
          {/* Column header — the same template as every row, so the labels sit
              exactly above the values they name. Desktop only: on a phone the
              columns are a meta line, which needs no header. */}
          <div
            className={cn(
              ROW_GRID,
              "hidden border-b border-border/50 px-4 py-2.5 md:grid",
            )}
          >
            <span aria-hidden />
            <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground/60">
              University
            </span>
            <span className="text-right text-[11px] font-semibold uppercase tracking-wider text-muted-foreground/60">
              IELTS
            </span>
            <span className="text-right text-[11px] font-semibold uppercase tracking-wider text-muted-foreground/60">
              Tuition / yr
            </span>
            <span className="text-right text-[11px] font-semibold uppercase tracking-wider text-muted-foreground/60">
              Scholarship
            </span>
            <span className="text-right text-[11px] font-semibold uppercase tracking-wider text-muted-foreground/60">
              Deadline
            </span>
            <span aria-hidden />
            <span aria-hidden />
          </div>

          <ul className="divide-y divide-border/40">
            {rows.map((uni) => (
              <Row
                key={uni.id}
                uni={uni}
                today={today}
                showLevel={degree === "all"}
                onOpen={() => setOpenId(uni.id)}
                saved={saved.includes(uni.id)}
                onToggleSaved={() => toggle(uni.id)}
              />
            ))}
          </ul>
        </div>
      )}

      {/* Resolved against the *filtered* rows, so a university the reader
          filters out from another tab cannot stay open over a list that no
          longer contains it — `find` returns undefined and the dialog closes
          itself rather than showing a row that is no longer there. */}
      <UniversityDialog
        uni={rows.find((r) => r.id === openId) ?? null}
        today={today}
        onClose={() => setOpenId(null)}
      />

      <p className="text-[12px] leading-relaxed text-muted-foreground/60">
        Bands are the published minimum for international applicants and move
        every intake. Always confirm on the university&apos;s own site before
        you apply.
      </p>
    </div>
  );
}
