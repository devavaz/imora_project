"use client";

import { useEffect, useMemo, useState, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { Dialog } from "@base-ui/react/dialog";
import {
  ArrowUpRight,
  Bookmark,
  CaretDown,
  Check,
  Plus,
  CaretRight,
  ChatCircleDots,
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
import { compareByDeadline, deadlineView } from "@/lib/admission/university-deadline";
import { MAX_APPLICATIONS } from "@/lib/admission/applications";
import { useApplications } from "@/lib/admission/applications-store";
import { useAuth } from "@/context/AuthContext";
import { telegramChatUrl } from "@/lib/telegram";
import { fetchUniversities, universitiesUrl } from "@/components/admission/universities-api";
import {
  clearsBand,
  entryLabel,
  type DegreeLevel,
  type SourceField,
  type UniListRow,
  type UniSource,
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
 * Data arrives as props (`UniversitiesGate`: the static page's six-row
 * preview, or a Pro reader's full list from `/api/admission/universities`),
 * trimmed by `toListRow` — every row without its citations, which the dialog
 * fetches for the one university it shows. The researched corpus once `npm run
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

/**
 * Tuition is researched as an annual figure; the list shows it per semester,
 * the unit a student is actually billed in. Two semesters a year.
 */
function perSemesterUsd(annual: number): string {
  return usd(annual / 2);
}

/**
 * The local figure, per semester — `"NT$107,166 / year"` → `"NT$53,583 / sem"`.
 *
 * `local` is the university's own wording, and much of it is not a clean
 * annual figure — "₩4,500,000 first year incl entry", "$17,760 + $120
 * orientation". Halving one of those would invent a number the university
 * never published, so only three shapes are touched:
 *
 * - already per semester ("€726.72 / semester") — shown as it stands;
 * - a plain amount, currency before or after, optionally "/ (academic) year"
 *   — halved;
 * - anything else — the annual text, labelled as annual, so it never sits
 *   unmarked under a per-semester dollar figure.
 */
function perSemesterLocal(local: string): string {
  const text = local.trim();
  if (/\bsem(ester)?\b/i.test(text)) return text;
  const YEAR = String.raw`(?:\s*\/\s*(?:academic\s+)?year)?`;
  const NUM = String.raw`([\d,]+(?:\.\d+)?)`;
  const before = new RegExp(String.raw`^(from\s+)?([A-Z]{0,3}[$€¥₩£]?)(\s?)` + NUM + YEAR + "$").exec(text);
  const after = new RegExp("^" + NUM + String.raw`(\s?)([A-Z]{3})` + YEAR + "$").exec(text);
  const halve = (n: string) =>
    String(Math.round(Number(n.replace(/,/g, "")) / 2)).replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  if (before && before[2]) return `${before[1] ?? ""}${before[2]}${before[3]}${halve(before[4])} / sem`;
  if (after) return `${halve(after[1])}${after[2]}${after[3]} / sem`;
  return /\byear\b/i.test(text) ? text : `${text} a year`;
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

// Starts at 4: the score report links here from any band it counts universities for.
const BANDS = ["4", "4.5", "5", "5.5", "6", "6.5", "7", "7.5"];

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
  uni: UniListRow;
  today: string;
  /** True only under "Both degrees", where a row is a level and not a university. */
  showLevel: boolean;
  onOpen: () => void;
  saved: boolean;
  onToggleSaved: () => void;
}) {
  const country = COUNTRIES[uni.country];
  const dl = deadlineView(uni, today);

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
              {entryLabel(uni)}
              {uni.altProof.length > 0 && " or alt."} · {perSemesterUsd(uni.tuition.usd)}
              /sem ·{" "}
              {uni.scholarship
                ? `${uni.scholarship.coveragePercent}% scholarship`
                : "No scholarship listed"}{" "}
              ·{" "}
              {dl.state === "open"
                ? formatDeadline(dl.date)
                : `passed · next ~${formatDeadline(dl.next)}`}
            </p>
          </div>

          {/* The alternative-proof marker is a footnote on the band, not a badge
            on the name. Sorted by band — where it belongs — the low-band rows
            are *exactly* the ones that take an alternative, so a chip up in the
            name row fired on nearly every visible row and stopped meaning
            anything. Under the number it qualifies it still reads down the
            column, and the filter beside "Saved" is what makes it actionable. */}
          <div className={NUM_CELL}>
            {/* No IELTS number: say what the university asks, at caption size —
                words in the number column would otherwise shout louder than
                every figure beside them. */}
            {uni.band === null ? (
              <span
                className="max-w-full truncate text-[11px] leading-tight text-muted-foreground"
                title={uni.englishNote}
              >
                {uni.englishNote ?? "No IELTS min."}
              </span>
            ) : (
              <span className="text-[15px] font-semibold tabular-nums leading-none text-foreground">
                {band(uni.band)}
              </span>
            )}
            {uni.altProof.length > 0 && (
              <span className="mt-1 text-[10px] font-medium leading-none text-brand-wine">
                or alt.
              </span>
            )}
          </div>

          <div className={NUM_CELL}>
            <span className="text-[14px] font-semibold tabular-nums leading-none text-foreground">
              {perSemesterUsd(uni.tuition.usd)}
            </span>
            <span
              className="mt-1 max-w-full truncate text-[11px] leading-none text-muted-foreground/70"
              title={uni.tuition.local}
            >
              {perSemesterLocal(uni.tuition.local)}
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
              though it were upcoming — but it is not the end of the row
              either. Admission calendars repeat, so under the struck date the
              row names when the same round is expected next year: "passed" on
              its own reads as "you missed it", which for a one-intake
              university is almost never the whole truth. `deadlineView` owns
              the rule; "~" marks the date as our estimate, not the page's. */}
          <div className={NUM_CELL}>
            {dl.state === "open" ? (
              <>
                <span className="text-[12.5px] tabular-nums leading-none text-foreground/80">
                  {formatDeadline(dl.date)}
                </span>
                {dl.rounds.length > 1 && dl.round && (
                  <span className="mt-1 max-w-full truncate text-[10px] font-medium leading-none text-muted-foreground">
                    {dl.round}
                  </span>
                )}
              </>
            ) : (
              <>
                <span className="text-[12.5px] tabular-nums leading-none text-muted-foreground/60 line-through">
                  {formatDeadline(dl.passed)}
                </span>
                <span className="mt-1 text-[10px] font-medium leading-none tabular-nums text-muted-foreground">
                  passed · next ~{formatDeadline(dl.next)}
                </span>
              </>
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
  uni: UniListRow | null;
  today: string;
  onClose: () => void;
}) {
  const country = uni ? COUNTRIES[uni.country] : null;
  const { saved, toggle } = useSavedUniversities();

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
        <Dialog.Popup className="fixed inset-x-0 bottom-0 z-[110] flex max-h-[88vh] flex-col overflow-hidden rounded-t-2xl bg-background shadow-2xl outline-none duration-200 animate-in fade-in slide-in-from-bottom-4 sm:inset-x-auto sm:bottom-auto sm:left-1/2 sm:top-1/2 sm:w-[calc(100%-3rem)] sm:max-w-[620px] sm:-translate-x-1/2 sm:-translate-y-1/2 sm:rounded-2xl sm:slide-in-from-bottom-0 sm:zoom-in-95">
          {uni && country && (
            <>
              {/* The row is behind the backdrop now, so the identity it was
                  carrying has to be restated here — otherwise the panel opens
                  with five labelled figures and no name on them. */}
              <header className="flex items-start gap-3.5 px-5 pb-1 pt-5 pr-24 sm:px-6">
                <FlagChip
                  code={uni.country}
                  className="mt-1 h-[20px] w-[30px] flex-none"
                />
                <div className="min-w-0">
                  <Dialog.Title className="text-[19px] font-bold leading-tight tracking-tight text-foreground">
                    {uni.name}
                  </Dialog.Title>
                  <Dialog.Description className="mt-1 text-[13px] leading-snug text-muted-foreground">
                    {uni.city}, {country.name} ·{" "}
                    {uni.type === "public" ? "Public" : "Private"} ·{" "}
                    {LEVEL_LABEL[uni.level]}
                  </Dialog.Description>
                </div>
              </header>

              <div className="absolute right-4 top-4 flex items-center gap-1">
                <BookmarkButton
                  saved={saved.includes(uni.id)}
                  onToggle={() => toggle(uni.id)}
                  label={uni.name}
                />
                <Dialog.Close
                  className={cn(
                    "flex h-9 w-9 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-black/[0.04] hover:text-foreground",
                    FOCUS_RING,
                  )}
                >
                  <X className="h-[18px] w-[18px]" />
                  <span className="sr-only">Close</span>
                </Dialog.Close>
              </div>

              <div className="min-h-0 flex-1 overflow-y-auto px-5 pb-5 sm:px-6">
                <DetailPanel uni={uni} today={today} id={`uni-${uni.id}-detail`} />
              </div>

              <ApplyFooter uni={uni} today={today} />
            </>
          )}
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

/**
 * The door from this list onto `/admission/applications`.
 *
 * Separate from the bookmark on purpose: a bookmark is "maybe", unlimited and
 * costs nothing; the applications list is capped at ten and each pick carries
 * a checklist and a place on the timeline.
 */
function ApplyFooter({ uni, today }: { uni: UniListRow; today: string }) {
  const { state, add } = useApplications();
  const [full, setFull] = useState(false);
  const onList = state.apps.some((a) => a.id === uni.id);
  /* A closed cycle is still addable — the board plans it against next year's
     expected round — and the button says which round it is adding for. */
  const nextYear = deadlineView(uni, today).state === "passed";
  /* A person is the answer to "is this one right for me?", which is the
     question this dialog raises and cannot settle on figures alone. It opens
     the support chat on Telegram with this university already typed in. */
  const mentor = (
    <a
      href={telegramChatUrl(undefined, `Hi! A question about ${uni.name}: `)}
      target="_blank"
      rel="noopener noreferrer"
      className="btn-ghost btn-ghost-sm inline-flex items-center gap-1.5 px-3.5 text-sm font-bold"
    >
      <ChatCircleDots weight="bold" className="h-4 w-4" />
      <span className="max-sm:sr-only">Ask support</span>
    </a>
  );

  return (
    <footer className="flex items-center gap-3 border-t border-border/50 bg-secondary/30 px-5 py-3.5 sm:px-6">
      {onList ? (
        <>
          <span className="flex flex-1 items-center gap-1.5 text-[13px] font-medium text-brand-primary">
            <Check weight="bold" className="h-4 w-4" /> On your applications list
          </span>
          {mentor}
          <Link
            href="/admission/applications"
            className="btn-ghost btn-ghost-sm inline-flex items-center gap-1.5 px-4 text-sm font-bold"
          >
            Open <ArrowUpRight weight="bold" className="h-3.5 w-3.5" />
          </Link>
        </>
      ) : (
        <>
          <span className="flex-1 text-[12.5px] text-muted-foreground">
            {full
              ? `Your list is full (${MAX_APPLICATIONS}). Remove one first.`
              : `${state.apps.length}/${MAX_APPLICATIONS} on your applications list`}
          </span>
          {mentor}
          <button
            type="button"
            onClick={() => setFull(add(uni.id) === "full")}
            className="btn-solid btn-solid-sm inline-flex items-center gap-1.5 px-4 text-sm font-bold"
          >
            <Plus weight="bold" className="h-3.5 w-3.5" />{" "}
            {nextYear ? "Add for next year" : "Add to applications"}
          </button>
        </>
      )}
    </footer>
  );
}

/**
 * One figure of the at-a-glance strip: a label, the number, what it means.
 *
 * The three questions a student opens this dialog to answer — can I get in,
 * can I afford it, how long have I got — used to sit inside three sentences
 * half a screen apart. The strip puts the three answers side by side at the
 * top, big enough to read in one look; the rows below carry the detail.
 */
function GlanceTile({
  label,
  value,
  note,
  tone = "ink",
}: {
  label: string;
  value: ReactNode;
  note: ReactNode;
  tone?: "ink" | "amber";
}) {
  return (
    <div className="min-w-0 rounded-2xl bg-card px-4 py-3.5 shadow-[0_0_0_1px_rgb(0_0_0/0.06),0_1px_2px_rgb(0_0_0/0.04)]">
      <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground/70">
        {label}
      </p>
      <p
        className={cn(
          "mt-1.5 text-[22px] font-bold leading-tight tracking-tight tabular-nums",
          tone === "ink" && "text-foreground",
          tone === "amber" && "text-amber-700 dark:text-amber-400",
        )}
      >
        {value}
      </p>
      <p className="mt-1 text-[12px] leading-snug text-muted-foreground">{note}</p>
    </div>
  );
}

/**
 * The Dates row, under a strip that already shows the deadline.
 *
 * Open: every round of the cycle when there are several — a reader who has
 * missed Round 1 needs to see Round 2 exists. Passed: the date that went, and
 * why the strip's date is an estimate. "Expected" because the date is the
 * university's own, carried forward a year by us — the calendar repeats, but
 * only the university's page can confirm it, and the sentence sends the
 * reader there.
 */
function DeadlineDetail({ uni, today }: { uni: UniListRow; today: string }) {
  const dl = deadlineView(uni, today);
  return (
    <>
      {dl.state === "passed" && (
        <p className="mb-2 text-[14px] leading-relaxed text-muted-foreground">
          The{" "}
          <span className="font-semibold tabular-nums line-through">
            {formatDeadline(dl.passed)}
          </span>{" "}
          deadline has passed. Next year&apos;s date is our estimate from this
          year&apos;s calendar — confirm it on the university&apos;s own page
          before you plan around it.
        </p>
      )}
      {dl.rounds.length > 1 && (
        <ul className="mb-2 space-y-0.5 text-[13px] tabular-nums text-muted-foreground">
          {dl.rounds.map((r) => (
            <li key={`${r.name}-${r.deadline}`} className={cn(r.deadline < today && "line-through opacity-60")}>
              {r.name} · {formatDeadline(r.deadline)}
            </li>
          ))}
        </ul>
      )}
      <p className="text-[14px] leading-relaxed text-muted-foreground">
        Studies start in{" "}
        <span className="font-semibold text-foreground">{uni.intake}</span>,
        taught in{" "}
        <span className="font-semibold text-foreground">{uni.language}</span>.
      </p>
    </>
  );
}

/**
 * The body of the dialog: the at-a-glance strip, then the detail rows.
 *
 * A component rather than a branch inside `UniversityDialog` because it owns
 * state — the citation list — and mounting it with the dialog is what makes
 * that state correct for free: closing unmounts it, so the next university
 * opens with its sources folded away.
 *
 * Colour stays scarce: amber on the deadline, the one figure that expires, and
 * ink on everything else. Green is kept for the band scale and the footer's
 * one primary action — tint every number and none of them is emphasised.
 */
function DetailPanel({ uni, today, id }: { uni: UniListRow; today: string; id: string }) {
  const country = COUNTRIES[uni.country];
  const sourcesId = `${id}-sources`;
  const [showSources, setShowSources] = useState(false);
  const { user } = useAuth();
  const uid = user?.uid ?? "";
  /* The list ships a count, not the citations (`toListRow`) — they are ~60% of
     the corpus's bytes. Fetched as soon as the dialog opens rather than on the
     button, so by the time a reader presses "Sources" the pages are usually
     already here; cached per row, so reopening a university is instant. */
  const sources = useQuery({
    queryKey: ["admission-university-sources", uid, uni.id],
    queryFn: ({ signal }) =>
      fetchUniversities<{ sources: UniSource[] }>(universitiesUrl(uid, uni.id), signal).then(
        (r) => r.sources,
      ),
    enabled: uni.sourceCount > 0,
    staleTime: 30 * 60 * 1000,
  });
  const dl = deadlineView(uni, today);
  const firstYear = uni.tuition.usd + uni.livingUsd * 12;

  return (
    <div id={id}>
      {/* Links out, all one quiet weight, directly under the name so they are
          on screen when the dialog opens — at the foot of the body they were
          below the fold on a laptop. The dialog has one primary action
          (adding the university, in the footer); nothing here competes with it. */}
      <div className="mt-3 flex flex-wrap items-center gap-2">
        {uni.packageSlug && (
          <Link
            href={`/admission/packages/${uni.packageSlug}`}
            className={cn(
              CONTROL_BASE,
              CONTROL_QUIET,
              "h-8 px-3.5",
            )}
          >
            How to apply to {country.name}
            <CaretRight weight="bold" className="h-3 w-3" />
          </Link>
        )}
        <a
          href={uni.website}
          target="_blank"
          rel="noopener noreferrer"
          className={cn(CONTROL_BASE, CONTROL_QUIET, "h-8 px-3.5")}
        >
          University site
          <ArrowUpRight className="h-3.5 w-3.5" />
        </a>

        {/* The answer to "says who", for the whole panel. Sample rows have no
            citations and get the honest label instead — a "Sources" button
            that opens an empty list would be the worst of both. */}
        {uni.sourceCount > 0 ? (
          <button
            type="button"
            onClick={() => setShowSources((v) => !v)}
            aria-expanded={showSources}
            aria-controls={sourcesId}
            className={cn(
              CONTROL_BASE,
              showSources ? CONTROL_ACTIVE : CONTROL_QUIET,
              "h-8 px-3.5",
            )}
          >
            <FileText className="h-3.5 w-3.5" />
            Sources
            <span className="tabular-nums opacity-60">
              {uni.sourceCount}
            </span>
          </button>
        ) : (
          <span className="text-[12px] text-muted-foreground/70">
            Sample figures — not yet verified
          </span>
        )}
      </div>

      {showSources &&
        (sources.data ? (
          <SourceList id={sourcesId} sources={sources.data} />
        ) : (
          <p
            id={sourcesId}
            className="mt-3 border-t border-border/40 pt-3 text-[12.5px] text-muted-foreground"
          >
            {sources.isError ? "Couldn\u2019t load the sources." : "Loading sources\u2026"}
          </p>
        ))}
      <div className="mt-4 grid grid-cols-3 gap-2 max-[420px]:grid-cols-1">
        <GlanceTile
          label="IELTS"
          value={uni.band === null ? "None set" : band(uni.band)}
          note={uni.band === null ? "No published minimum" : "overall, or higher"}
        />
        {/* Tuition per semester, not the year's total. A student opening
            this for the first time — often from Uzbekistan, pricing it in
            som — reads "$7,568" as a door closing before they have seen
            the scholarship two rows down. The semester is the bill they
            actually pay, and the scholarship is named right under it. */}
        <GlanceTile
          label="Tuition"
          value={perSemesterUsd(uni.tuition.usd)}
          note={
            uni.scholarship
              ? `a semester · up to ${uni.scholarship.coveragePercent}% scholarship`
              : "a semester"
          }
        />
        <GlanceTile
          label="Deadline"
          tone="amber"
          value={formatDeadline(dl.state === "open" ? dl.date : dl.next)}
          note={
            dl.state === "open"
              ? dl.round && dl.rounds.length > 1
                ? dl.round
                : "next application date"
              : "expected, next year"
          }
        />
      </div>

      <dl className="mt-2 divide-y divide-border/40">
        <PanelRow label="English">
          {uni.band === null ? (
            <p className="text-[14px] leading-relaxed text-muted-foreground">
              <span className="font-semibold text-foreground">
                {uni.englishNote ?? "No IELTS minimum"}
              </span>{" "}
              — the university publishes no IELTS score. An IELTS certificate is
              still the usual way to show it; check the entry page in Sources.
            </p>
          ) : (
            <div className="max-w-[340px]">
              <BandScale required={uni.band} />
            </div>
          )}
          <p className="mt-2 text-[14px] leading-relaxed text-muted-foreground">
            {uni.altProof.length > 0
              ? `Also accepts ${uni.altProof.join(", ")}.`
              : "No alternative to IELTS."}{" "}
            {uni.acceptance != null
              ? `Takes ${uni.acceptance}% of applicants.`
              : "Acceptance rate not published."}
          </p>
        </PanelRow>

        {/* Costs in the units they are paid in — tuition a semester, living
            a month — with the scholarship between them, because it is money
            off the first line. The full-year total is still here: a family
            planning a budget needs it, and hiding it would be dishonest.
            But it is the last line, not the first thing on the screen. */}
        <PanelRow label="Costs">
          <ul className="space-y-2 text-[14px] leading-relaxed text-muted-foreground">
            <li>
              Tuition{" "}
              <span className="font-semibold tabular-nums text-foreground">
                {perSemesterUsd(uni.tuition.usd)}
              </span>{" "}
              a semester{" "}
              <span className="tabular-nums">
                ({perSemesterLocal(uni.tuition.local).replace(/ \/ sem$/, "")})
              </span>
            </li>
            {uni.scholarship && (
              <li className="flex items-start gap-2.5 rounded-xl bg-card px-3 py-2.5 shadow-[0_0_0_1px_rgb(0_0_0/0.06)]">
                <ScholarshipCoverage percent={uni.scholarship.coveragePercent} />
                <p className="min-w-0 leading-snug text-foreground">
                  <span className="font-semibold">{uni.scholarship.name}</span>{" "}
                  <span className="text-muted-foreground">
                    offers up to{" "}
                    <span className="font-semibold tabular-nums text-foreground">
                      {uni.scholarship.local}
                    </span>
                    .
                  </span>
                </p>
              </li>
            )}
            <li>
              Living about{" "}
              <span className="font-semibold tabular-nums text-foreground">
                {usd(uni.livingUsd)}
              </span>{" "}
              a month — rent, food and transport in {uni.city}
            </li>
          </ul>
          <p className="mt-3 text-[13px] leading-relaxed text-muted-foreground/80">
            {uni.scholarship ? null : "No university-wide scholarship published. "}
            Planning a budget? A full first year comes to about{" "}
            <span className="tabular-nums">{usd(firstYear)}</span>
            {uni.scholarship ? " before any scholarship" : ""}.
          </p>
        </PanelRow>

        <PanelRow label="Dates">
          <DeadlineDetail uni={uni} today={today} />
        </PanelRow>

        <PanelRow label="Programmes">
          <div className="flex flex-wrap gap-1.5">
            {uni.programs.map((p) => (
              <span
                key={p.name}
                className="rounded-full bg-card px-3 py-1 text-[13px] font-medium text-foreground/80 shadow-[0_0_0_1px_rgb(0_0_0/0.07)]"
              >
                {p.name}
              </span>
            ))}
          </div>
        </PanelRow>
      </dl>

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
    <div className="grid gap-x-6 gap-y-2 py-4 sm:grid-cols-[96px_minmax(0,1fr)]">
      <dt className="pt-1 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground/60">
        {label}
      </dt>
      <dd className="min-w-0">{children}</dd>
    </div>
  );
}

/* ── List ────────────────────────────────────────────────────────────── */

export function UniversityList({
  universities,
  sample,
  today,
}: {
  /** The rows in list shape (`toListRow`) — see `UniversitiesGate`. */
  universities: UniListRow[];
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

  /* Opened from a score report ("See the list"): start at the reader's band
     and level. Read after mount, not from the server — the page is static, so
     the query string never reaches its HTML, and reading it during render
     would tear hydration. */
  /* eslint-disable react-hooks/set-state-in-effect -- the address bar is
     only readable after mount on a static page. */
  useEffect(() => {
    const q = new URLSearchParams(window.location.search);
    const level = q.get("level");
    if (level === "bachelor" || level === "master") setDegree(level);
    const band = Number(q.get("band"));
    if (Number.isFinite(band) && band >= Number(BANDS[0])) {
      const fit = [...BANDS].reverse().find((b) => Number(b) <= band);
      if (fit) setMyBand(fit);
    }
  }, []);
  /* eslint-enable react-hooks/set-state-in-effect */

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
      if (ceiling != null && !clearsBand(u, ceiling)) return false;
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
          /* No IELTS number sorts after every numbered row — it is not the
             lowest requirement, it is a different kind of one. */
          return (a.band ?? 99) - (b.band ?? 99) || a.name.localeCompare(b.name);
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

      {(query ||
        country !== "all" ||
        myBand !== "all" ||
        savedOnly ||
        altOnly) && (
        <div className="flex justify-end">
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
        </div>
      )}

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
              Tuition / sem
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
