"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { ArrowLeft, CheckCircle2, Target } from "lucide-react";

import Navbar from "@/components/Navbar";
import { CARD_CHIP, FreeBadge, ProBadge, ProPaywall } from "@/components/ProPaywall";
import { Badge } from "@/components/ui/badge";
import { Pagination } from "@/components/ui/pagination";
import { usePro } from "@/hooks/usePro";
import { canAccess, selectFreeDrillIds } from "@/lib/pro/access";
import { pricingHref } from "@/lib/pro/return-path";
import { cn } from "@/lib/utils";
import { syncCompletedDrills, useCompletedDrills } from "@/lib/completed-drills";
import type { QuestionType } from "@/data/cambridge/types";
import type { Drill, DrillDifficulty } from "@/data/drills/types";

const DIFFICULTY_CHIP: Record<DrillDifficulty, string> = {
  easy: "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 uppercase",
  medium: "border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-400 uppercase",
  hard: "border-rose-500/30 bg-rose-500/10 text-rose-700 dark:text-rose-400 uppercase",
};

import { DrillRunner } from "./drill-runner";

export interface DrillTypeMeta {
  type: QuestionType;
  label: string;
  slug: string;
}

interface DrillTypeShellProps {
  allReadingDrills: Drill[];
  readingMeta: DrillTypeMeta | null;
  listeningMeta: DrillTypeMeta | null;
  listeningDrills: Drill[] | null;
}

const PER_PAGE = 20;
type DiffFilter = "all" | DrillDifficulty;

function sourceLabel(source: string): string {
  if (source.startsWith("ai-gen:")) return "Daily";
  if (source.startsWith("cambridge-")) return "Cambridge";
  if (source.startsWith("voa/")) return "VOA";
  return "Drill";
}

function DrillCard({
  drill,
  slug,
  isListening,
  locked,
  isFree,
  unlockHref,
}: {
  drill: Drill;
  slug: string;
  isListening: boolean;
  locked: boolean;
  isFree: boolean;
  unlockHref: string;
}) {
  const completed = useCompletedDrills();
  const isDone = completed.has(drill.id);

  const title =
    drill.passage?.title ??
    drill.listening?.context ??
    drill.source;

  const href = locked
    ? unlockHref
    : `/drills/${slug}?id=${encodeURIComponent(drill.id)}${isListening ? "&skill=listening" : ""}`;

  return (
    <Link
      href={href}
      className={cn(
        "block rounded-xl border hover:border-brand-primary/40 hover:shadow-sm transition-all p-4",
        isDone
          ? "border-emerald-300 bg-emerald-50/40 dark:border-emerald-900/60 dark:bg-emerald-950/20"
          : "border-border bg-card",
        locked && "opacity-90",
      )}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-1.5">
            {isDone && (
              <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-500" />
            )}
            <p className="text-sm font-semibold text-foreground truncate leading-snug">
              {title}
            </p>
          </div>
          <p className="mt-0.5 text-[11px] text-muted-foreground/60">
            {sourceLabel(drill.source)}
          </p>
        </div>
        <div className="flex flex-col items-end gap-1 shrink-0 mt-0.5">
          {locked ? <ProBadge /> : isFree ? <FreeBadge /> : null}
          {drill.difficulty && (
            <Badge
              variant="outline"
              className={cn(CARD_CHIP, DIFFICULTY_CHIP[drill.difficulty])}
            >
              {drill.difficulty}
            </Badge>
          )}
        </div>
      </div>
    </Link>
  );
}

