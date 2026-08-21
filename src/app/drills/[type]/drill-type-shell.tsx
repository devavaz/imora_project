"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { ArrowLeft, CheckCircle2, Target } from "lucide-react";

import Navbar from "@/components/Navbar";
import { useAuth } from "@/context/AuthContext";
import { PageHeader, PageShell } from "@/components/PageShell";
import { CARD_CHIP, FreeBadge, ProBadge, ProPaywall } from "@/components/ProPaywall";
import { Badge } from "@/components/ui/badge";
import { Pagination } from "@/components/ui/pagination";
import { usePro } from "@/hooks/usePro";
import { canAccess } from "@/lib/pro/access";
import { pricingHref } from "@/lib/pro/return-path";
import { cn } from "@/lib/utils";
import { syncCompletedDrills, useCompletedDrills } from "@/lib/completed-drills";
import type { QuestionType } from "@/data/cambridge/types";
import type { Drill, DrillDifficulty } from "@/data/drills/types";
import type { DrillListCard, DrillListPage } from "@/data/drills/queries";

/**
 * Difficulty is a three-step state, so it reads as coloured text on the bare
 * card — the filled-and-bordered pills this replaced stacked a third boxed
 * element next to the Pro and Free badges.
 */
const DIFFICULTY_CHIP: Record<DrillDifficulty, string> = {
  easy: "border-transparent bg-transparent text-emerald-600 uppercase",
  medium: "border-transparent bg-transparent text-amber-600 uppercase",
  hard: "border-transparent bg-transparent text-rose-600 uppercase",
};

import { DrillRunner } from "./drill-runner";

const AuthModal = dynamic(() => import("@/components/AuthModal"), { ssr: false });

export interface DrillTypeMeta {
  type: QuestionType;
  label: string;
  slug: string;
}

interface DrillTypeShellProps {
  readingMeta: DrillTypeMeta | null;
  listeningMeta: DrillTypeMeta | null;
  initialList: DrillListPage;
  initialPage: number;
  initialDiff: DiffFilter;
}

const PER_PAGE = 20;
type DiffFilter = "all" | DrillDifficulty;

function sourceLabel(source: string): string {
  if (source.startsWith("ai-gen:")) return "Daily";
  if (source.startsWith("cambridge-")) return "Cambridge";
  if (source.startsWith("voa/")) return "VOA";
  if (source.startsWith("listening/")) return "Listening";
  return "Drill";
}

function cleanCardTitle(raw: string): string {
  let t = raw.trim();
  t = t
    .replace(/\s*[·•|]\s*Imora.*$/i, "")
    .replace(/\s*[·•|]\s*Kokoro.*$/i, "")
    .replace(/^Lecture:\s*/i, "")
    .replace(/^Section\s+\d+\s*[-—:·|]\s*/i, "")
    .replace(/^Section\s+\d+\b\s*/i, "")
    .replace(/^a\s+university\s+lecture\s+(on|about)\s+(the\s+)?/i, "")
    .replace(/^part of a\s+university\s+lecture\s+(on|about)\s+(the\s+)?/i, "")
    .replace(/^a\s+lecture\s+(on|about)\s+(the\s+)?/i, "")
    .trim();
  const m = t.match(/^(?:a\s+)?university\s+.+?\s+(?:on|about)\s+(?:the\s+)?(.+)$/i);
  if (m?.[1]) t = m[1].trim();
  if (!t) return raw;
  return t.charAt(0).toUpperCase() + t.slice(1);
}

