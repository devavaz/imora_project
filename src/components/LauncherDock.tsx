"use client";

import { useCallback, useEffect, useState, useSyncExternalStore } from "react";
import dynamic from "next/dynamic";
import { usePathname } from "next/navigation";
import { notifyManager, useQueryClient, type QueryClient, type QueryKey } from "@tanstack/react-query";
import { CalendarDots, ChatTeardropDots } from "@phosphor-icons/react";
import type { Icon } from "@phosphor-icons/react";
import { useAuth } from "@/context/AuthContext";
import { cn } from "@/lib/utils";
import { FLAGS } from "@/lib/flags";
import { SESSION_RECORDED_EVENT } from "@/lib/activity/record";
import { PLANNER_KEY, homeQueryKey, type PlanShape } from "@/lib/planner/plan-cache";
import { TODAY_QUERY } from "@/lib/planner/today-query";
import type { TaskMap } from "@/lib/planner/types";
import { FLOATING_HIDDEN_ROUTES } from "./floating-routes";

/**
 * The floating dock, bottom-right on every page: Today (the day planner) over
 * Feedback, in one white pill.
 *
 * One dock rather than two buttons, because two stacked dark circles read as
 * two unrelated widgets bolted to the page — and dark fills are not how this
 * product draws a button. White with a hairline border sits with the rest of
 * the chrome; the only colour is Today's green ring, which says how much of
 * today's plan is done without opening anything.
 *
 * Everything heavy is behind the buttons. Both dialogs are their own chunks,
 * requested when the pointer first reaches a button or it takes focus, so a
 * reader who never opens either never downloads either. The ring reads only
 * what the page has already cached — the dashboard's copy of the plan, or the
 * planner's — and never fetches: on a page with neither, it just isn't drawn.
 */

const loadDay = () => import("./planner/DayPlannerDialog").then((m) => m.DayPlannerDialog);
const loadFeedback = () => import("./FeedbackDialog");
const DayPlannerDialog = dynamic(loadDay, { ssr: false });
const FeedbackDialog = dynamic(loadFeedback, { ssr: false });

