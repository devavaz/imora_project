"use client";

import { useState } from "react";
import Link from "next/link";
import { useQuery, keepPreviousData } from "@tanstack/react-query";
import { SegmentedTabs, type TabItem } from "@/components/PageTabs";
import { useAuth } from "@/context/AuthContext";
import {
  BookOpen,
  Headphones,
  PencilLine,
  Microphone,
  CaretLeft,
  CaretRight,
  ChartBar,
  CheckCircle,
  Clock,
  Target,
  ArrowClockwise,
  type Icon as PhIcon,
} from "@phosphor-icons/react";
import { DRILL_TYPES, LISTENING_DRILL_TYPES } from "@/data/drills/constants";
import { ATTEMPT_MODULES, ATTEMPTS_PAGE_SIZE, type AttemptModule } from "@/lib/progress/constants";
import { useUrlParam } from "@/hooks/useUrlParam";
import { miniIdFromBookId } from "@/lib/mini-tests/types";
import type { Attempt, AttemptCounts, AttemptsPage } from "@/lib/progress/attempts";

const EMPTY_PAGE: AttemptsPage = {
  attempts: [],
  pageSize: ATTEMPTS_PAGE_SIZE,
  firstCursor: null,
  lastCursor: null,
};
const EMPTY_COUNTS: AttemptCounts = { reading: 0, listening: 0, writing: 0, speaking: 0 };

// Module identity is carried by the glyph alone — no tinted surfaces.
const TABS: { key: AttemptModule; label: string; icon: PhIcon; tint: string }[] = [
  { key: "reading", label: "Reading", icon: BookOpen, tint: "text-blue-500" },
  { key: "listening", label: "Listening", icon: Headphones, tint: "text-violet-500" },
  { key: "writing", label: "Writing", icon: PencilLine, tint: "text-coral" },
  { key: "speaking", label: "Speaking", icon: Microphone, tint: "text-emerald-500" },
];

interface AttemptCountsResponse {
  counts: AttemptCounts;
  pageSize: number;
}

/** Score strength as text colour only — state never gets a fill. */
function pctTone(pct: number | null): string {
  if (pct == null) return "text-muted";
  if (pct >= 75) return "text-emerald-600";
  if (pct >= 50) return "text-amber-600";
  return "text-coral";
}

function partLabel(activityType: string | null): string | null {
  if (!activityType || activityType === "full") return null;
  const m = activityType.match(/^(passage|section|part|academic-task|task)-(\d+)$/);
  if (!m) return null;
  const kind = m[1].includes("task") ? "Task" : m[1] === "section" ? "Section" : m[1] === "passage" ? "Part" : "Part";
  return `${kind} ${m[2]}`;
}

/**
 * Where a row's two buttons lead. `again` is the paper, opened fresh; `review`
 * is the same paper reopened on this attempt's answers (`?review=<id>`, read by
 * `ExamReviewLoader`). Only server-scored Reading and Listening papers store
 * the answers a review is rebuilt from, so everything else has `again` alone.
 */
