"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  CaretDown,
  Target,
} from "@phosphor-icons/react";

import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { PageHeader, PageShell } from "@/components/PageShell";
import { PreviewBanner } from "@/components/drills/preview-banner";
import { QuestionTypeArt } from "@/components/drills/question-type-art";
import { cn } from "@/lib/utils";
import type { QuestionType } from "@/data/cambridge/types";
import { DRILL_TYPES, LISTENING_DRILL_TYPES } from "@/data/drills/constants";
import { typeCardBlurb } from "@/data/drills/type-coaching";
import type { DailyLevelMatrix, DrillDifficulty } from "@/data/drills/types";
import {
  MIN_QUESTIONS_FOR_VERDICT,
  type TypeAccuracyMap,
} from "@/lib/drills/type-accuracy";

type LevelFilter = "All" | DrillDifficulty;

interface DrillsClientProps {
  listeningCounts: Record<QuestionType, number>;
  dailyLevelMatrix: DailyLevelMatrix;
  activeSkill: "reading" | "listening";
}

type DrillTypeDef = { type: QuestionType; label: string; slug: string };

/**
 * The learner's own accuracy per question type.
 *
 * Fetched after paint rather than awaited in the server component: the hub is
 * the same grid for everyone and should not wait on a per-user read to draw.
 * A signed-out visitor gets a 401 and simply sees the grid as before.
 */
