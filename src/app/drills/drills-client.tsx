"use client";

import { useState } from "react";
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
  Headphones,
  Image as ImageIcon,
  Link2,
  ListChecks,
  ListOrdered,
  ListTree,
  Mic,
  MessageSquare,
  StickyNote,
  Table as TableIcon,
  Target,
  type LucideIcon,
} from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { cn } from "@/lib/utils";
import type { QuestionType } from "@/data/cambridge/types";
import { DRILL_TYPES, LISTENING_DRILL_TYPES } from "@/data/drills/constants";
import { typeCardBlurb } from "@/data/drills/type-coaching";
import type { DailyLevelMatrix, DrillDifficulty } from "@/data/drills/types";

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
  table_completion: TableIcon,
  flow_chart_completion: GitBranch,
  diagram_labeling: ImageIcon,
  short_answer: MessageSquare,
  map_labeling: ImageIcon,
};

type ListeningTab = "drills" | "dictation";

interface DrillsClientProps {
  listeningCounts: Record<QuestionType, number>;
  dailyLevelMatrix: DailyLevelMatrix;
  activeSkill: "reading" | "listening";
}

type DrillTypeDef = { type: QuestionType; label: string; slug: string };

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
  const [listeningTab, setListeningTab] = useState<ListeningTab>("drills");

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
  const totalAvailable = sumCounts(counts, activeTypes);

  const isActiveCategoryEmpty = isListening ? listeningTotal === 0 : dailyTotal === 0;

  const showLevelFilter = !isListening && !isActiveCategoryEmpty;
  const filtersActive = !isListening && selectedLevel !== "All";

  return (
    <div className="flex-1 p-6 md:p-8 overflow-y-auto space-y-6 max-w-5xl mx-auto w-full">
      {/* ─── HEADER ─── */}
      <div>

        <h1 className="text-2xl font-semibold tracking-tight text-foreground">
          Drills
        </h1>
        <p className="text-xs text-muted-foreground mt-0.5 max-w-xl">
          Short, focused practice on one question type at a time. Drills are how
          you close the gap between 6.5 and 7.5.
        </p>
      </div>

      {/* ─── SKILL TOGGLE (removed as per request) ─── */}

      {/* ─── LISTENING SUB-TABS (Drills vs Dictation) ─── */}
      {isListening && (
        <div className="flex flex-wrap gap-1 bg-secondary/40 p-0.5 rounded-lg border border-border/45 w-fit">
          {(
            [
              { id: "drills" as ListeningTab, label: "Question Types", icon: Headphones },
              { id: "dictation" as ListeningTab, label: "Dictation", icon: Mic },
            ] as const
          ).map((tab) => {
            const active = listeningTab === tab.id;
            const Icon = tab.icon;
            return (
              <button
                key={tab.id}
                onClick={() => setListeningTab(tab.id)}
                className={cn(
                  "text-xs font-semibold tracking-tight transition-all px-3.5 py-1.5 rounded-md cursor-pointer outline-none flex items-center gap-1.5",
                  active
                    ? "bg-card text-brand-primary shadow-2xs ring-1 ring-black/[0.03] dark:ring-white/[0.03]"
                    : "text-muted-foreground/60 hover:text-foreground hover:bg-secondary/20",
                )}
              >
                <Icon className="h-3.5 w-3.5" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>
      )}

      {/* ─── DICTATION PANEL ─── */}
      {isListening && listeningTab === "dictation" && (
        <div className="space-y-4">
          <div className="bg-brand-surface ring-1 ring-brand-primary/10 rounded-xl p-4 flex items-start gap-3">
            <div className="h-8 w-8 rounded-lg bg-card border border-brand-primary/15 text-brand-primary flex items-center justify-center shrink-0">
              <Mic className="h-4 w-4" />
            </div>
            <div className="space-y-0.5 flex-1">
              <h2 className="text-sm font-semibold text-foreground">
                Listen and fill in the missing words
              </h2>
              <p className="text-xs text-muted-foreground leading-relaxed">
                Topics from the Perfect IELTS Listening Dictation book. Each section has 20 topics with 10 sentences — listen, type, then check your answers.
              </p>
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {([
              { section: 1, label: "Section 1", range: "Topics 1–20" },
              { section: 2, label: "Section 2", range: "Topics 21–40" },
              { section: 3, label: "Section 3", range: "Topics 41–60" },
              { section: 4, label: "Section 4", range: "Topics 61–80" },
              { section: 5, label: "Section 5", range: "S2 Topics 1–20" },
            ] as const).map(({ section, label, range }) => (
              <Link
                key={section}
                href={`/drills/listening/dictation/${section}`}
                className="group flex items-center justify-between border border-border/60 rounded-xl p-4 bg-card hover:border-brand-primary/30 hover:shadow-sm transition-all"
              >
                <div className="flex items-center gap-3">
                  <div className="h-9 w-9 rounded-lg bg-brand-surface border border-brand-primary/15 text-brand-primary flex items-center justify-center group-hover:border-brand-primary/30 transition-colors text-sm font-bold font-mono">
                    {section}
                  </div>
                  <div>
                    <p className="text-sm font-semibold text-foreground group-hover:text-brand-primary transition-colors">
                      {label}
                    </p>
                    <p className="text-xs text-muted-foreground/70">{range} · 10 sentences each</p>
                  </div>
                </div>
                <ArrowRight className="h-4 w-4 text-muted-foreground/50 group-hover:text-brand-primary group-hover:translate-x-0.5 transition-all shrink-0" />
              </Link>
            ))}
          </div>
        </div>
      )}

      {/* ─── BODY ─── */}
      {(!isListening || listeningTab === "drills") && (isActiveCategoryEmpty ? (
        <EmptyState />
      ) : (
        <>
          {/* Explainer card — skill-specific */}
          <div className="bg-brand-surface ring-1 ring-brand-primary/10 rounded-xl p-4 flex items-start gap-3">
            <div className="h-8 w-8 rounded-lg bg-card border border-brand-primary/15 text-brand-primary flex items-center justify-center shrink-0">
              <Target className="h-4 w-4" />
            </div>
            <div className="space-y-0.5 flex-1">
              <h2 className="text-sm font-semibold text-foreground">
                {isListening
                  ? "Train one listening skill at a time"
                  : "Train one reading skill at a time"}
              </h2>
              <p className="text-xs text-muted-foreground leading-relaxed">
                {isListening
                  ? "Each type targets a real exam move — spelling names, tracking map directions, holding options until the speaker corrects themselves. Pick your weak type and practise until the method sticks."
                  : "Short passages with one question type. Each card tells you what skill it builds and how to improve — use that method, then check your mistakes carefully."}
              </p>
            </div>
            <div className="hidden sm:flex flex-col items-end shrink-0">
              <span className="text-xsmall uppercase font-mono text-muted-foreground/60 tracking-wider">
                Available
              </span>
              <span className="text-base font-semibold text-brand-primary font-mono">
                {totalAvailable}
              </span>
            </div>
          </div>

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
                        {disabled ? "unavailable" : ""}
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
      ))}
    </div>
  );
}

function EmptyState() {
  return (
    <div className="py-16 text-center space-y-3 max-w-md mx-auto">
      <div className="inline-flex h-12 w-12 items-center justify-center rounded-xl bg-secondary/40 border border-border">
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