function attemptLinks(a: Attempt): { again: string; review: string | null } {
  // Writing and speaking drills file under their own skill, not as `drill`,
  // and name themselves in the source: `drill:writing/task-1/bar-chart`.
  const productive = a.source?.match(/^drill:(writing|speaking)\/([\w-]+(?:\/[\w-]+)?)$/);
  if (productive) {
    return {
      // Speaking drills are practised in the daily Challenge since
      // /drills/speaking was retired.
      again: productive[1] === "writing" ? `/drills/writing/${productive[2]}` : "/roadmap?open=speaking",
      review: null,
    };
  }
  // Listen & Write is a Challenge step with no drill page of its own.
  if (a.activityType === "dictation") return { again: "/roadmap", review: null };
  if (a.isDrill) {
    const defs = a.module === "listening" ? LISTENING_DRILL_TYPES : DRILL_TYPES;
    const known = defs.find((d) => d.type === a.activityType);
    if (!known) return { again: "/drills", review: null };
    return {
      again: a.module === "listening" ? `/drills/${known.slug}?skill=listening` : `/drills/${known.slug}`,
      review: null,
    };
  }
  if (a.module === "speaking") {
    // The pack only names what the session is recorded against (`?book=&test=`).
    const pack = a.source?.match(/^([\w-]+)\/test-(\d+)$/);
    return {
      again: pack ? `/tests/speaking?book=${pack[1]}&test=${pack[2]}` : "/tests/speaking",
      review: null,
    };
  }
  // `mini-reading:<id>/test-1` — a book id with a colon in it, which the
  // Cambridge pattern below does not admit.
  const mini = a.source?.match(/^(.+)\/test-1$/);
  const miniId = mini ? miniIdFromBookId(mini[1]) : null;
  if (miniId) {
    const again = `/mini-tests/reading/${miniId}`;
    return { again, review: `${again}?review=${a.id}` };
  }
  const m = a.source?.match(/^([\w-]+)\/test-(\d+)$/);
  if (!m) return { again: "/tests", review: null };
  // A single passage / section / task reopens as that part, not the whole paper.
  const part = a.activityType?.match(/^(?:passage|section|part|academic-task|task)-(\d+)$/)?.[1];
  const again = `/tests/${a.module}/${m[1]}/${m[2]}${part ? `?part=${part}` : ""}`;
  const reviewable = a.module === "reading" || a.module === "listening";
  return {
    again,
    review: reviewable ? `${again}${part ? "&" : "?"}review=${a.id}` : null,
  };
}

