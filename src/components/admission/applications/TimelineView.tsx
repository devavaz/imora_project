"use client";

import { useState } from "react";

import { cn } from "@/lib/utils";
import { FlagChip } from "@/components/admission/country-flags";
import { FOCUS_RING } from "@/components/admission/universities-shared";
import { formatDeadline } from "@/components/admission/UniversityList";
import {
  addDays,
  daysBetween,
  progressOf,
  scheduleFor,
  type Application,
  type ScheduledTask,
  type TaskKey,
} from "@/lib/admission/applications";
import type { UniRow } from "@/lib/admission/university-row";

import { StatusMark } from "./parts";

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const HEAD = "text-[13px] font-semibold tracking-tight text-foreground";

/** Rows a group shows before "Show all". Seventy-five open tasks is a wall. */
const PREVIEW = 5;

type Bucket = "overdue" | "week" | "month" | "later";
const BUCKETS: { key: Bucket; label: string }[] = [
  { key: "overdue", label: "Overdue" },
  { key: "week", label: "This week" },
  { key: "month", label: "This month" },
  { key: "later", label: "Later" },
];

/** First day of the month an ISO date falls in. */
const monthStart = (iso: string) => `${iso.slice(0, 7)}-01`;

/** First day of the month after. */
function nextMonth(iso: string): string {
  const [y, m] = iso.split("-").map(Number);
  return m === 12 ? `${y + 1}-01-01` : `${y}-${String(m + 1).padStart(2, "0")}-01`;
}

const shortDate = (iso: string) => formatDeadline(iso).replace(/ \d{4}$/, "");

/**
 * Every application on one calendar, then every open task in date order.
 *
 * The calendar is deliberately quiet: one runway per university, from its
 * first suggested task to its deadline, filling green as the checklist is
 * ticked. It used to carry a dot for each of the eight tasks on every lane,
 * which drew eighty marks for a full list and made the one thing that matters
 * — which deadline comes first — the hardest thing on it to see. The tasks
 * themselves are below, as a list you can tick, grouped by how soon they are
 * due and cut to a few rows each, so the page opens on what matters now.
 */
