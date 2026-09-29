"use client";

import { useState, type ReactNode } from "react";
import { ArrowDown, ArrowUp, CaretRight, Plus } from "@phosphor-icons/react";

import { cn } from "@/lib/utils";
import { COUNTRIES, FlagChip } from "@/components/admission/country-flags";
import { FOCUS_RING } from "@/components/admission/universities-shared";
import { formatDeadline } from "@/components/admission/UniversityList";
import {
  bandGap,
  daysBetween,
  formatBand,
  MAX_APPLICATIONS,
  progressOf,
  semesterTuition,
  usd,
  type Application,
} from "@/lib/admission/applications";
import { entryLabel, type UniRow } from "@/lib/admission/university-row";


type Pair = { uni: UniRow; app: Application };

/**
 * The shortlist, as the Universities list's own ledger rather than a grid of
 * cards.
 *
 * Same reasoning as `UniversityList`: this is a list a student *compares*,
 * so every figure lives in a column that means the same thing in every row —
 * band, semester fee, scholarship, deadline, progress — and the eye reads down it. One
 * grid template (`ROW_GRID`) is shared by the header and every row, so the
 * labels always sit over the values they name.
 *
 * The rank is the student's own order. Drag a row to move it; on a keyboard
 * or a phone, the arrows in the rank cell do the same.
 *
 * `compact` is the left half of the split view: the detail panel beside it
 * already shows every figure for the selected row, so the columns fold into
 * the deadline and the checklist bar — the two things worth comparing down
 * the list while one application is open.
 */
const ROW_GRID = cn(
  "grid items-center gap-x-3 grid-cols-[20px_26px_minmax(0,1fr)_14px]",
  "lg:grid-cols-[20px_26px_minmax(0,1fr)_56px_84px_96px_96px_80px_14px] xl:gap-x-4",
);

const COMPACT_GRID = "grid items-center gap-x-3 grid-cols-[20px_26px_minmax(0,1fr)_auto]";

const NUM_CELL = "hidden lg:flex flex-col items-end justify-center";
const HEAD = "text-[11px] font-semibold uppercase tracking-wider text-muted-foreground/60";