function fmtDate(iso: string | null): string {
  if (!iso) return "—";
  return new Date(iso).toLocaleString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

function fmtTime(seconds: number): string {
  if (!seconds || seconds < 60) return "< 1 min";
  const m = Math.round(seconds / 60);
  return `${m} min`;
}

/**
 * Row buttons. One neutral treatment for all four modules: the row already
 * says which module it is (tab, glyph, title), so tinting the button four ways
 * added colour without adding information.
 */
const REVIEW_BTN =
  "bg-surface text-foreground hover:bg-border/60";

// Cursor pagination state: the boundary `completed_at` to seek from, the
// direction, and a local page index purely for the "Page X of Y" display.
type Nav = { cursor: string | null; dir: "next" | "prev"; pageIndex: number };
const FIRST_PAGE: Nav = { cursor: null, dir: "next", pageIndex: 0 };

/**
 * A row's silhouette while its page is in flight. This is the whole reason the
 * component distinguishes "no rows yet" from "no rows": before it existed the
 * empty branch was the loading state, so every cold load opened on "No reading
 * attempts yet" — a wrong answer, with a "Start practising" button under it —
 * and then replaced it with the reader's history.
 */
function AttemptSkeleton() {
  return (
    <div className="space-y-3" aria-hidden>
      {Array.from({ length: 4 }).map((_, i) => (
        <div key={i} className="pane p-4 sm:p-5">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0 flex-1 space-y-2">
              <div className="h-4 w-1/2 animate-pulse rounded bg-border/60" />
              <div className="h-3 w-24 animate-pulse rounded bg-border/40" />
              <div className="h-3 w-3/4 animate-pulse rounded bg-border/40" />
            </div>
            <div className="h-8 w-28 shrink-0 animate-pulse rounded-lg bg-border/50" />
          </div>
        </div>
      ))}
    </div>
  );
}

export default function AttemptsList({
  initialModule,
  initialPage,
  initialCounts,
}: {
  initialModule: AttemptModule;
  /** The server-rendered first page, or null if that read failed. */
  initialPage: AttemptsPage | null;
  initialCounts: AttemptCounts | null;
}) {
  const { user, loading: authLoading, sessionSyncing } = useAuth();
  /* The tab is in the address (`?module=writing`), so opening an attempt and
     coming back lands on the same skill. See `useUrlParam`. */
  const [moduleParam, setModuleParam] = useUrlParam("module", initialModule);
  const tab: AttemptModule = (ATTEMPT_MODULES as readonly string[]).includes(moduleParam)
    ? (moduleParam as AttemptModule)
    : initialModule;
  const [nav, setNav] = useState<Nav>(FIRST_PAGE);

  // The server already rendered this exact query, so seed it rather than
  // re-fetching it on mount. `initialData` only matches the first page of the
  // tab the server read; every other key fetches normally.
  const isServerRenderedPage = tab === initialModule && nav.cursor === null && nav.dir === "next";

  const { data, isPending, isPlaceholderData } = useQuery({
    queryKey: ["progressAttempts", user?.uid ?? null, tab, nav.cursor, nav.dir],
    queryFn: async () => {
      const params = new URLSearchParams({ module: tab, dir: nav.dir });
      if (nav.cursor) params.set("cursor", nav.cursor);
      const res = await fetch(`/api/progress/attempts?${params.toString()}`);
      // An empty page rather than null: `null` is indistinguishable from "not
      // fetched yet" downstream, and a reader whose page 404s would sit under
      // a skeleton that never resolves.
      if (!res.ok) return EMPTY_PAGE;
      return (await res.json()) as AttemptsPage;
    },
    // Gated on the session sync alone, not on the client-side Firebase user:
    // the server component only rendered this list after verifying the
    // `__session` cookie, so the credential this fetch needs is already on the
    // request. Waiting for `onIdTokenChanged` to restore the browser's copy of
    // it put the whole Firebase SDK boot in front of the first row.
    enabled: !sessionSyncing,
    initialData: isServerRenderedPage ? (initialPage ?? undefined) : undefined,
    placeholderData: keepPreviousData,
    staleTime: 30_000,
  });

  // Tab badge counts, cached separately from the page rows so pagination and
  // tab switches don't re-run the four count() aggregations on the server.
  const { data: countsData } = useQuery({
    queryKey: ["progressAttemptCounts", user?.uid ?? null],
    queryFn: async () => {
      const res = await fetch("/api/progress/attempts?counts=1");
      if (!res.ok) return null;
      return (await res.json()) as AttemptCountsResponse;
    },
    enabled: !sessionSyncing,
    initialData: initialCounts
      ? { counts: initialCounts, pageSize: ATTEMPTS_PAGE_SIZE }
      : undefined,
    staleTime: 2 * 60 * 1000,
  });

  const active = TABS.find((t) => t.key === tab)!;
  const ActiveIcon = active.icon;

  const counts = countsData?.counts ?? initialCounts ?? EMPTY_COUNTS;
  const attempts = data?.attempts ?? [];
  const pageSize = data?.pageSize ?? ATTEMPTS_PAGE_SIZE;
  const total = counts[tab] ?? 0;
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const currentPage = nav.pageIndex + 1;

  // "Nothing to show yet" and "nothing to show" are different screens, and
  // only a resolved query can tell them apart. Two things are folded in beside
  // `isPending`: the session sync, because a disabled query stays pending
  // forever and would otherwise read as loaded-with-zero-rows; and
  // `isPlaceholderData`, which is true exactly while the rows on screen belong
  // to the previous tab or page rather than the one asked for.
  const busy = sessionSyncing || authLoading ? !data : isPending || isPlaceholderData;

  function switchTab(key: AttemptModule) {
    setModuleParam(key);
    setNav(FIRST_PAGE);
  }

  function goNext() {
    if (!data?.lastCursor || busy || currentPage >= totalPages) return;
    setNav({ cursor: data.lastCursor, dir: "next", pageIndex: nav.pageIndex + 1 });
  }

  function goPrev() {
    if (nav.pageIndex === 0 || busy) return;
    // Going back to the very first page is a clean unanchored query.
    if (nav.pageIndex === 1 || !data?.firstCursor) {
      setNav(FIRST_PAGE);
      return;
    }
    setNav({ cursor: data.firstCursor, dir: "prev", pageIndex: nav.pageIndex - 1 });
  }

  return (
    <>
      {/* Skill tabs */}
      <SegmentedTabs
        items={TABS.map((t) => ({
          key: t.key,
          label: t.label,
          icon: t.icon as TabItem["icon"],
          activeTint: t.tint,
          badge: counts?.[t.key] ? (
            <span className="text-[10px] font-bold text-muted-foreground">
              {counts[t.key]}
            </span>
          ) : undefined,
        }))}
        active={tab}
        onSelect={(key) => switchTab(key as AttemptModule)}
      />

      {/* Section header + pagination */}
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <ActiveIcon size={18} weight="duotone" className={active.tint} />
          <div>
            <p className="text-sm font-semibold text-foreground leading-tight">{active.label} attempts</p>
            <p className="text-[11px] text-muted-foreground">
              {busy && !data ? "Loading…" : total === 0 ? "No attempts yet" : `${total} completed in total`}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <span className="text-[11px] text-muted-foreground">
            Page <span className="font-semibold text-foreground">{currentPage}</span> of{" "}
            <span className="font-semibold text-foreground">{totalPages}</span>
          </span>
          <button
            onClick={goPrev}
            disabled={currentPage <= 1 || busy}
            className="flex h-8 w-8 items-center justify-center rounded-lg bg-surface text-muted transition-colors hover:bg-border/60 disabled:opacity-40 disabled:hover:bg-surface"
          >
            <CaretLeft size={15} weight="bold" />
          </button>
          <button
            onClick={goNext}
            disabled={currentPage >= totalPages || busy}
            className="flex h-8 w-8 items-center justify-center rounded-lg border border-border bg-card text-muted-foreground transition-colors hover:bg-secondary disabled:opacity-40 disabled:hover:bg-card"
          >
            <CaretRight size={15} weight="bold" />
          </button>
        </div>
      </div>

      {/* Attempts list */}
      {busy && attempts.length === 0 ? (
        <AttemptSkeleton />
      ) : attempts.length === 0 ? (
        <div className="rounded-lg border border-dashed border-border px-6 py-14 text-center">
          <ActiveIcon size={28} weight="duotone" className={`mx-auto ${active.tint}`} />
          <p className="mt-3 text-sm font-semibold text-foreground">No {active.label.toLowerCase()} attempts yet</p>
          <p className="mt-0.5 text-xs text-muted-foreground">Finish a {active.label.toLowerCase()} test to see it here.</p>
          <Link
            href="/tests"
            className="btn-solid btn-solid-sm mt-4 inline-flex items-center gap-1.5 px-3.5 text-xs font-bold"
          >
            Start practising
          </Link>
        </div>
      ) : (
        <div className={`space-y-3 ${busy ? "opacity-60 transition-opacity" : ""}`}>
          {attempts.map((a) => {
            const part = partLabel(a.activityType);
            const links = attemptLinks(a);
            return (
              <div key={a.id} className="pane p-4 sm:p-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-sm font-bold text-foreground">{a.label}</h3>
                      {a.isDrill ? (
                        <span className="tag">
                          <Target size={11} weight="fill" className="text-amber-500" />
                          Drill
                        </span>
                      ) : null}
                      {a.incomplete ? (
                        <span className="tag">Incomplete</span>
                      ) : null}
                      {part ? (
                        <span className="tag">{part}</span>
                      ) : null}
                      {a.band != null ? (
                        <span className="tag font-bold text-foreground">Band {a.band.toFixed(1)}</span>
                      ) : a.pct != null ? (
                        <span className={`tag font-bold ${pctTone(a.pct)}`}>{a.pct}%</span>
                      ) : null}
                    </div>
                    <p className="mt-0.5 text-[11px] text-muted-foreground">Attempt ID: #{a.id.slice(-6)}</p>
                    <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-muted-foreground">
                      {a.total > 0 ? (
                        <span className="flex items-center gap-1">
                          <CheckCircle size={13} weight="duotone" />
                          {a.correct}/{a.total} correct
                        </span>
                      ) : null}
                      <span className="flex items-center gap-1">
                        <Clock size={13} weight="duotone" />
                        {fmtDate(a.completedAt)}
                      </span>
                      <span className="flex items-center gap-1">
                        <Clock size={13} weight="duotone" />
                        Time spent: {fmtTime(a.timeSpent)}
                      </span>
                    </div>
                  </div>
                  <div className="flex shrink-0 flex-wrap items-center gap-2">
                    {links.review ? (
                      <Link
                        href={links.review}
                        className={`flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-bold transition-colors active:scale-[0.98] ${REVIEW_BTN}`}
                      >
                        <ChartBar size={15} weight="bold" />
                        Review attempt
                      </Link>
                    ) : null}
                    <Link
                      href={links.again}
                      className={`flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-bold transition-colors active:scale-[0.98] ${REVIEW_BTN}`}
                    >
                      <ArrowClockwise size={15} weight="bold" />
                      Practise again
                    </Link>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </>
  );
}