function DrillCard({
  card,
  slug,
  isListening,
  locked,
  isFree,
  unlockHref,
  currentPage,
  diffFilter,
}: {
  card: DrillListCard;
  slug: string;
  isListening: boolean;
  locked: boolean;
  isFree: boolean;
  unlockHref: string;
  currentPage: number;
  diffFilter: DiffFilter;
}) {
  const completed = useCompletedDrills();
  const isDone = completed.has(card.id);
  const title = cleanCardTitle(card.title || card.source);

  const qs = new URLSearchParams();
  qs.set("id", card.id);
  if (isListening) qs.set("skill", "listening");
  if (currentPage > 1) qs.set("page", String(currentPage));
  if (diffFilter !== "all") qs.set("diff", diffFilter);
  const href = locked ? unlockHref : `/drills/${slug}?${qs.toString()}`;

  return (
    <Link
      href={href}
      className={cn(
        "block rounded-lg border border-l-2 border-black/[0.06] bg-card p-4 transition-colors hover:bg-surface/60",
        isDone ? "border-l-emerald-500/70" : "border-l-transparent",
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
            {sourceLabel(card.source)}
          </p>
        </div>
        <div className="flex flex-col items-end gap-1 shrink-0 mt-0.5">
          {locked ? <ProBadge /> : isFree ? <FreeBadge /> : null}
          {card.difficulty && (
            <Badge
              variant="outline"
              className={cn(CARD_CHIP, DIFFICULTY_CHIP[card.difficulty])}
            >
              {card.difficulty}
            </Badge>
          )}
        </div>
      </div>
    </Link>
  );
}

function DrillListView({
  meta,
  isListening,
  freeIds,
  unlockHref,
  initialList,
  initialPage,
  initialDiff,
}: {
  meta: DrillTypeMeta;
  isListening: boolean;
  freeIds: Set<string>;
  unlockHref: string;
  initialList: DrillListPage;
  initialPage: number;
  initialDiff: DiffFilter;
}) {
  const { isPro } = usePro();
  const sp = useSearchParams();
  const router = useRouter();
  const [diffFilter, setDiffFilterState] = useState<DiffFilter>(initialDiff);
  const [page, setPage] = useState(initialPage);
  const [list, setList] = useState<DrillListPage>(initialList);
  const [loadingPage, setLoadingPage] = useState(false);

  useEffect(() => {
    void syncCompletedDrills();
  }, []);

  // Keep local state in sync when the server re-renders with new searchParams.
  useEffect(() => {
    setList(initialList);
    setPage(initialPage);
    setDiffFilterState(initialDiff);
  }, [initialList, initialPage, initialDiff]);

  const fetchPage = useCallback(
    async (nextPage: number, nextDiff: DiffFilter) => {
      setLoadingPage(true);
      try {
        const qs = new URLSearchParams();
        qs.set("type", meta.slug);
        qs.set("skill", isListening ? "listening" : "reading");
        qs.set("page", String(nextPage));
        qs.set("pageSize", String(PER_PAGE));
        if (nextDiff !== "all") qs.set("diff", nextDiff);
        const res = await fetch(`/api/drills/list?${qs.toString()}`);
        if (!res.ok) return;
        const data = (await res.json()) as DrillListPage;
        setList(data);
        setPage(data.page);
      } finally {
        setLoadingPage(false);
      }
    },
    [meta.slug, isListening],
  );

  const backHref = isListening ? "/drills/listening" : "/drills/reading";

  function replaceListQuery(next: { page?: number; diff?: DiffFilter }) {
    const params = new URLSearchParams(sp.toString());
    params.delete("id");
    const nextPage = next.page ?? page;
    const nextDiff = next.diff ?? diffFilter;
    if (nextPage <= 1) params.delete("page");
    else params.set("page", String(nextPage));
    if (nextDiff === "all") params.delete("diff");
    else params.set("diff", nextDiff);
    const q = params.toString();
    router.replace(q ? `?${q}` : "?", { scroll: false });
  }

  function setDiffFilter(value: DiffFilter) {
    setDiffFilterState(value);
    setPage(1);
    replaceListQuery({ page: 1, diff: value });
    void fetchPage(1, value);
  }

  function onPageChange(newPage: number) {
    setPage(newPage);
    replaceListQuery({ page: newPage });
    void fetchPage(newPage, diffFilter);
  }

  const DIFF_CHIPS: Array<{ value: DiffFilter; label: string }> = [
    { value: "all", label: "All" },
    { value: "easy", label: "Easy" },
    { value: "medium", label: "Medium" },
    { value: "hard", label: "Hard" },
  ];

  const cards = list.cards;
  const totalPages = list.totalPages;
  const hasDifficulty = list.hasDifficulty;

  return (
    <div className="min-h-screen bg-background text-foreground flex-col transition-colors duration-300">
      <Navbar />
      <PageShell>
        <div>
          <Link
            href={backHref}
            className="inline-flex items-center gap-1 text-xs font-semibold text-muted-foreground hover:text-brand-primary transition-colors mb-4"
          >
            <ArrowLeft className="h-3 w-3" />
            Back to drills
          </Link>
          <PageHeader
            title={meta.label}
            description={`${list.total} drill${list.total === 1 ? "" : "s"} available`}
          />
        </div>

        {hasDifficulty && (
          <div className="flex flex-wrap gap-1.5">
            {DIFF_CHIPS.map(({ value, label }) => {
              const active = diffFilter === value;
              return (
                <button
                  key={value}
                  type="button"
                  onClick={() => setDiffFilter(value)}
                  className={cn(
                    "cursor-pointer rounded-full border px-3 py-1 text-[11px] font-semibold transition-colors",
                    active
                      ? "border-transparent bg-foreground text-white"
                      : "border-transparent bg-surface text-muted hover:text-foreground",
                  )}
                >
                  {label}
                </button>
              );
            })}
          </div>
        )}

        <div className={cn(loadingPage && "opacity-60 pointer-events-none transition-opacity")}>
          {cards.length > 0 ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {cards.map((card) => {
                const isFree = freeIds.has(card.id);
                const locked = !canAccess(isPro, isFree);
                return (
                  <DrillCard
                    key={card.id}
                    card={card}
                    slug={meta.slug}
                    isListening={isListening}
                    locked={locked}
                    isFree={isFree}
                    unlockHref={unlockHref}
                    currentPage={page}
                    diffFilter={diffFilter}
                  />
                );
              })}
            </div>
          ) : (
            <div className="py-16 text-center text-xs text-muted-foreground">
              No drills match this filter.
            </div>
          )}
        </div>

        <Pagination page={page} totalPages={totalPages} onPageChange={onPageChange} />
      </PageShell>
    </div>
  );
}

function DrillRunnerLoader({
  drillId,
  meta,
  isListening,
  isFree,
  unlockHref,
  backHref,
}: {
  drillId: string;
  meta: DrillTypeMeta;
  isListening: boolean;
  isFree: boolean;
  unlockHref: string;
  backHref: string;
}) {
  const { isPro, loading: proLoading } = usePro();
  const [drill, setDrill] = useState<Drill | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    void (async () => {
      try {
        const res = await fetch(`/api/drills/item?id=${encodeURIComponent(drillId)}`);
        if (!res.ok) {
          if (!cancelled) setError(res.status === 404 ? "Drill not found" : "Could not load drill");
          return;
        }
        const data = (await res.json()) as { drill: Drill };
        if (!cancelled) setDrill(data.drill);
      } catch {
        if (!cancelled) setError("Could not load drill");
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [drillId]);

  if (loading || proLoading) {
    return (
      <div className="min-h-screen bg-background text-foreground flex">
        <Navbar />
        <div className="flex-1 flex items-center justify-center">
          <div className="h-8 w-8 rounded-full border-2 border-brand-primary/30 border-t-brand-primary animate-spin" />
        </div>
      </div>
    );
  }

  if (error || !drill) {
    return (
      <div className="min-h-screen bg-background text-foreground flex">
        <Navbar />
        <div className="flex-1 p-8 max-w-lg mx-auto space-y-4">
          <Link
            href={backHref}
            className="inline-flex items-center gap-1 text-xs font-semibold text-muted-foreground hover:text-brand-primary"
          >
            <ArrowLeft className="h-3 w-3" />
            Back
          </Link>
          <p className="text-sm text-muted-foreground">{error ?? "Drill not found"}</p>
        </div>
      </div>
    );
  }

  const allowed = canAccess(isPro, isFree);
  if (!allowed) {
    return (
      <div className="min-h-screen bg-background text-foreground flex">
        <Navbar />
        <div className="flex-1">
          {/* min-h-screen (not the default 60vh) so the card lands on the
              vertical centre of the viewport, not the top two-thirds of it. */}
          <ProPaywall
            className="min-h-screen"
            variant="page"
            title="Unlock more drills"
            description={`Free includes one ${meta.label} drill. Get Pro for the full set of focused practice.`}
            freeHint="Free: 1 drill per question type · Pro: unlimited drills"
            secondaryHref={backHref}
            secondaryLabel="Browse free drills"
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

export function DrillTypeShell({
  readingMeta,
  listeningMeta,
  initialList,
  initialPage,
  initialDiff,
}: DrillTypeShellProps) {
  const { user, loading: authLoading } = useAuth();
  const sp = useSearchParams();
  const pathname = usePathname();

  const isListening =
    (sp.get("skill") === "listening" && !!listeningMeta) ||
    (!readingMeta && !!listeningMeta);

  const meta = (isListening ? listeningMeta : readingMeta)!;

  const freeIds = useMemo(
    () => new Set(initialList.freeIds ?? []),
    [initialList.freeIds],
  );

  const listQs = new URLSearchParams();
  if (isListening) listQs.set("skill", "listening");
  const savedPageForList = sp.get("page");
  if (savedPageForList && savedPageForList !== "1") listQs.set("page", savedPageForList);
  const savedDiffForList = sp.get("diff");
  if (
    savedDiffForList === "easy" ||
    savedDiffForList === "medium" ||
    savedDiffForList === "hard"
  ) {
    listQs.set("diff", savedDiffForList);
  }
  const listPath = pathname + (listQs.toString() ? `?${listQs.toString()}` : "");
  const unlockHref = pricingHref(listPath);

  const drillId = sp.get("id");

  if (drillId) {
    const backQs = new URLSearchParams();
    if (isListening) backQs.set("skill", "listening");
    const savedPage = sp.get("page");
    if (savedPage && savedPage !== "1") backQs.set("page", savedPage);
    const savedDiff = sp.get("diff");
    if (savedDiff === "easy" || savedDiff === "medium" || savedDiff === "hard") {
      backQs.set("diff", savedDiff);
    }
    const backHref = `/drills/${meta.slug}${backQs.toString() ? `?${backQs.toString()}` : ""}`;
    const isFree = freeIds.has(drillId);

    if (authLoading) {
      return (
        <div className="min-h-screen bg-background text-foreground">
          <Navbar />
        </div>
      );
    }
    if (!user) {
      return (
        <div className="min-h-screen bg-background text-foreground">
          <Navbar />
          <AuthModal
            isOpen
            required
            initialView="signup"
            onClose={() => {
              /* required until sign-in */
            }}
          />
        </div>
      );
    }

    return (
      <DrillRunnerLoader
        drillId={drillId}
        meta={meta}
        isListening={isListening}
        isFree={isFree}
        unlockHref={unlockHref}
        backHref={backHref}
      />
    );
  }

  if (initialList.total === 0 && initialDiff === "all") {
    return (
      <div className="min-h-screen bg-background text-foreground flex-col transition-colors duration-300">
        <Navbar />
        <PageShell narrow>
          <Link
            href={isListening ? "/drills/listening" : "/drills/reading"}
            className="inline-flex items-center gap-1 text-xs font-semibold text-muted-foreground hover:text-brand-primary transition-colors"
          >
            <ArrowLeft className="h-3 w-3" />
            Back to drills
          </Link>
          <div className="py-16 text-center space-y-3 max-w-md mx-auto">
            <div className="mx-auto h-10 w-10 rounded-lg bg-brand-surface border border-brand-primary/15 text-brand-primary flex items-center justify-center">
              <Target className="h-5 w-5" />
            </div>
            <h2 className="text-base font-semibold text-foreground">
              No drills available yet for this question type
            </h2>
            <p className="text-xs text-muted-foreground leading-relaxed">
              No drills have been authored for{" "}
              <strong className="text-foreground">{meta.label}</strong> yet. Check back
              soon.
            </p>
          </div>
        </PageShell>
      </div>
    );
  }

  return (
    <DrillListView
      meta={meta}
      isListening={isListening}
      freeIds={freeIds}
      unlockHref={unlockHref}
      initialList={initialList}
      initialPage={initialPage}
      initialDiff={initialDiff}
    />
  );
}
