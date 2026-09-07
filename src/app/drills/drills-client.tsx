"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  AlignLeft,
  ArrowRight,
  BookOpen,
  CheckSquare,
  ChevronDown,
  CircleHelp,
  FileText,
  GitBranch,
  Image as ImageIcon,
  Link2,
  ListChecks,
  ListOrdered,
  ListTree,
  MessageSquare,
  StickyNote,
  Table as TableIcon,
  Target,
  type LucideIcon,
} from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { PageHeader, PageShell } from "@/components/PageShell";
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

const ICON_BY_TYPE: Record<QuestionType, LucideIcon> = {
  true_false_not_given: CheckSquare,
  yes_no_not_given: CheckSquare,
  matching_headings: ListTree,
  matching_information: Link2,
  matching_features: ListOrdered,
  matching_sentence_endings: AlignLeft,
  multiple_choice: CircleHelp,
  multiple_choice_multi: ListChecks,
  sentence_completion: FileText,
  summary_completion: BookOpen,
  note_completion: StickyNote,
  form_completion: StickyNote,
  table_completion: TableIcon,
  flow_chart_completion: GitBranch,
  diagram_labeling: ImageIcon,
  short_answer: MessageSquare,
  map_labeling: ImageIcon,
};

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
                  <ChevronDown className="absolute right-2.5 h-3 w-3 text-muted-foreground/55 pointer-events-none" />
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
                const Icon = ICON_BY_TYPE[type];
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
                      "flex flex-col justify-between min-h-[160px] relative overflow-hidden h-full transition-all duration-200",
                      disabled
                        ? "opacity-60 cursor-not-allowed"
                        : "cursor-pointer hover:ring-brand-primary/25 hover:border-brand-primary/15 group-hover:shadow-md",
                      isWeakest && "ring-2 ring-amber-400/70 border-amber-300",
                    )}
                  >
                    <CardContent className="pt-1 pb-3 flex-1 flex flex-col gap-3">
                      <div className="flex items-start justify-between gap-2">
                        <div
                          className={cn(
                            "h-9 w-9 rounded-lg flex items-center justify-center border transition-colors shrink-0",
                            disabled
                              ? "bg-secondary border-border text-muted-foreground/60"
                              : "bg-brand-surface border-brand-primary/15 text-brand-primary group-hover:border-brand-primary/30",
                          )}
                        >
                          <Icon className="h-4 w-4" strokeWidth={1.75} />
                        </div>
                        <div className="flex items-center gap-1.5">
                          {!isListening && selectedLevel !== "All" && (
                            <Badge
                              variant="outline"
                              className="text-xsmall px-1.5 py-0 border-border/70 bg-background/50 font-medium capitalize"
                            >
                              {selectedLevel}
                            </Badge>
                          )}
                          {mine && mine.total >= MIN_QUESTIONS_FOR_VERDICT && (
                            <Badge
                              variant="outline"
                              className={cn(
                                "text-xsmall px-1.5 py-0 font-mono normal-case tracking-normal",
                                accuracyTone(mine.accuracy),
                              )}
                              title={`Your last ${mine.total} questions of this type: ${mine.correct} correct`}
                            >
                              {Math.round(mine.accuracy * 100)}%
                            </Badge>
                          )}
                          <Badge
                            variant="outline"
                            className="text-xsmall px-1.5 py-0 border-border/70 bg-background/50 font-mono normal-case tracking-normal"
                          >
                            {isListening
                              ? `${count} drill${count === 1 ? "" : "s"}`
                              : `${count} q`}
                          </Badge>
                        </div>
                      </div>
                      <div className="space-y-1">
                        <h4
                          className={cn(
                            "text-sm font-semibold tracking-tight leading-snug",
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
                    <div className="py-2.5 px-4 flex items-center justify-between text-[11px] bg-secondary/25 border-t border-border/30">
                      <span className="text-xsmall text-muted-foreground/55 font-mono uppercase tracking-wider">
                        {disabled
                          ? "unavailable"
                          : isWeakest
                            ? "your weakest type"
                            : ""}
                      </span>
                      {!disabled && (
                        <span className="text-[11px] font-semibold text-muted-foreground group-hover:text-brand-primary flex items-center gap-1 transition-colors">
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
