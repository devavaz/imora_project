"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useUrlParam } from "@/hooks/useUrlParam";
import {
  ArrowLeft,
  Target,
} from "@phosphor-icons/react";
import { Crosshair, Warning, Wrench } from "@phosphor-icons/react";

import Navbar from "@/components/Navbar";
import { useAuth } from "@/context/AuthContext";
import { CARD_CHIP, FreeBadge, ProBadge, ProPaywall } from "@/components/ProPaywall";
import { Badge } from "@/components/ui/badge";
import { usePro } from "@/hooks/usePro";
import { canAccess } from "@/lib/pro/access";
import { pricingHref } from "@/lib/pro/return-path";
import { readPlanReturn } from "@/lib/plan-return";
import { cn } from "@/lib/utils";
import { syncCompletedDrills, useCompletedDrills } from "@/lib/completed-drills";
import TopicReel, { type ReelItem } from "@/components/drills/topic-reel";
import { BoardShell, BriefLayout, BriefRow } from "@/components/drills/productive/shell";
import { getTypeCoaching } from "@/data/drills/type-coaching";
import type { QuestionType } from "@/data/cambridge/types";
import type { Drill, DrillDifficulty } from "@/data/drills/types";
import type { DrillListPage } from "@/lib/drills-wire";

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

/**
 * Same shape as `productive/shell.tsx`'s `SKILL_TONE`, for the two skills
 * that module doesn't cover — this page wears the same board chrome
 * (`BoardShell`/`BriefLayout`/`BriefRow`) as a Writing or Speaking drill.
 */
const RECEPTIVE_TONE: Record<"reading" | "listening", { text: string; bg: string; chip: string; label: string }> = {
  reading: {
    text: "text-module-reading",
    bg: "bg-module-reading-surface",
    chip: "bg-module-reading",
    label: "Reading",
  },
  listening: {
    text: "text-module-listening",
    bg: "bg-module-listening-surface",
    chip: "bg-module-listening",
    label: "Listening",
  },
};

function toneFor(isListening: boolean) {
  return RECEPTIVE_TONE[isListening ? "listening" : "reading"];
}

import { Spinner } from "@/components/ui/spinner";

const AuthModal = dynamic(() => import("@/components/AuthModal"), { ssr: false });
// The runner carries the whole question renderer; the topic list never needs
// it. `DrillRunnerLoader` starts this download beside its drill fetch, so
// opening a drill does not wait on the two in turn.
const loadRunner = () => import("./drill-runner").then((m) => m.DrillRunner);
const DrillRunner = dynamic(loadRunner);

export interface DrillTypeMeta {
  type: QuestionType;
  label: string;
  slug: string;
}

interface DrillTypeShellProps {
  readingMeta: DrillTypeMeta | null;
  listeningMeta: DrillTypeMeta | null;
  initialList: DrillListPage;
}

type DiffFilter = "all" | DrillDifficulty;
const DIFF_VALUES: readonly DiffFilter[] = ["all", "easy", "medium", "hard"];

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

/** Small trailing badge for a reel row: Pro-lock/Free, then difficulty. */
function DrillMeta({
  locked,
  isFree,
  difficulty,
}: {
  locked: boolean;
  isFree: boolean;
  difficulty?: DrillDifficulty;
}) {
  return (
    <span className="flex shrink-0 items-center gap-1">
      {locked ? <ProBadge /> : isFree ? <FreeBadge /> : null}
      {difficulty && (
        <Badge variant="outline" className={cn(CARD_CHIP, DIFFICULTY_CHIP[difficulty])}>
          {difficulty}
        </Badge>
      )}
    </span>
  );
}

/**
 * Each option's active state borrows the same emerald/amber/rose reading as
 * `DIFFICULTY_CHIP` on the reel rows below it, so picking "Easy" here and
 * seeing green badges in the list is one colour, not a coincidence.
 */
const DIFF_CHIPS: Array<{ value: DiffFilter; label: string; active: string }> = [
  {
    value: "all",
    label: "All",
    active: "bg-foreground text-background shadow-sm",
  },
  {
    value: "easy",
    label: "Easy",
    active: "bg-emerald-500/15 text-emerald-700 shadow-sm dark:bg-emerald-500/20 dark:text-emerald-300",
  },
  {
    value: "medium",
    label: "Medium",
    active: "bg-amber-500/15 text-amber-700 shadow-sm dark:bg-amber-500/20 dark:text-amber-300",
  },
  {
    value: "hard",
    label: "Hard",
    active: "bg-rose-500/15 text-rose-700 shadow-sm dark:bg-rose-500/20 dark:text-rose-300",
  },
];