function useTypeAccuracy(skill: "reading" | "listening") {
  const [state, setState] = useState<{
    byType: TypeAccuracyMap;
    weakest: QuestionType | null;
  }>({ byType: {}, weakest: null });

  useEffect(() => {
    let cancelled = false;
    fetch(`/api/drills/accuracy?skill=${skill}`, { credentials: "same-origin" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (cancelled || !d?.ok) return;
        setState({ byType: d.byType ?? {}, weakest: d.weakest ?? null });
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [skill]);

  return state;
}

/** Accuracy reads as a band of colour, not a bare percentage. */
function accuracyTone(accuracy: number): string {
  if (accuracy >= 0.8) return "border-emerald-300 bg-emerald-50 text-emerald-700 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300";
  if (accuracy >= 0.6) return "border-amber-300 bg-amber-50 text-amber-700 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-300";
  return "border-rose-300 bg-rose-50 text-rose-700 dark:border-rose-800 dark:bg-rose-950/40 dark:text-rose-300";
}

function sumCounts(
  counts: Record<QuestionType, number>,
  types: ReadonlyArray<DrillTypeDef> = DRILL_TYPES,
): number {
  return types.reduce((acc, t) => acc + (counts[t.type] ?? 0), 0);
}

export function DrillsClient({
  listeningCounts,
  dailyLevelMatrix,
  activeSkill,
}: DrillsClientProps) {
  const isListening = activeSkill === "listening";
  const activeTypes = isListening ? LISTENING_DRILL_TYPES : DRILL_TYPES;

  // Per-type Daily totals derived from the level matrix.
  const dailyCounts = {} as Record<QuestionType, number>;
  for (const { type } of DRILL_TYPES) {
    const m = dailyLevelMatrix[type];
    dailyCounts[type] = m ? m.easy + m.medium + m.hard : 0;
  }

  const [selectedLevel, setSelectedLevel] = useState<LevelFilter>("All");
  // Scoped to this hub's own skill — the two share almost every question type,
  // and an unscoped fold shows a reader their reading record on /drills/listening.
  const { byType, weakest } = useTypeAccuracy(isListening ? "listening" : "reading");

  const dailyFilteredCounts =
    selectedLevel === "All"
      ? dailyCounts
      : (Object.fromEntries(
          DRILL_TYPES.map(({ type }) => [
            type,
            dailyLevelMatrix[type]?.[selectedLevel] ?? 0,
          ]),
        ) as Record<QuestionType, number>);

  const dailyTotal = sumCounts(dailyCounts);
  const listeningTotal = sumCounts(listeningCounts, LISTENING_DRILL_TYPES);

  const counts = isListening ? listeningCounts : dailyFilteredCounts;

  const isActiveCategoryEmpty = isListening ? listeningTotal === 0 : dailyTotal === 0;

  const showLevelFilter = !isListening && !isActiveCategoryEmpty;
  const filtersActive = !isListening && selectedLevel !== "All";

  return (
    <PageShell>
      <PageHeader
        title="Drills"
        description={`Targeted practice for one IELTS ${isListening ? "Listening" : "Reading"} question type at a time.`}
      />

      {/* ─── BODY ─── */}
      {isActiveCategoryEmpty ? (
        <EmptyState />
      ) : (
        <>
          {/* Level filter — mirrors the Tests Hub pattern */}
          {showLevelFilter && (
            <div className="flex items-center gap-3 text-xs text-muted-foreground/55">
              <div className="flex items-center gap-1.5">
                <span>Level</span>
                <div className="relative flex items-center">
                  <select
                    value={selectedLevel}
                    onChange={(e) =>
                      setSelectedLevel(e.target.value as LevelFilter)
                    }
                    className="appearance-none bg-card text-foreground hover:text-brand-primary hover:border-brand-primary/25 transition-colors py-1 pl-2.5 pr-7 outline-none cursor-pointer border border-border/80 rounded-lg text-[11px] font-semibold shadow-3xs focus:ring-1 focus:ring-brand-primary/30"
                  >
                    <option value="All">All Levels</option>
                    <option value="easy">Easy</option>
                    <option value="medium">Medium</option>
                    <option value="hard">Hard</option>
                  </select>
                  <CaretDown className="absolute right-2.5 h-3 w-3 text-muted-foreground/55 pointer-events-none" />
                </div>
              </div>

              {filtersActive && (
                <button
                  onClick={() => setSelectedLevel("All")}
                  className="text-brand-primary hover:underline font-semibold text-[11px] cursor-pointer transition-colors"
                >
                  Reset
                </button>
              )}
            </div>
          )}

          {/* Drill type grid */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-semibold text-foreground tracking-tight">
                Choose a question type
              </h3>
              <span className="text-xsmall text-muted-foreground/55 font-mono">
                {activeTypes.length} types
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {activeTypes.map(({ type, label, slug }) => {
                const count = counts[type] ?? 0;
                const disabled = count === 0;
                const mine = byType[type];
                const isWeakest = weakest === type && !disabled;

                const href = isListening
                  ? `/drills/${slug}?skill=listening`
                  : selectedLevel === "All"
                    ? `/drills/${slug}?source=daily&level=all`
                    : `/drills/${slug}?source=daily&level=${selectedLevel}`;

                const card = (
                  <Card
                    className={cn(
                      "relative flex h-full min-h-[172px] flex-col justify-between overflow-hidden transition-all duration-200",
                      disabled
                        ? "cursor-not-allowed opacity-60"
                        : "cursor-pointer hover:border-brand-primary/15 hover:ring-brand-primary/25 group-hover:shadow-md",
                      isWeakest && "border-amber-300 ring-2 ring-amber-400/70",
                    )}
                  >
                    {/* The type's own shape on the page, the way the Writing
                        and Speaking hubs lead their cards. A glyph could not
                        tell the two three-way types apart, nor form from note
                        completion, nor map from diagram — the handout can. */}
                    <PreviewBanner className={disabled ? "opacity-40 grayscale" : undefined}>
                      <QuestionTypeArt type={type} />
                    </PreviewBanner>

                    {/* Only what varies rides on the banner: the reader's own
                        score on this type, and the one type that is their
                        weakest. The drill count is a fact about every card, so
                        it sits in the foot where the eye already scans. */}
                    {(isWeakest || (mine && mine.total >= MIN_QUESTIONS_FOR_VERDICT)) && (
                      <div className="pointer-events-none absolute inset-x-2 top-2 flex items-start justify-between gap-2">
                        {isWeakest ? (
                          <Badge
                            variant="outline"
                            className="border-amber-300 bg-amber-50 text-xsmall font-semibold text-amber-700 dark:border-amber-800 dark:bg-amber-950/60 dark:text-amber-300"
                          >
                            Weakest
                          </Badge>
                        ) : (
                          <span />
                        )}
                        {mine && mine.total >= MIN_QUESTIONS_FOR_VERDICT && (
                          <Badge
                            variant="outline"
                            className={cn(
                              "text-xsmall px-1.5 py-0 font-mono normal-case tracking-normal backdrop-blur-sm",
                              accuracyTone(mine.accuracy),
                            )}
                            title={`Your last ${mine.total} questions of this type: ${mine.correct} correct`}
                          >
                            {Math.round(mine.accuracy * 100)}%
                          </Badge>
                        )}
                      </div>
                    )}

                    <CardContent className="flex flex-1 flex-col gap-3 pb-3 pt-3">
                      <div className="space-y-1">
                        <h4
                          className={cn(
                            "text-[15px] font-semibold tracking-tight leading-snug",
                            disabled
                              ? "text-foreground/70"
                              : "text-foreground group-hover:text-brand-primary transition-colors",
                          )}
                        >
                          {label}
                        </h4>
                        {disabled ? (
                          <p className="text-xs text-muted-foreground/70 leading-relaxed">
                            {!isListening && selectedLevel !== "All"
                              ? `No ${selectedLevel} drills yet.`
                              : "No drills available yet."}
                          </p>
                        ) : (
                          <p className="text-xs text-muted-foreground/75 leading-relaxed">
                            {typeCardBlurb(
                              type,
                              isListening ? "listening" : "reading",
                              count,
                            )}
                          </p>
                        )}
                      </div>
                    </CardContent>
                    <div className="flex items-center justify-between gap-2 border-t border-border/30 bg-secondary/25 px-4 py-2.5 text-[11px]">
                      <span className="min-w-0 truncate font-mono uppercase tracking-wider text-muted-foreground/55">
                        {disabled
                          ? "unavailable"
                          : isListening
                            ? `${count} drill${count === 1 ? "" : "s"}`
                            : `${count} question${count === 1 ? "" : "s"}${selectedLevel === "All" ? "" : ` · ${selectedLevel}`}`}
                      </span>
                      {!disabled && (
                        <span className="flex shrink-0 items-center gap-1 text-[11px] font-semibold text-muted-foreground transition-colors group-hover:text-brand-primary">
                          <span>Start drill</span>
                          <ArrowRight className="h-3 w-3 transition-transform group-hover:translate-x-0.5" />
                        </span>
                      )}
                    </div>
                  </Card>
                );

                if (disabled) {
                  return (
                    <div key={slug} aria-disabled className="block">
                      {card}
                    </div>
                  );
                }

                return (
                  <Link key={slug} href={href} className="block group">
                    {card}
                  </Link>
                );
              })}
            </div>
          </div>
        </>
      )}
    </PageShell>
  );
}

function EmptyState() {
  return (
    <div className="py-16 text-center space-y-3 max-w-md mx-auto">
      <div className="inline-flex h-12 w-12 items-center justify-center rounded-lg bg-secondary/40 border border-border">
        <Target className="h-5 w-5 text-muted-foreground/55" />
      </div>
      <div className="space-y-1">
        <h3 className="text-sm font-semibold text-foreground">No drills yet</h3>
        <p className="text-xs text-muted-foreground leading-relaxed">
          Check back soon — new drills are added regularly.
        </p>
      </div>
    </div>
  );
}