export function TimelineView({
  pairs,
  today,
  onOpen,
  onTask,
}: {
  pairs: readonly { uni: UniRow; app: Application }[];
  today: string;
  onOpen: (id: string) => void;
  onTask: (id: string, key: TaskKey) => void;
}) {
  const lastDeadline = pairs.reduce((max, p) => (p.uni.deadline > max ? p.uni.deadline : max), today);
  const start = monthStart(today);
  const end = nextMonth(lastDeadline);
  const total = Math.max(1, daysBetween(start, end));
  const at = (iso: string) => {
    const clamped = iso < start ? start : iso > end ? end : iso;
    return (daysBetween(start, clamped) / total) * 100;
  };

  const months: string[] = [];
  for (let m = start; m < end; m = nextMonth(m)) months.push(m);
  /* A long window crowds the ruler; label every other month past eight. */
  const labelEvery = months.length > 8 ? 2 : 1;

  /* Lanes in deadline order: a calendar reads left to right and top to bottom. */
  const lanes = [...pairs].sort((a, b) => a.uni.deadline.localeCompare(b.uni.deadline));

  const open = pairs
    .filter(({ uni }) => uni.deadline >= today)
    .flatMap(({ uni, app }) => scheduleFor(uni, app, today).map((t) => ({ t, uni })))
    .filter(({ t }) => t.status !== "done")
    .sort((a, b) => a.t.due.localeCompare(b.t.due));

  const week = addDays(today, 7);
  const month = addDays(today, 30);
  const bucketOf = (due: string): Bucket =>
    due < today ? "overdue" : due <= week ? "week" : due <= month ? "month" : "later";
  const grouped = new Map<Bucket, { t: ScheduledTask; uni: UniRow }[]>();
  for (const row of open) {
    const key = bucketOf(row.t.due);
    grouped.set(key, [...(grouped.get(key) ?? []), row]);
  }

  return (
    /* One surface: the calendar on top, the task list under a rule. */
    <div className="pane overflow-hidden">
      <section>
        <div className="flex items-center justify-between gap-3 px-4 pt-4 sm:px-5">
          <h2 className={HEAD}>Deadlines</h2>
          <span className="hidden items-center gap-1.5 text-[12px] text-muted-foreground sm:flex">
            <span className="h-1 w-4 rounded-full bg-brand-primary" /> checklist done
          </span>
        </div>

        <div className="overflow-x-auto">
          <div className="min-w-[600px] px-4 pb-3 pt-2 sm:px-5">
            {/* Month ruler */}
            <div className="relative ml-[128px] h-8 sm:ml-[172px]">
              {months.map((m, i) => (
                <span
                  key={m}
                  className="absolute top-0 pl-1.5 text-[11px] font-medium tabular-nums text-muted-foreground"
                  style={{ left: `${at(m)}%` }}
                >
                  {i % labelEvery === 0 && (
                    <>
                      {MONTHS[Number(m.slice(5, 7)) - 1]}
                      {(i === 0 || m.slice(5, 7) === "01") && (
                        <span className="text-muted-foreground/50"> {m.slice(2, 4)}</span>
                      )}
                    </>
                  )}
                </span>
              ))}
            </div>

            <div className="relative pt-2">
              {/* Month gridlines and the today line span every lane. */}
              <div className="pointer-events-none absolute inset-y-0 left-[128px] right-0 sm:left-[172px]">
                {months.map((m) => (
                  <span key={m} className="absolute inset-y-0 w-px bg-border/50" style={{ left: `${at(m)}%` }} />
                ))}
                <span className="absolute inset-y-0 z-20 w-px bg-[#e5484d]" style={{ left: `${at(today)}%` }}>
                  <span className="absolute -top-[15px] left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full bg-[#e5484d] px-1.5 py-px text-[10px] font-semibold text-white">
                    Today
                  </span>
                </span>
              </div>

              {lanes.map(({ uni, app }) => {
                const first = scheduleFor(uni, app, today)[0].due;
                const passed = uni.deadline < today;
                const { percent } = progressOf(app);
                const from = at(first);
                const to = at(uni.deadline);
                const days = daysBetween(today, uni.deadline);
                /* The date sits over its marker; near the right edge it ends there instead. */
                const flip = to > 94;
                return (
                  <button
                    key={uni.id}
                    type="button"
                    onClick={() => onOpen(uni.id)}
                    className={cn(
                      "group flex h-12 w-full items-center rounded-lg text-left transition-colors hover:bg-black/[0.02]",
                      passed && "opacity-45",
                      FOCUS_RING,
                    )}
                  >
                    <span className="flex w-[128px] shrink-0 items-center gap-2 pr-3 sm:w-[172px] sm:pr-4">
                      <FlagChip code={uni.country} className="h-[12px] w-[18px] flex-none" />
                      <span className="truncate text-[13px] font-medium text-foreground group-hover:underline">
                        {uni.name}
                      </span>
                    </span>
                    <span className="relative h-full flex-1">
                      <span
                        className="absolute top-1/2 h-1.5 -translate-y-1/2 overflow-hidden rounded-full bg-secondary"
                        style={{ left: `${from}%`, width: `${Math.max(0.8, to - from)}%` }}
                      >
                        <span
                          className="block h-full rounded-full bg-brand-primary transition-[width] duration-500"
                          style={{ width: `${percent}%` }}
                        />
                      </span>
                      <span
                        className={cn(
                          "absolute top-1/2 z-10 h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-foreground ring-[2.5px] ring-card",
                        )}
                        style={{ left: `${to}%` }}
                      />
                      <span
                        className={cn(
                          "absolute top-[3px] whitespace-nowrap text-[11px] leading-none tabular-nums",
                          flip ? "-translate-x-full" : "-translate-x-1/2",
                          !passed && days <= 7 ? "font-semibold text-[#e5484d]" : "text-muted-foreground",
                        )}
                        style={{ left: `${to}%` }}
                      >
                        {shortDate(uni.deadline)}
                        {uni.deadlineExpected && " (exp.)"}
                      </span>
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </section>

      <section className="border-t border-border/50">
        <div className="flex items-center justify-between gap-3 px-4 pt-4 sm:px-5">
          <h2 className={HEAD}>What&apos;s due</h2>
          <span className="text-[12px] tabular-nums text-muted-foreground">
            {open.length} open {open.length === 1 ? "task" : "tasks"}
          </span>
        </div>

        {open.length === 0 ? (
          <p className="px-5 py-10 text-center text-[13px] text-muted-foreground">
            Nothing left to do. Every task on an open application is ticked.
          </p>
        ) : (
          <div className="px-2 pb-3 pt-1 sm:px-3">
            {BUCKETS.filter((b) => grouped.has(b.key)).map((b) => (
              <DueGroup key={b.key} label={b.label} late={b.key === "overdue"} rows={grouped.get(b.key)!} onTask={onTask} />
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

function DueGroup({
  label,
  late,
  rows,
  onTask,
}: {
  label: string;
  late: boolean;
  rows: { t: ScheduledTask; uni: UniRow }[];
  onTask: (id: string, key: TaskKey) => void;
}) {
  const [all, setAll] = useState(false);
  const shown = all ? rows : rows.slice(0, PREVIEW);
  const hidden = rows.length - shown.length;

  return (
    <div className="pt-3">
      <h3 className="flex items-center gap-2 px-2 pb-1 text-[12px] font-medium text-muted-foreground">
        <span className={cn(late && "text-[#e5484d]")}>{label}</span>
        <span className="tabular-nums text-muted-foreground/60">{rows.length}</span>
      </h3>
      <ul>
        {shown.map(({ t, uni }) => (
          <li key={`${uni.id}-${t.key}`}>
            <button
              type="button"
              onClick={() => onTask(uni.id, t.key)}
              title="Tap to change status"
              className={cn(
                "flex w-full items-center gap-3 rounded-lg px-2 py-2 text-left transition-colors hover:bg-secondary/60",
                FOCUS_RING,
              )}
            >
              <StatusMark status={t.status} />
              <span className="min-w-0 flex-1 truncate text-[13.5px]">
                <span className="text-foreground">{t.label}</span>
                <span className="text-muted-foreground"> · {uni.name}</span>
              </span>
              <span className="shrink-0 text-[12px] tabular-nums text-muted-foreground">{shortDate(t.due)}</span>
            </button>
          </li>
        ))}
      </ul>
      {(hidden > 0 || all) && rows.length > PREVIEW && (
        <button
          type="button"
          onClick={() => setAll((v) => !v)}
          className={cn(
            "ml-2 mt-0.5 rounded text-[12.5px] font-medium text-muted-foreground hover:text-foreground",
            FOCUS_RING,
          )}
        >
          {all ? "Show less" : `Show all ${rows.length}`}
        </button>
      )}
    </div>
  );
}