function DrillReelView({
  meta,
  isListening,
  freeIds,
  unlockHref,
  initialList,
}: {
  meta: DrillTypeMeta;
  isListening: boolean;
  freeIds: Set<string>;
  unlockHref: string;
  initialList: DrillListPage;
}) {
  const { isPro } = usePro();
  const router = useRouter();
  const pathname = usePathname();
  const planReturn = readPlanReturn(useSearchParams());
  const completed = useCompletedDrills();
  /* In the address (`?diff=hard`) and carried into a drill's link, so opening a
     drill and coming back lands on the same filtered list. */
  const [diffParam, setDiffFilter] = useUrlParam("diff", "all");
  const diffFilter: DiffFilter = DIFF_VALUES.includes(diffParam as DiffFilter) ? (diffParam as DiffFilter) : "all";

  useEffect(() => {
    void syncCompletedDrills();
  }, []);

  const skill: "reading" | "listening" = isListening ? "listening" : "reading";
  const tone = toneFor(isListening);
  const coaching = getTypeCoaching(meta.type, skill);
  // A drill opened from the study plan goes back to the plan, not to the
  // drill hub — the plan is the queue the reader is working through, and the
  // hub is a shelf they never opened. See `lib/plan-return.ts`.
  const backHref = planReturn ?? (isListening ? "/drills/listening" : "/drills/reading");
  const hasDifficulty = initialList.hasDifficulty;

  const filteredCards = useMemo(
    () =>
      diffFilter === "all"
        ? initialList.cards
        : initialList.cards.filter((c) => c.difficulty === diffFilter),
    [initialList.cards, diffFilter],
  );

  const items: ReelItem[] = useMemo(
    () =>
      filteredCards.map((card) => {
        const isFree = freeIds.has(card.id);
        const locked = !canAccess(isPro, isFree);
        return {
          id: card.id,
          title: cleanCardTitle(card.title || card.source),
          meta: <DrillMeta locked={locked} isFree={isFree} difficulty={card.difficulty} />,
          locked,
        };
      }),
    [filteredCards, freeIds, isPro],
  );

  const done = useMemo(() => [...completed], [completed]);

  const onStart = useCallback(
    (id: string) => {
      const isFree = freeIds.has(id);
      const locked = !canAccess(isPro, isFree);
      if (locked) {
        router.push(unlockHref);
        return;
      }
      const qs = new URLSearchParams();
      qs.set("id", id);
      if (isListening) qs.set("skill", "listening");
      if (diffFilter !== "all") qs.set("diff", diffFilter);
      router.push(`${pathname}?${qs.toString()}`);
    },
    [freeIds, isPro, unlockHref, isListening, pathname, router, diffFilter],
  );

  return (
    <BoardShell
      back={backHref}
      backLabel={`Back to ${tone.label} drills`}
      dot={tone.chip}
      title={meta.label}
      srTitle={`${tone.label} drill: ${meta.label}`}
    >
      <BriefLayout
        title={meta.label}
        rows={
          <>
            <BriefRow icon={<Crosshair size={16} weight="bold" />} label="Trains" text={coaching.trains} />
            <BriefRow
              icon={<Warning size={16} weight="bold" />}
              label="Trap"
              text={coaching.trap}
              tone="text-coral"
            />
            <BriefRow icon={<Wrench size={16} weight="bold" />} label="Move" text={coaching.improve} />
          </>
        }
        extra={
          hasDifficulty ? (
            <div
              role="radiogroup"
              aria-label="Filter by difficulty"
              className="inline-flex gap-1 rounded-lg bg-secondary/60 p-1"
            >
              {DIFF_CHIPS.map(({ value, label, active }) => {
                const selected = diffFilter === value;
                return (
                  <button
                    key={value}
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    onClick={() => setDiffFilter(value)}
                    className={cn(
                      "cursor-pointer rounded-md px-3 py-1.5 text-xs font-semibold transition-colors",
                      selected ? active : "text-muted hover:text-foreground",
                    )}
                  >
                    {label}
                  </button>
                );
              })}
            </div>
          ) : undefined
        }
        action={
          items.length > 0 ? (
            <TopicReel items={items} done={done} onStart={onStart} />
          ) : (
            <p className="text-xs text-muted-foreground">No drills match this filter.</p>
          )
        }
      />
    </BoardShell>
  );
}