export function ShortlistView({
  pairs,
  band,
  today,
  onOpen,
  onMove,
  onMoveTo,
  onAdd,
  compact = false,
  selectedId = null,
}: {
  pairs: readonly Pair[];
  band: number | null;
  today: string;
  compact?: boolean;
  selectedId?: string | null;
  onOpen: (id: string) => void;
  onMove: (id: string, delta: -1 | 1) => void;
  onMoveTo: (id: string, toId: string) => void;
  onAdd: () => void;
}) {
  const [dragId, setDragId] = useState<string | null>(null);
  const [overId, setOverId] = useState<string | null>(null);
  const left = MAX_APPLICATIONS - pairs.length;

  return (
    /* In the split view the board draws the one surface both halves sit on. */
    <div className={cn("overflow-hidden", !compact && "pane")}>
      <div className={cn(ROW_GRID, "hidden border-b border-border/50 px-4 py-2.5", !compact && "lg:grid")}>
        <span className={cn(HEAD, "text-center")}>#</span>
        <span aria-hidden />
        <span className={HEAD}>University</span>
        <span className={cn(HEAD, "text-right")}>IELTS</span>
        <span className={cn(HEAD, "text-right")}>Semester</span>
        <span className={cn(HEAD, "text-right")}>Scholarship</span>
        <span className={cn(HEAD, "text-right")}>Deadline</span>
        <span className={cn(HEAD, "text-right")}>Checklist</span>
        <span aria-hidden />
      </div>

      <ol className="divide-y divide-border/40">
        {pairs.map(({ uni, app }, i) => (
          <li
            key={uni.id}
            draggable
            onDragStart={(e) => {
              setDragId(uni.id);
              e.dataTransfer.effectAllowed = "move";
            }}
            onDragOver={(e) => {
              if (!dragId || dragId === uni.id) return;
              e.preventDefault();
              setOverId(uni.id);
            }}
            onDragLeave={() => setOverId((o) => (o === uni.id ? null : o))}
            onDrop={(e) => {
              e.preventDefault();
              if (dragId) onMoveTo(dragId, uni.id);
              setDragId(null);
              setOverId(null);
            }}
            onDragEnd={() => {
              setDragId(null);
              setOverId(null);
            }}
            className={cn(
              "relative transition-opacity duration-150",
              dragId === uni.id && "opacity-40",
              /* A green rule where the row will land, not a card that grows. */
              overId === uni.id &&
                "before:absolute before:inset-x-3 before:top-0 before:z-30 before:h-0.5 before:rounded-full before:bg-brand-primary",
            )}
          >
            <Row
              rank={i + 1}
              last={i === pairs.length - 1}
              uni={uni}
              app={app}
              band={band}
              today={today}
              compact={compact}
              selected={selectedId === uni.id}
              onOpen={() => onOpen(uni.id)}
              onMove={(d) => onMove(uni.id, d)}
            />
          </li>
        ))}
      </ol>

      {left > 0 && (
        <button
          type="button"
          onClick={onAdd}
          className={cn(
            "group flex w-full items-center gap-3 border-t border-dashed border-border/70 px-4 py-3.5 text-left transition-colors hover:bg-brand-surface/40",
            FOCUS_RING,
          )}
        >
          <span className="flex h-[26px] w-[46px] shrink-0 items-center justify-end xl:w-[62px] lg:w-[58px]">
            <span className="flex h-6 w-6 items-center justify-center rounded-full bg-secondary text-muted-foreground transition-colors group-hover:bg-brand-primary group-hover:text-white">
              <Plus weight="bold" className="h-3 w-3" />
            </span>
          </span>
          <span className="text-[13.5px] font-medium text-muted-foreground group-hover:text-foreground">
            Add a university
          </span>
          <span className="ml-auto text-[12px] tabular-nums text-muted-foreground/70">
            {left} of {MAX_APPLICATIONS} {left === 1 ? "slot" : "slots"} left
          </span>
        </button>
      )}
    </div>
  );
}