/** Local calendar day, `YYYY-MM-DD` — the plan's day key. No luxon on every page. */
function localDayKey(d = new Date()): string {
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

/** Share of today's plan that is done, 0–100, or null when there is none. */
function todayProgress(tasks: TaskMap | undefined): number | null {
  const list = tasks?.[localDayKey()];
  if (!list || list.length === 0) return null;
  return Math.round((list.filter((t) => t.done).length / list.length) * 100);
}

/**
 * Read a query's cached data without joining it as an observer. A `useQuery`
 * with no `queryFn` (even `enabled: false`) hands its options to the shared
 * query, so the next invalidation refetched through them and threw "No queryFn
 * was passed". Subscribing to the cache sees the same data and never fetches.
 * The cache also fires while another component renders (a page's `useQuery`
 * building its query), so the callback is batched the way `useQuery` batches
 * its own — flushed after render, not during it.
 */
function useCachedData<T>(qc: QueryClient, queryKey: QueryKey): T | undefined {
  const hash = JSON.stringify(queryKey);
  const subscribe = useCallback(
    (cb: () => void) => qc.getQueryCache().subscribe(notifyManager.batchCalls(cb)),
    [qc],
  );
  // eslint-disable-next-line react-hooks/exhaustive-deps -- `hash` stands in for the key
  const read = useCallback(() => qc.getQueryData<T>(queryKey), [qc, hash]);
  return useSyncExternalStore(subscribe, read, () => undefined);
}

export default function LauncherDock() {
  const pathname = usePathname() ?? "";
  const { user, loading } = useAuth();
  const uid = user?.uid ?? null;
  const qc = useQueryClient();
  const [open, setOpen] = useState<"today" | "feedback" | null>(null);
  const close = useCallback(() => setOpen(null), []);

  // A recorded session is the only thing that changes the practice on the
  // day planner's rail. Marking it stale here — the dock is on every page, the
  // panel only while open — means the next open reads it once, and an open
  // that follows nothing new reads nothing.
  useEffect(() => {
    const onRecorded = () => void qc.invalidateQueries({ queryKey: [TODAY_QUERY] });
    window.addEventListener(SESSION_RECORDED_EVENT, onRecorded);
    return () => window.removeEventListener(SESSION_RECORDED_EVENT, onRecorded);
  }, [qc]);

  // Cache reads only: never fetch, never lend options to the page's queries.
  const home = useCachedData<{ planner?: PlanShape | null }>(qc, homeQueryKey(uid));
  const plan = useCachedData<PlanShape | null>(qc, PLANNER_KEY);
  const pct = todayProgress(plan?.tasks ?? home?.planner?.tasks ?? undefined);

  const hiddenRoute = FLOATING_HIDDEN_ROUTES.some((p) => pathname.startsWith(p));
  const signedIn = !loading && !!user;
  // `/planner` has its own Today button over the week, so the dock drops it there.
  const showToday = signedIn && !hiddenRoute && !pathname.startsWith("/planner");
  const showFeedback = signedIn && !hiddenRoute && FLAGS.feedbackWidget;

  return (
    <>
      {showToday || showFeedback ? (
        <div
          className={cn(
            "fixed bottom-5 right-5 z-40 flex flex-col items-center gap-1 rounded-full border border-border bg-card p-1.5",
            "shadow-[0_10px_30px_-12px_rgb(15_18_32/0.25),0_2px_6px_-2px_rgb(15_18_32/0.08)]",
            "max-md:bottom-[calc(env(safe-area-inset-bottom)+76px)] max-md:right-4",
            "animate-[slideUp_0.35s_cubic-bezier(0.16,1,0.3,1)_both]",
          )}
        >
          {showToday ? (
            <DockButton
              label="Today"
              detail={pct !== null ? `${pct}% done` : undefined}
              icon={CalendarDots}
              tone="primary"
              ring={pct}
              expanded={open === "today"}
              onPrefetch={loadDay}
              onClick={() => setOpen("today")}
            />
          ) : null}
          {showToday && showFeedback ? <span aria-hidden className="h-px w-5 bg-border" /> : null}
          {showFeedback ? (
            <DockButton
              label="Feedback"
              icon={ChatTeardropDots}
              tone="muted"
              expanded={open === "feedback"}
              onPrefetch={loadFeedback}
              onClick={() => setOpen("feedback")}
            />
          ) : null}
        </div>
      ) : null}

      {open === "today" ? <DayPlannerDialog onClose={close} /> : null}
      {open === "feedback" ? <FeedbackDialog onClose={close} /> : null}
    </>
  );
}

/** Ring geometry: a 44px button, the ring just inside its edge. */
const RING_R = 19;
const RING_C = 2 * Math.PI * RING_R;

function DockButton({
  label,
  detail,
  icon: IconCmp,
  tone,
  ring,
  expanded,
  onPrefetch,
  onClick,
}: {
  label: string;
  detail?: string;
  icon: Icon;
  tone: "primary" | "muted";
  /** 0–100 to draw a progress ring; omitted or null for none. */
  ring?: number | null;
  expanded: boolean;
  onPrefetch: () => unknown;
  onClick: () => void;
}) {
  const name = detail ? `${label}, ${detail}` : label;
  return (
    <button
      type="button"
      onClick={onClick}
      onPointerEnter={() => void onPrefetch()}
      onFocus={() => void onPrefetch()}
      aria-label={name}
      aria-haspopup="dialog"
      aria-expanded={expanded}
      className={cn(
        "group/dock relative grid h-11 w-11 place-items-center rounded-full outline-none transition-colors",
        "hover:bg-surface focus-visible:ring-2 focus-visible:ring-primary",
        tone === "primary" ? "text-brand-primary" : "text-muted hover:text-foreground",
      )}
    >
      {ring != null ? (
        <svg aria-hidden viewBox="0 0 44 44" className="pointer-events-none absolute inset-0 -rotate-90">
          <circle cx="22" cy="22" r={RING_R} fill="none" strokeWidth="2.5" className="stroke-border" />
          <circle
            cx="22"
            cy="22"
            r={RING_R}
            fill="none"
            strokeWidth="2.5"
            strokeLinecap="round"
            strokeDasharray={RING_C}
            strokeDashoffset={RING_C * (1 - Math.min(100, Math.max(0, ring)) / 100)}
            className="stroke-primary transition-[stroke-dashoffset] duration-700 ease-out"
          />
        </svg>
      ) : null}
      <IconCmp size={tone === "primary" ? 21 : 20} weight={tone === "primary" ? "fill" : "regular"} />

      {/* The label slides out to the left on hover or focus — the dock stays
          icon-only until asked, and a first-time reader is not left guessing. */}
      <span
        aria-hidden
        className={cn(
          "pointer-events-none absolute right-full mr-3 whitespace-nowrap rounded-full border border-border bg-card px-3 py-1.5",
          "text-[12.5px] font-semibold text-foreground shadow-[0_6px_18px_-8px_rgb(15_18_32/0.25)]",
          "translate-x-1 opacity-0 transition-all duration-200 ease-out",
          "group-hover/dock:translate-x-0 group-hover/dock:opacity-100 group-focus-visible/dock:translate-x-0 group-focus-visible/dock:opacity-100",
        )}
      >
        {label}
        {detail ? <span className="ml-1.5 font-medium text-muted">· {detail}</span> : null}
      </span>
    </button>
  );
}