function DrillListView({
  drills,
  meta,
  isListening,
  freeIds,
  unlockHref,
}: {
  drills: Drill[];
  meta: DrillTypeMeta;
  isListening: boolean;
  freeIds: Set<string>;
  unlockHref: string;
}) {
  const { isPro } = usePro();
  const [diffFilter, setDiffFilter] = useState<DiffFilter>("all");
  const [page, setPage] = useState(1);

  // Reconcile local "done" marks with the account's completed drills so the
  // checkmarks show on any device. TTL-guarded: at most one Firestore read per
  // ~10 min per device, no matter how many drill pages the user opens.
  useEffect(() => {
    void syncCompletedDrills();
  }, []);

  const hasDifficulty = drills.some((d) => d.difficulty);

  const filtered =
    diffFilter === "all"
      ? drills
      : drills.filter((d) => d.difficulty === diffFilter);

  const filterKey = diffFilter;
  const [prevFilterKey, setPrevFilterKey] = useState(filterKey);
  if (prevFilterKey !== filterKey) {
    setPrevFilterKey(filterKey);
    setPage(1);
  }

  const totalPages = Math.max(1, Math.ceil(filtered.length / PER_PAGE));
  const paged = filtered.slice((page - 1) * PER_PAGE, page * PER_PAGE);

  const backHref = isListening ? "/drills/listening" : "/drills/reading";

  const DIFF_CHIPS: Array<{ value: DiffFilter; label: string }> = [
    { value: "all", label: "All" },
    { value: "easy", label: "Easy" },
    { value: "medium", label: "Medium" },
    { value: "hard", label: "Hard" },
  ];

  return (
    <div className="min-h-screen bg-background text-foreground flex transition-colors duration-300">
      <Navbar />
      <div className="flex-1 p-6 md:p-8 overflow-y-auto space-y-6 max-w-5xl mx-auto w-full">
        {/* Header */}
        <div>
          <Link
            href={backHref}
            className="inline-flex items-center gap-1 text-xs font-semibold text-muted-foreground hover:text-brand-primary transition-colors mb-4"
          >
            <ArrowLeft className="h-3 w-3" />
            Back to drills
          </Link>
          <div className="flex items-center gap-2 text-brand-primary mb-1">
            <Target className="h-4 w-4" />
            <span className="text-xsmall uppercase tracking-widest font-semibold text-brand-primary/90">
              {isListening ? "Listening" : "Reading"} · Focused Practice
            </span>
          </div>
          <h1 className="text-2xl font-semibold tracking-tight text-foreground">
            {meta.label}
          </h1>
          <p className="text-xs text-muted-foreground mt-0.5">
            {drills.length} drill{drills.length === 1 ? "" : "s"} available
          </p>
        </div>

        {/* Difficulty filter chips */}
        {hasDifficulty && (
          <div className="flex flex-wrap gap-1.5">
            {DIFF_CHIPS.map(({ value, label }) => {
              const active = diffFilter === value;
              return (
                <button
                  key={value}
                  onClick={() => setDiffFilter(value)}
                  className={cn(
                    "text-[11px] font-semibold px-3 py-1 rounded-full border transition-all cursor-pointer",
                    active
                      ? value === "easy"
                        ? "bg-emerald-500/10 border-emerald-500/30 text-emerald-700 dark:text-emerald-400"
                        : value === "medium"
                          ? "bg-amber-500/10 border-amber-500/30 text-amber-700 dark:text-amber-400"
                          : value === "hard"
                            ? "bg-rose-500/10 border-rose-500/30 text-rose-700 dark:text-rose-400"
                            : "bg-brand-surface border-brand-primary/30 text-brand-primary"
                      : "border-border/70 bg-card text-muted-foreground/70 hover:text-foreground hover:border-border",
                  )}
                >
                  {label}
                </button>
              );
            })}
          </div>
        )}

        {/* Grid */}
        {paged.length > 0 ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {paged.map((drill) => {
              const isFree = freeIds.has(drill.id);
              const locked = !canAccess(isPro, isFree);
              return (
                <DrillCard
                  key={drill.id}
                  drill={drill}
                  slug={meta.slug}
                  isListening={isListening}
                  locked={locked}
                  isFree={isFree}
                  unlockHref={unlockHref}
                />
              );
            })}
          </div>
        ) : (
          <div className="py-16 text-center text-xs text-muted-foreground">
            No drills match this filter.
          </div>
        )}

        <Pagination page={page} totalPages={totalPages} onPageChange={setPage} />
      </div>
    </div>
  );
}