function Row({
  rank,
  last,
  uni,
  app,
  band,
  today,
  compact,
  selected,
  onOpen,
  onMove,
}: {
  rank: number;
  last: boolean;
  uni: UniRow;
  app: Application;
  band: number | null;
  today: string;
  compact: boolean;
  selected: boolean;
  onOpen: () => void;
  onMove: (delta: -1 | 1) => void;
}) {
  const gap = bandGap(uni, band);
  const progress = progressOf(app);
  const days = daysBetween(today, uni.deadline);
  const passed = days < 0;

  if (compact) {
    return (
      <div className="group relative">
        <button
          type="button"
          onClick={onOpen}
          aria-current={selected ? "true" : undefined}
          className={cn(
            "absolute inset-0 z-0 cursor-pointer transition-colors",
            selected
              ? "bg-brand-surface/60 before:absolute before:inset-y-2 before:left-0 before:w-[3px] before:rounded-r-full before:bg-brand-primary"
              : "hover:bg-black/[0.02]",
            FOCUS_RING,
          )}
        >
          <span className="sr-only">Show {uni.name}</span>
        </button>

        <div className={cn(COMPACT_GRID, "pointer-events-none relative z-10 px-3 py-3", passed && "opacity-55")}>
          <RankCell rank={rank} last={last} name={uni.name} onMove={onMove} />

          <FlagChip code={uni.country} className="h-[17px] w-[26px]" />

          <div className="min-w-0">
            <div className="flex min-w-0 items-center gap-2">
              <span className="truncate text-[14px] font-semibold leading-snug tracking-tight text-foreground">
                {uni.name}
              </span>
            </div>
            <p className="mt-0.5 truncate text-[12px] tabular-nums leading-snug text-muted-foreground">
              {COUNTRIES[uni.country].name} · {entryLabel(uni)} ·{" "}
              <span className={cn(!passed && days <= 30 && "font-semibold text-[#e5484d]")}>
                {passed ? "Deadline passed" : days === 0 ? "due today" : days <= 60 ? `${days} ${days === 1 ? "day" : "days"} left` : `due ${formatDeadline(uni.deadline)}${uni.deadlineExpected ? " (expected)" : ""}`}
              </span>
            </p>
          </div>

          <div className="flex flex-col items-end">
            <span className="text-[12.5px] font-semibold leading-none tabular-nums text-foreground/85">
              {progress.done}
              <span className="font-medium text-muted-foreground">/{progress.total}</span>
            </span>
            <span className="mt-1.5 flex w-14 gap-[2px]" aria-hidden>
              {Array.from({ length: progress.total }, (_, k) => (
                <span
                  key={k}
                  className={cn("h-1 flex-1 rounded-full", k < progress.done ? "bg-brand-primary" : "bg-secondary")}
                />
              ))}
            </span>
          </div>
        </div>
      </div>
    );
  }

  return (
    /* Same construction as `UniversityList`'s row: the hit target is a sibling
       of the controls, never their parent, so the reorder arrows keep their
       own clicks. */
    <div className="group relative">
      <button
        type="button"
        onClick={onOpen}
        aria-haspopup="dialog"
        className={cn("absolute inset-0 z-0 cursor-pointer transition-colors hover:bg-black/[0.02]", FOCUS_RING)}
      >
        <span className="sr-only">Open {uni.name}</span>
      </button>

      <div className={cn(ROW_GRID, "pointer-events-none relative z-10 px-3 py-3.5 md:px-4", passed && "opacity-55")}>
        <RankCell rank={rank} last={last} name={uni.name} onMove={onMove} />

        <FlagChip code={uni.country} className="h-[17px] w-[26px]" />

        <div className="min-w-0">
          <div className="flex min-w-0 items-center gap-2">
            <span className="truncate text-[14px] font-semibold leading-snug tracking-tight text-foreground">
              {uni.name}
            </span>
          </div>
          <p className="mt-0.5 truncate text-[12px] leading-snug text-muted-foreground">
            {uni.city}, {COUNTRIES[uni.country].name} · {uni.level === "bachelor" ? "Bachelor's" : "Master's"}
          </p>
          {/* Phone: the columns fold into one line rather than vanishing. */}
          <p className="mt-1 truncate text-[12px] tabular-nums text-muted-foreground lg:hidden">
            {entryLabel(uni)} · {usd(semesterTuition(uni))}/sem ·{" "}
            {uni.scholarship && (
              <span className="text-[#357F03]">{uni.scholarship.coveragePercent}% scholarship · </span>
            )}
            <span className={cn(!passed && days <= 30 && "font-semibold text-[#e5484d]")}>
              {passed ? "Deadline passed" : days <= 60 ? `${days} ${days === 1 ? "day" : "days"} left` : `${formatDeadline(uni.deadline)}${uni.deadlineExpected ? " (expected)" : ""}`}
            </span>{" "}
            · {progress.done}/{progress.total}
          </p>
        </div>

        <div className={NUM_CELL}>
          {/* No IELTS number: the note is words, not a figure, so it takes the
              column's small caption size instead of the 15px number. */}
          {uni.band === null ? (
            <span className="text-[11px] leading-tight text-muted-foreground" title={uni.englishNote}>
              {uni.englishNote ?? "No IELTS min."}
            </span>
          ) : (
            <span className="text-[15px] font-semibold leading-none tabular-nums text-foreground">
              {formatBand(uni.band)}
            </span>
          )}
          {gap !== null && (
            <span
              className={cn(
                "mt-1 text-[10.5px] font-medium leading-none",
                gap === 0 ? "text-[#357F03]" : "text-amber-700",
              )}
            >
              {gap === 0 ? "you clear" : `+${formatBand(gap)} to go`}
            </span>
          )}
        </div>

        <div className={NUM_CELL}>
          <span className="text-[14px] font-semibold leading-none tabular-nums text-foreground">
            {usd(semesterTuition(uni))}
          </span>
          <span className="mt-1 text-[10.5px] leading-none text-muted-foreground">per semester</span>
        </div>

        {/* Same mark as the Universities list: coverage as a pill, the award
            underneath. */}
        <div className={NUM_CELL}>
          {uni.scholarship ? (
            <>
              <span
                title={`${uni.scholarship.name} — covers up to ${uni.scholarship.coveragePercent}% of tuition`}
                className="inline-flex h-6 min-w-[46px] items-center justify-center rounded-full bg-brand-primary/10 px-2 text-[12px] font-semibold leading-none tabular-nums text-brand-primary ring-1 ring-inset ring-brand-primary/20"
              >
                {uni.scholarship.coveragePercent}%
              </span>
              <span className="mt-1 max-w-full truncate text-[10.5px] leading-none text-muted-foreground/80">
                {uni.scholarship.name}
              </span>
            </>
          ) : (
            <span className="text-[11px] text-muted-foreground/60">Not listed</span>
          )}
        </div>

        <div className={NUM_CELL}>
          <span
            className={cn(
              "text-[12.5px] leading-none tabular-nums",
              passed ? "text-muted-foreground line-through" : "text-foreground/85",
            )}
          >
            {formatDeadline(uni.deadline)}
          </span>
          <span
            className={cn(
              "mt-1 text-[10.5px] font-medium leading-none tabular-nums",
              passed ? "text-muted-foreground" : days <= 30 ? "text-[#e5484d]" : "text-muted-foreground",
            )}
          >
            {passed ? "passed" : days === 0 ? "today" : `${days} days`}
            {!passed && uni.deadlineExpected && " · expected"}
          </span>
        </div>

        <div className={NUM_CELL}>
          <span className="text-[12.5px] font-semibold leading-none tabular-nums text-foreground/85">
            {progress.done}
            <span className="font-medium text-muted-foreground">/{progress.total}</span>
          </span>
          <span className="mt-1.5 flex w-[72px] gap-[2px]" aria-hidden>
            {Array.from({ length: progress.total }, (_, k) => (
              <span
                key={k}
                className={cn("h-1 flex-1 rounded-full", k < progress.done ? "bg-brand-primary" : "bg-secondary")}
              />
            ))}
          </span>
        </div>

        <CaretRight aria-hidden className="h-3.5 w-3.5 text-muted-foreground/40 transition-transform group-hover:translate-x-0.5" />
      </div>
    </div>
  );
}