function DrillRunnerLoader({
  drillId,
  meta,
  isFree,
  backHref,
}: {
  drillId: string;
  meta: DrillTypeMeta;
  isFree: boolean;
  backHref: string;
}) {
  const { isPro, loading: proLoading } = usePro();
  const pinnedRef = useRef<{ id: string; drill: Drill } | null>(null);
  const [drill, setDrill] = useState<Drill | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    // A failed chunk is retried, and reported, when the runner renders.
    loadRunner().catch(() => {});
  }, []);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    void (async () => {
      try {
        // Opening a drill is a read, so a 5xx or a dropped radio is worth
        // asking again — the route answers 503 rather than 404 when the
        // database is briefly out of reach, precisely so this can. Three
        // attempts, backing off, then the reader is told.
        let res: Response | null = null;
        for (let attempt = 1; attempt <= 3 && !cancelled; attempt += 1) {
          try {
            res = await fetch(`/api/drills/item?id=${encodeURIComponent(drillId)}`);
            if (res.status < 500) break;
          } catch {
            res = null;
          }
          if (attempt < 3) await new Promise((r) => setTimeout(r, 400 * attempt));
        }
        if (cancelled) return;
        if (!res || !res.ok) {
          if (!cancelled) {
            setError(res?.status === 404 ? "Drill not found" : "Could not load drill");
          }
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

  // Once a drill is on screen it stays on screen. Every branch below this one
  // replaces the runner with something else, and replacing it *unmounts* it —
  // taking with it every answer the student has entered, which reads as the
  // page resetting itself under them. The gates are here to decide whether to
  // open a drill, not to re-litigate one already open, so the first allowed
  // drill is pinned and re-rendered from then on. (`usePro` no longer reports a
  // background refetch as `loading`, which is what used to trip this; pinning
  // is what stops the next such refetch from mattering at all.) Keyed by id, so
  // moving to a different drill still loads through the gates.
  if (pinnedRef.current && pinnedRef.current.id !== drillId) pinnedRef.current = null;
  if (drill && canAccess(isPro, isFree)) pinnedRef.current = { id: drillId, drill };
  const pinned = pinnedRef.current?.drill;
  if (pinned) {
    return (
      <DrillRunner
        key={drillId}
        drills={[pinned]}
        type={meta.type}
        label={meta.label}
        backHref={backHref}
      />
    );
  }

  if (loading || proLoading) {
    return (
      <div className="min-h-screen bg-background text-foreground flex">
        <Navbar />
        <div className="flex-1 flex items-center justify-center">
          <Spinner size={30} label="Loading drill" />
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

  if (!canAccess(isPro, isFree)) {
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

  // Unreachable: `drill` is non-null and access is allowed, so the pin above
  // has already returned the runner.
  return null;
}

export function DrillTypeShell({
  readingMeta,
  listeningMeta,
  initialList,
}: DrillTypeShellProps) {
  const { user, loading: authLoading } = useAuth();
  const sp = useSearchParams();
  const planReturn = readPlanReturn(sp);
  const pathname = usePathname();

  const isListening =
    (sp.get("skill") === "listening" && !!listeningMeta) ||
    (!readingMeta && !!listeningMeta);

  const meta = (isListening ? listeningMeta : readingMeta)!;

  const freeIds = useMemo(
    () => new Set(initialList.freeIds ?? []),
    [initialList.freeIds],
  );

  const listPath = pathname + (isListening ? "?skill=listening" : "");
  const unlockHref = pricingHref(listPath);

  const drillId = sp.get("id");

  if (drillId) {
    /* Back to the list the reader left: same skill, same difficulty filter. */
    const back = new URLSearchParams();
    if (isListening) back.set("skill", "listening");
    const diff = sp.get("diff");
    if (diff && DIFF_VALUES.includes(diff as DiffFilter) && diff !== "all") back.set("diff", diff);
    const backQuery = back.toString();
    const backHref = planReturn ?? `/drills/${meta.slug}${backQuery ? `?${backQuery}` : ""}`;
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
        isFree={isFree}
        backHref={backHref}
      />
    );
  }

  if (initialList.total === 0) {
    const tone = toneFor(isListening);
    return (
      <BoardShell
        back={isListening ? "/drills/listening" : "/drills/reading"}
        backLabel={`Back to ${tone.label} drills`}
        dot={tone.chip}
        title={meta.label}
        srTitle={`${tone.label} drill: ${meta.label}`}
      >
        <div className="flex min-h-0 flex-1 flex-col items-center justify-center gap-3 px-5 py-10 text-center">
          <div className="mx-auto h-10 w-10 rounded-lg bg-brand-surface border border-brand-primary/15 text-brand-primary flex items-center justify-center">
            <Target className="h-5 w-5" />
          </div>
          <h2 className="text-base font-semibold text-foreground">
            No drills available yet for this question type
          </h2>
          <p className="max-w-md text-xs text-muted-foreground leading-relaxed">
            No drills have been authored for{" "}
            <strong className="text-foreground">{meta.label}</strong> yet. Check back
            soon.
          </p>
        </div>
      </BoardShell>
    );
  }

  return (
    <DrillReelView
      meta={meta}
      isListening={isListening}
      freeIds={freeIds}
      unlockHref={unlockHref}
      initialList={initialList}
    />
  );
}