export function DrillTypeShell({
  allReadingDrills,
  readingMeta,
  listeningMeta,
  listeningDrills,
}: DrillTypeShellProps) {
  const sp = useSearchParams();
  const pathname = usePathname();
  const { isPro, loading: proLoading } = usePro();

  const isListening =
    (sp.get("skill") === "listening" && !!listeningMeta) ||
    (!readingMeta && !!listeningMeta);

  const meta = (isListening ? listeningMeta : readingMeta)!;
  const allDrills = useMemo(
    () => (isListening ? (listeningDrills ?? []) : allReadingDrills),
    [isListening, listeningDrills, allReadingDrills],
  );

  // Free tier: first drill of each question-type category.
  const freeIds = useMemo(
    () => selectFreeDrillIds(allDrills.map((d) => d.id)),
    [allDrills],
  );

  // Return to this list after leaving pricing (strip ?id= so we don't reopen a locked drill).
  const listQs = new URLSearchParams();
  if (isListening) listQs.set("skill", "listening");
  const listPath =
    pathname + (listQs.toString() ? `?${listQs.toString()}` : "");
  const unlockHref = pricingHref(listPath);

  const drillId = sp.get("id");

  // A drill was selected from the list — run it full-screen (or paywall).
  if (drillId) {
    const drill = allDrills.find((d) => d.id === drillId);
    if (drill) {
      const isFree = freeIds.has(drill.id);
      const allowed = canAccess(isPro, isFree);
      const backHref = `/drills/${meta.slug}${isListening ? "?skill=listening" : ""}`;

      if (!allowed) {
        if (proLoading) {
          return (
            <div className="min-h-screen bg-background flex items-center justify-center">
              <div className="h-8 w-8 rounded-full border-2 border-brand-primary/30 border-t-brand-primary animate-spin" />
            </div>
          );
        }
        return (
          <div className="min-h-screen bg-background text-foreground flex">
            <Navbar />
            <div className="flex-1">
              <ProPaywall
                variant="page"
                title="Unlock more drills"
                description={`Free includes one ${meta.label} drill. Get Pro for the full set of focused practice.`}
                freeHint="Free: 1 drill per question type · Pro: unlimited drills"
              />
            </div>
          </div>
        );
      }

      return (
        <DrillRunner
          key={drillId}
          drills={[drill]}
          type={meta.type}
          label={meta.label}
          backHref={backHref}
        />
      );
    }
  }

  // Default: show the paginated list.
  if (allDrills.length === 0) {
    return (
      <div className="min-h-screen bg-background text-foreground flex transition-colors duration-300">
        <Navbar />
        <div className="flex-1 p-6 md:p-8 overflow-y-auto max-w-3xl mx-auto w-full space-y-6">
          <Link
            href={isListening ? "/drills/listening" : "/drills/reading"}
            className="inline-flex items-center gap-1 text-xs font-semibold text-muted-foreground hover:text-brand-primary transition-colors"
          >
            <ArrowLeft className="h-3 w-3" />
            Back to drills
          </Link>
          <div className="py-16 text-center space-y-3 max-w-md mx-auto">
            <div className="mx-auto h-10 w-10 rounded-xl bg-brand-surface border border-brand-primary/15 text-brand-primary flex items-center justify-center">
              <Target className="h-5 w-5" />
            </div>
            <h2 className="text-base font-semibold text-foreground">
              No drills available yet for this question type
            </h2>
            <p className="text-xs text-muted-foreground leading-relaxed">
              No drills have been authored for{" "}
              <strong className="text-foreground">{meta.label}</strong>{" "}
              yet. Check back soon.
            </p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <DrillListView
      drills={allDrills}
      meta={meta}
      isListening={isListening}
      freeIds={freeIds}
      unlockHref={unlockHref}
    />
  );
}