/** Rank, which becomes the reorder control under the pointer. */
function RankCell({
  rank,
  last,
  name,
  onMove,
}: {
  rank: number;
  last: boolean;
  name: string;
  onMove: (delta: -1 | 1) => void;
}) {
  return (
    <div className="relative flex h-9 items-center justify-center">
      <span className="text-[13px] font-semibold tabular-nums text-muted-foreground/70 transition-opacity group-hover:opacity-0 group-focus-within:opacity-0">
        {rank}
      </span>
      <div className="pointer-events-auto absolute inset-0 flex flex-col items-center justify-center gap-px opacity-0 transition-opacity focus-within:opacity-100 group-hover:opacity-100">
        <ReorderButton label={`Move ${name} up`} disabled={rank === 1} onClick={() => onMove(-1)}>
          <ArrowUp weight="bold" className="h-2.5 w-2.5" />
        </ReorderButton>
        <ReorderButton label={`Move ${name} down`} disabled={last} onClick={() => onMove(1)}>
          <ArrowDown weight="bold" className="h-2.5 w-2.5" />
        </ReorderButton>
      </div>
    </div>
  );
}

function ReorderButton({
  label,
  disabled,
  onClick,
  children,
}: {
  label: string;
  disabled: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      className={cn(
        "flex h-4 w-5 items-center justify-center rounded text-muted-foreground hover:bg-black/[0.06] hover:text-foreground disabled:opacity-25",
        FOCUS_RING,
      )}
    >
      {children}
      <span className="sr-only">{label}</span>
    </button>
  );
}
