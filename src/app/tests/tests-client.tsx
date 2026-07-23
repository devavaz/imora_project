"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import Navbar from "@/components/Navbar";
import { PageHeader, PageShell } from "@/components/PageShell";
import {
  Search,
  Clock,
  ArrowRight,
  X,
  BookOpen,
  Headphones,
  PenLine,
  Mic,
  CheckCircle2,
  LayoutGrid,
  GraduationCap,
  FlaskConical,
  FileCheck,
  Trophy,
  Bot,
  ClipboardCheck,
  Timer,
  type LucideIcon,
} from "lucide-react";
import { Pagination } from "@/components/ui/pagination";
import { cn } from "@/lib/utils";
import { toast } from "@/lib/toast";
import {
  Card,
  CardContent,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { FreeBadge, ProBadge } from "@/components/ProPaywall";
import { usePro } from "@/hooks/usePro";
import { canAccess } from "@/lib/pro/access";
import { pricingHref } from "@/lib/pro/return-path";
import {
  buildTestsHubPath,
  rememberTestsHub,
} from "@/lib/tests-hub";
import { syncCompletedTests, useCompletedTests } from "@/lib/completed-tests";

export type Skill = "Reading" | "Listening" | "Writing" | "Speaking";
/** Catalog source for a test card (never "all" — that is a hub filter only). */
export type Category = "cambridge" | "trainer" | "past-papers" | "extra" | "mock";
/** Hub tab filter: "all" shows every catalog source. */
export type HubCategory = "all" | Category;
/** Hub tab set — categories plus the synthetic "simulation" (Full Mock) view. */
export type HubTab = HubCategory | "simulation";
export type Part = "Full Test" | "Part 1" | "Part 2" | "Part 3" | "Part 4";
export type Difficulty = "Easy" | "Medium" | "Hard";

export interface TestItem {
  id: string;
  /** Book + test name, without skill suffix. Skill is shown via sub-tab. */
  title: string;
  /** Book display name (without "· Test N"). */
  bookTitle: string;
  /** Display test number within the book (1-based). */
  testNumber: number;
  type: Skill;
  category: Category;
  part: Part;
  difficulty: Difficulty;
  bandRange: string;
  isPremium: boolean;
  duration: number;
  aiTag: string;
  description: string;
  href: string;
  /**
   * Session key matched against the user's completed-tests set to show a "done"
   * checkmark: `${module}:${source}:${activityType}`. Omitted for cards whose
   * completion isn't recorded (e.g. Speaking). See src/lib/completed-tests.ts.
   */
  sessionKey?: string;
}

/** One "Full Mock" card — a whole test sat end-to-end (L→R→W→S). */
export interface MockTestItem {
  id: string;
  bookId: string;
  testNumber: number;
  title: string;
  bookTitle: string;
  category: Category;
  href: string;
  isPremium: boolean;
  sessionKey: string;
}

interface TestsClientProps {
  tests: TestItem[];
  mockTests: MockTestItem[];
}

// Extra sits next to Cambridge (not merged into it). "Full Mock" is a distinct
// browse mode (whole tests sat end-to-end), placed first as the headline flow.
const CATEGORY_TABS: Array<{ id: HubTab; label: string; icon: LucideIcon }> = [
  { id: "simulation", label: "Full Mock", icon: ClipboardCheck },
  { id: "all", label: "All", icon: LayoutGrid },
  { id: "cambridge", label: "Cambridge", icon: GraduationCap },
  { id: "extra", label: "Extra", icon: Trophy },
  { id: "trainer", label: "Trainer", icon: FlaskConical },
  { id: "past-papers", label: "Past Papers", icon: FileCheck },
  { id: "mock", label: "AI Mocks", icon: Bot },
];

const CATEGORY_LABEL: Record<Category, string> = {
  cambridge: "Cambridge",
  trainer: "Trainer",
  "past-papers": "Past Papers",
  extra: "Extra",
  mock: "AI Mocks",
};

/** Per-category badge tint — mirrors the podcast card show badges so the
 *  mixed "All" feed reads as color-coded categories at a glance. */
const CARD_CHIP = "text-xsmall px-1.5 py-0 font-medium";
const CATEGORY_BADGE: Record<Category, string> = {
  cambridge: "border-sky-500/30 bg-sky-500/10 text-sky-700",
  trainer: "border-violet-500/30 bg-violet-500/10 text-violet-700",
  "past-papers": "border-amber-500/30 bg-amber-500/10 text-amber-700",
  extra: "border-emerald-500/30 bg-emerald-500/10 text-emerald-700",
  mock: "border-rose-500/30 bg-rose-500/10 text-rose-700",
};

const SKILL_TABS: Array<{ id: Skill; icon: LucideIcon }> = [
  { id: "Reading", icon: BookOpen },
  { id: "Listening", icon: Headphones },
  { id: "Writing", icon: PenLine },
  { id: "Speaking", icon: Mic },
];

// Skill-aware chip labels and underlying Part values.
// "Full Test" is always the first chip and the default. The "subdivision"
// chips differ by skill: Reading/Speaking use Part 1-3, Listening uses
// Section 1-4, Writing uses Task 1-2. The underlying value stored in
// TestItem.part is uniformly "Part N" so filtering stays simple.
const PART_CHIPS_BY_SKILL: Record<
  Skill,
  Array<{ label: string; value: Part }>
> = {
  Reading: [
    { label: "Full Test", value: "Full Test" },
    { label: "Part 1", value: "Part 1" },
    { label: "Part 2", value: "Part 2" },
    { label: "Part 3", value: "Part 3" },
  ],
  Listening: [
    { label: "Full Test", value: "Full Test" },
    { label: "Section 1", value: "Part 1" },
    { label: "Section 2", value: "Part 2" },
    { label: "Section 3", value: "Part 3" },
    { label: "Section 4", value: "Part 4" },
  ],
  Writing: [
    { label: "Full Test", value: "Full Test" },
    { label: "Task 1", value: "Part 1" },
    { label: "Task 2", value: "Part 2" },
  ],
  Speaking: [
    { label: "Full Test", value: "Full Test" },
    { label: "Part 1", value: "Part 1" },
    { label: "Part 2", value: "Part 2" },
    { label: "Part 3", value: "Part 3" },
  ],
};

const SECTION_HEADING: Record<Skill, string> = {
  Reading: "Reading Question Sets",
  Listening: "Listening Tests",
  Writing: "Writing Tasks",
  Speaking: "Speaking Rooms",
};

// Per-skill color coding — the active skill tab and its part chips carry the
// module hue, so switching skills visibly recolors the view. Tokens in globals.css.
const SKILL_THEME: Record<
  Skill,
  { text: string; underline: string; chipActive: string }
> = {
  Reading: {
    text: "text-module-reading",
    underline: "bg-module-reading",
    chipActive: "border-module-reading/35 bg-module-reading-surface text-module-reading",
  },
  Listening: {
    text: "text-module-listening",
    underline: "bg-module-listening",
    chipActive: "border-module-listening/35 bg-module-listening-surface text-module-listening",
  },
  Writing: {
    text: "text-module-writing",
    underline: "bg-module-writing",
    chipActive: "border-module-writing/35 bg-module-writing-surface text-module-writing",
  },
  Speaking: {
    text: "text-module-speaking",
    underline: "bg-module-speaking",
    chipActive: "border-module-speaking/35 bg-module-speaking-surface text-module-speaking",
  },
};


const VALID_SKILLS: Skill[] = ["Reading", "Listening", "Writing", "Speaking"];
const VALID_HUB_CATEGORIES: HubTab[] = [
  "all",
  "cambridge",
  "extra",
  "trainer",
  "past-papers",
  "mock",
  "simulation",
];
const VALID_PARTS: Part[] = ["Full Test", "Part 1", "Part 2", "Part 3", "Part 4"];
const PER_PAGE = 12;

function partFromSearchParam(raw: string | null): Part {
  if (!raw) return "Full Test";
  if (raw === "full" || raw === "Full Test") return "Full Test";
  if (/^[1-4]$/.test(raw)) return `Part ${raw}` as Part;
  if (VALID_PARTS.includes(raw as Part)) return raw as Part;
  return "Full Test";
}

export function TestsClient({ tests, mockTests }: TestsClientProps) {
  const searchParams = useSearchParams();
  const { isPro } = usePro();

  // Completion is per-user, but this page is ISR-cached (shared HTML), so we
  // hydrate the "done" set client-side from the account. TTL-guarded read.
  const completedTests = useCompletedTests();
  useEffect(() => {
    void syncCompletedTests();
  }, []);
  const isDone = (t: TestItem) => !!t.sessionKey && completedTests.has(t.sessionKey);
  const isLocked = (t: TestItem) => !canAccess(isPro, !t.isPremium);
  const isMockDone = (m: MockTestItem) => completedTests.has(m.sessionKey);
  const isMockLocked = (m: MockTestItem) => !canAccess(isPro, !m.isPremium);

  const [activeCategory, setActiveCategoryState] = useState<HubTab>(() => {
    const v = searchParams.get("category") as HubTab | null;
    return v && VALID_HUB_CATEGORIES.includes(v) ? v : "all";
  });
  const [activeSkill, setActiveSkillState] = useState<Skill>(() => {
    const v = searchParams.get("skill") as Skill | null;
    return v && VALID_SKILLS.includes(v) ? v : "Reading";
  });
  const [activePart, setActivePartState] = useState<Part>(() =>
    partFromSearchParam(searchParams.get("part")),
  );
  const [searchQuery, setSearchQuery] = useState("");
  const [page, setPageState] = useState(() => {
    const v = parseInt(searchParams.get("page") ?? "1", 10);
    return Math.max(1, isNaN(v) ? 1 : v);
  });

  // Single source of truth for the hub URL: query string + sessionStorage so
  // Exit on exam pages can restore category / skill / part / page.
  const hubPath = useMemo(
    () =>
      buildTestsHubPath({
        category: activeCategory,
        skill: activeSkill,
        part: activePart,
        page,
      }),
    [activeCategory, activeSkill, activePart, page],
  );

  useEffect(() => {
    rememberTestsHub(hubPath);
    if (typeof window === "undefined") return;
    const next = hubPath === "/tests" ? "/tests" : hubPath;
    if (window.location.pathname + window.location.search !== next) {
      window.history.replaceState(null, "", next);
    }
  }, [hubPath]);

  const unlockHref = pricingHref(hubPath);

  const setPage = (newPage: number) => {
    setPageState(newPage);
  };

  const setActiveSkill = (skill: Skill) => {
    setActiveSkillState(skill);
    setPageState(1);
  };

  const setActiveCategory = (cat: HubTab) => {
    setActiveCategoryState(cat);
    setPageState(1);
  };

  const setActivePart = (part: Part) => {
    setActivePartState(part);
    setPageState(1);
  };

  // Which categories have any data → others get a "SOON" badge.
  // "All" is active whenever any test exists.
  const categoriesWithContent = useMemo(() => {
    const s = new Set<HubTab>();
    for (const t of tests) s.add(t.category);
    if (s.size > 0) s.add("all");
    if (mockTests.length > 0) s.add("simulation");
    return s;
  }, [tests, mockTests]);

  const isSimulation = activeCategory === "simulation";

  const showCategoryBadge = activeCategory === "all";

  const filteredTests = useMemo(() => {
    const matched = tests.filter((t) => {
      if (activeCategory !== "all" && t.category !== activeCategory) return false;
      if (t.type !== activeSkill) return false;
      if (t.part !== activePart) return false;
      if (searchQuery.trim() !== "") {
        const q = searchQuery.toLowerCase();
        const hit =
          t.title.toLowerCase().includes(q) ||
          t.description.toLowerCase().includes(q) ||
          t.bookTitle?.toLowerCase().includes(q) ||
          CATEGORY_LABEL[t.category].toLowerCase().includes(q) ||
          `test ${t.testNumber}`.includes(q);
        if (!hit) return false;
      }
      return true;
    });

    // On the "All" tab, interleave categories round-robin so each page shows a
    // genuine mix (source order groups Cambridge first, which otherwise fills
    // the first pages entirely). Non-"all" tabs keep their natural order.
    if (activeCategory !== "all") return matched;

    const byCategory = new Map<Category, TestItem[]>();
    for (const t of matched) {
      const bucket = byCategory.get(t.category);
      if (bucket) bucket.push(t);
      else byCategory.set(t.category, [t]);
    }
    const buckets = [...byCategory.values()];
    const mixed: TestItem[] = [];
    for (let i = 0; mixed.length < matched.length; i++) {
      for (const bucket of buckets) {
        if (i < bucket.length) mixed.push(bucket[i]);
      }
    }
    return mixed;
  }, [tests, activeCategory, activeSkill, activePart, searchQuery]);

  const filtersActive =
    !!searchQuery ||
    activePart !== "Full Test";

  // Reset to page 1 whenever any filter changes. Adjusting state during
  // render (with previous-value tracking) avoids the extra paint an effect
  // would cause — see react.dev "You Might Not Need an Effect".
  const filterKey = [activeCategory, activeSkill, activePart, searchQuery].join("\u001f");
  const [prevFilterKey, setPrevFilterKey] = useState(filterKey);
  if (prevFilterKey !== filterKey) {
    setPrevFilterKey(filterKey);
    setPageState(1);
  }

  const totalPages = Math.max(1, Math.ceil(filteredTests.length / PER_PAGE));
  // Clamp for display so Part 1–4 views never land on an empty page after a
  // filter change (page state is also reset via filterKey above).
  const safePage = Math.min(Math.max(1, page), totalPages);
  const pagedTests = filteredTests.slice((safePage - 1) * PER_PAGE, safePage * PER_PAGE);

  // Full Mock view paginates over its own list (simulation is a synthetic
  // category, so it isn't part of `filteredTests`). Shares the same `page` state.
  const mockTotalPages = Math.max(1, Math.ceil(mockTests.length / PER_PAGE));
  const mockSafePage = Math.min(Math.max(1, page), mockTotalPages);
  const pagedMockTests = mockTests.slice(
    (mockSafePage - 1) * PER_PAGE,
    mockSafePage * PER_PAGE,
  );

  // When a part chip is active, every card is a part card — render the compact
  // grid for the whole page. Splitting full/part only matters on Full Test.
  const isPartView = activePart !== "Full Test";
  const fullTests = useMemo(
    () => (isPartView ? [] : pagedTests.filter((t) => t.part === "Full Test")),
    [pagedTests, isPartView],
  );
  const partTests = useMemo(
    () => (isPartView ? pagedTests : pagedTests.filter((t) => t.part !== "Full Test")),
    [pagedTests, isPartView],
  );

  const handleResetFilters = () => {
    setSearchQuery("");
    setActivePartState("Full Test");
    setPageState(1);
    toast.info("Filters cleared.");
  };

  return (
    <div className="min-h-screen bg-background text-foreground flex transition-colors duration-300">
      <Navbar />

      <PageShell>
        <PageHeader
          title="Practice Exams"
          description="Full Cambridge-style mocks and part practice — pick a source, skill, and start."
        />

        {/* Category Tabs — All first (default); source filters after */}
        <div className="flex flex-wrap gap-1 rounded-lg border border-border p-1 w-fit">
          {CATEGORY_TABS.map((tab) => {
            const isActive = activeCategory === tab.id;
            const isEmpty = !categoriesWithContent.has(tab.id);
            const Icon = tab.icon;
            return (
              <button
                key={tab.id}
                onClick={() => {
                  setActiveCategory(tab.id);
                  setActivePart("Full Test");
                }}
                className={cn(
                  "text-sm font-semibold tracking-tight transition-all px-4 py-2 rounded-md cursor-pointer outline-none flex items-center gap-2",
                  isActive
                    ? "bg-card text-foreground shadow-2xs ring-1 ring-black/[0.03]"
                    : "text-foreground hover:bg-surface",
                )}
              >
                <Icon className="h-4 w-4 shrink-0" strokeWidth={1.75} />
                <span>{tab.label}</span>
                {isEmpty && tab.id !== "all" && (
                  <span className="text-xsmall font-bold tracking-wider uppercase text-muted-foreground/45 bg-secondary/40 px-1 py-0.5 rounded-sm leading-none">
                    soon
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {isSimulation ? (
          <>
            <MockGrid
              mockTests={pagedMockTests}
              isLocked={isMockLocked}
              isDone={isMockDone}
              unlockHref={unlockHref}
              onNavigate={() => rememberTestsHub(hubPath)}
            />
            <Pagination
              page={mockSafePage}
              totalPages={mockTotalPages}
              onPageChange={setPage}
            />
          </>
        ) : (
        <>
        {/* Skill Sub-tabs */}
        <div className="flex items-center gap-6 border-b border-border/40">
          {SKILL_TABS.map(({ id, icon: Icon }) => {
            const isActive = activeSkill === id;
            return (
              <button
                key={id}
                onClick={() => {
                  setActiveSkill(id);
                  setActivePart("Full Test");
                }}
                className={cn(
                  "relative flex items-center gap-1.5 pb-3 text-xs font-semibold transition-colors cursor-pointer",
                  isActive
                    ? SKILL_THEME[id].text
                    : "text-muted-foreground/60 hover:text-foreground",
                )}
              >
                <Icon className="h-3.5 w-3.5" strokeWidth={1.75} />
                {id}
                {isActive && (
                  <span
                    className={cn(
                      "absolute bottom-[-1px] left-0 right-0 h-[2px] rounded-t-sm",
                      SKILL_THEME[id].underline,
                    )}
                  />
                )}
              </button>
            );
          })}
        </div>

        {/* Search + Part chips */}
        <div className="space-y-3">
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
            <div className="relative flex-1 max-w-md bg-card ring-1 ring-foreground/10 rounded-lg px-2.5 py-1.5 shadow-3xs flex items-center gap-2">
              <Search className="h-3.5 w-3.5 text-muted-foreground/40 shrink-0" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search tests by title or content..."
                className="w-full bg-transparent text-xs text-foreground placeholder:text-muted-foreground/40 focus:outline-none"
              />
              {searchQuery && (
                <button
                  onClick={() => setSearchQuery("")}
                  className="text-muted-foreground/60 hover:text-foreground cursor-pointer shrink-0"
                >
                  <X className="h-3 w-3" />
                </button>
              )}
            </div>

            {filtersActive && (
              <div className="flex items-center gap-3 text-xs text-muted-foreground/55">
                <button
                  onClick={handleResetFilters}
                  className="text-brand-primary hover:underline font-semibold text-[11px] cursor-pointer transition-colors"
                >
                  Reset
                </button>
              </div>
            )}
          </div>

          {/* Part chips — labels differ by skill; larger type for Part/Section numbers */}
          <div className="flex flex-wrap gap-1.5">
            {PART_CHIPS_BY_SKILL[activeSkill].map(({ label, value }) => {
              const isActive = activePart === value;
              return (
                <button
                  key={value}
                  type="button"
                  onClick={() => setActivePart(value)}
                  className={cn(
                    "text-xs font-bold transition-all px-3.5 py-1.5 rounded-full border cursor-pointer",
                    isActive
                      ? SKILL_THEME[activeSkill].chipActive
                      : "border-border/70 bg-card text-muted-foreground/70 hover:text-foreground hover:border-foreground/20",
                  )}
                >
                  {label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Section heading */}
        <div className="flex items-center justify-between pt-2">
          <h2 className="text-base font-semibold tracking-tight text-foreground">
            {SECTION_HEADING[activeSkill]}
          </h2>
          {filteredTests.length > 0 && (
            <span className="text-sm font-bold tabular-nums text-muted-foreground/70">
              {filteredTests.length} test{filteredTests.length === 1 ? "" : "s"}
            </span>
          )}
        </div>

        {/* Card grid — Full Test cards prominent, Part cards compact */}
        {filteredTests.length > 0 ? (
          <div className="space-y-6">
            {/* Full Test cards — large, descriptive */}
            {fullTests.length > 0 && (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                  {fullTests.map((test) => {
                    const locked = isLocked(test);
                    const href = locked ? unlockHref : test.href;
                    return (
                    <Link
                      key={test.id}
                      href={href}
                      className="block group"
                      onClick={() => rememberTestsHub(hubPath)}
                    >
                      <Card className={cn(
                        "cursor-pointer hover:ring-brand-primary/20 hover:border-brand-primary/15 transition-all duration-200 flex flex-col justify-between min-h-[150px] bg-card relative overflow-hidden h-full",
                        locked && "opacity-90",
                      )}>
                        <CardHeader className="pb-2">
                          <div className="flex items-center justify-between text-xsmall text-muted-foreground/65">
                            <div className="flex items-center gap-1 flex-wrap">
                              {showCategoryBadge && (
                                <Badge variant="outline" className={cn(CARD_CHIP, CATEGORY_BADGE[test.category])}>
                                  {CATEGORY_LABEL[test.category]}
                                </Badge>
                              )}
                              <Badge variant="outline" className="text-xsmall px-1.5 py-0 border-border/70 bg-background/50 font-medium">
                                {test.part}
                              </Badge>
                            </div>
                            <div className="flex items-center gap-1">
                              {locked ? (
                                <ProBadge />
                              ) : !test.isPremium ? (
                                <FreeBadge />
                              ) : null}
                              <div className="flex items-center gap-1">
                                <Clock className="h-3 w-3 opacity-60" strokeWidth={1.5} />
                                <span>{test.duration}m</span>
                              </div>
                            </div>
                          </div>
                          <CardTitle className="text-sm font-semibold tracking-tight text-foreground group-hover:text-brand-primary transition-colors mt-2.5 leading-snug">
                            {test.title}
                          </CardTitle>
                        </CardHeader>

                        <CardContent className="pb-3 flex-1">
                          <p className="text-sm text-muted-foreground/75 leading-relaxed line-clamp-2">
                            {test.description}
                          </p>
                        </CardContent>

                        <CardFooter className="py-2.5 px-4 flex items-center justify-between text-[11px] bg-secondary/25 border-t border-border/30">
                          {isDone(test) ? (
                            <span className="flex items-center gap-1 text-xsmall font-semibold text-emerald-600">
                              <CheckCircle2 className="h-3 w-3" strokeWidth={2} />
                              Completed
                            </span>
                          ) : (
                            <span className="text-xsmall text-muted-foreground/55 font-medium">
                              {test.bandRange}
                            </span>
                          )}
                          <span className="text-[11px] font-semibold text-muted-foreground group-hover:text-brand-primary flex items-center gap-1 transition-colors">
                            <span>{locked ? "Unlock" : isDone(test) ? "Retake" : "Start"}</span>
                            <ArrowRight className="h-3 w-3 transition-transform group-hover:translate-x-0.5" />
                          </span>
                        </CardFooter>
                      </Card>
                    </Link>
                    );
                  })}
              </div>
            )}

            {/* Part / Section / Task cards — compact (also used for Part 1–4 filters) */}
            {partTests.length > 0 && (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-2.5">
                  {partTests.map((test) => {
                    const locked = isLocked(test);
                    const href = locked ? unlockHref : test.href;
                    return (
                    <Link
                      key={test.id}
                      href={href}
                      className="block group"
                      onClick={() => rememberTestsHub(hubPath)}
                    >
                      <Card className={cn(
                        "cursor-pointer hover:border-brand-primary/25 hover:ring-1 hover:ring-brand-primary/10 transition-all duration-150 flex flex-col bg-card relative overflow-hidden h-full",
                        locked && "opacity-90",
                      )}>
                        <div className="px-3 py-2.5 space-y-1.5">
                          <div className="flex items-center justify-between text-xsmall text-muted-foreground/65 gap-1">
                            <div className="flex items-center gap-1.5 min-w-0">
                              {showCategoryBadge && (
                                <Badge variant="outline" className={cn(CARD_CHIP, CATEGORY_BADGE[test.category], "shrink-0")}>
                                  {CATEGORY_LABEL[test.category]}
                                </Badge>
                              )}
                            </div>
                            <div className="flex items-center gap-1 shrink-0">
                              {locked ? <ProBadge /> : !test.isPremium ? <FreeBadge /> : null}
                              <div className="flex items-center gap-1">
                                <Clock className="h-2.5 w-2.5 opacity-50" strokeWidth={1.5} />
                                <span className="font-mono">{test.duration}m</span>
                              </div>
                            </div>
                          </div>
                          <h4 className="text-sm font-semibold tracking-tight text-foreground group-hover:text-brand-primary transition-colors leading-snug line-clamp-2">
                            {test.title}
                          </h4>
                          <p className="text-xs text-muted-foreground/65 leading-snug line-clamp-1">
                            {test.description}
                          </p>
                        </div>
                        <div className="mt-auto px-3 py-1.5 flex items-center justify-between text-xsmall border-t border-border/30 bg-secondary/20">
                          {isDone(test) ? (
                            <span className="flex items-center gap-1 font-semibold text-emerald-600">
                              <CheckCircle2 className="h-2.5 w-2.5" strokeWidth={2} />
                              Completed
                            </span>
                          ) : (
                            <span className="text-muted-foreground/50 font-medium">
                              {test.part}
                            </span>
                          )}
                          <span className="font-semibold text-muted-foreground group-hover:text-brand-primary flex items-center gap-0.5 transition-colors">
                            <span>{locked ? "Unlock" : isDone(test) ? "Retake" : "Start"}</span>
                            <ArrowRight className="h-2.5 w-2.5 transition-transform group-hover:translate-x-0.5" />
                          </span>
                        </div>
                      </Card>
                    </Link>
                    );
                  })}
              </div>
            )}
          </div>
        ) : (
          <EmptyState
            totalTests={tests.length}
            activeCategory={activeCategory}
            activeSkill={activeSkill}
            filtersActive={filtersActive}
            onReset={handleResetFilters}
          />
        )}

        <Pagination page={safePage} totalPages={totalPages} onPageChange={setPage} />
        </>
        )}
      </PageShell>
    </div>
  );
}

function MockGrid({
  mockTests,
  isLocked,
  isDone,
  unlockHref,
  onNavigate,
}: {
  mockTests: MockTestItem[];
  isLocked: (m: MockTestItem) => boolean;
  isDone: (m: MockTestItem) => boolean;
  unlockHref: string;
  onNavigate: () => void;
}) {
  if (mockTests.length === 0) {
    return (
      <div className="py-16 text-center space-y-1.5 max-w-sm mx-auto">
        <h3 className="text-base font-semibold text-foreground">No full mocks yet</h3>
        <p className="text-xs text-muted-foreground leading-relaxed">
          Full mocks appear once a Cambridge test has Listening, Reading, and
          Writing content seeded.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex items-start gap-3 rounded-xl border border-border/60 bg-secondary/25 px-4 py-3">
        <Timer className="h-4 w-4 mt-0.5 shrink-0 text-brand-primary" strokeWidth={1.75} />
        <p className="text-xs text-muted-foreground/80 leading-relaxed">
          <span className="font-semibold text-foreground">Exam simulation.</span>{" "}
          Sit a whole test in the real IELTS order — Listening → Reading → Writing
          → Speaking — with real per-section timers that auto-advance. One combined
          band at the end.
        </p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {mockTests.map((test) => {
          const locked = isLocked(test);
          const href = locked ? unlockHref : test.href;
          const done = isDone(test);
          return (
            <Link
              key={test.id}
              href={href}
              className="block group"
              onClick={onNavigate}
            >
              <Card
                className={cn(
                  "cursor-pointer hover:ring-brand-primary/20 hover:border-brand-primary/15 transition-all duration-200 flex flex-col justify-between min-h-[150px] bg-card relative overflow-hidden h-full",
                  locked && "opacity-90",
                )}
              >
                <CardHeader className="pb-2">
                  <div className="flex items-center justify-between text-xsmall text-muted-foreground/65">
                    <div className="flex items-center gap-1 flex-wrap">
                      <Badge variant="outline" className={cn(CARD_CHIP, CATEGORY_BADGE[test.category])}>
                        {CATEGORY_LABEL[test.category]}
                      </Badge>
                      <Badge variant="outline" className="text-xsmall px-1.5 py-0 border-border/70 bg-background/50 font-medium">
                        Full Mock
                      </Badge>
                    </div>
                    <div className="flex items-center gap-1">
                      {locked ? <ProBadge /> : !test.isPremium ? <FreeBadge /> : null}
                      <div className="flex items-center gap-1">
                        <Clock className="h-3 w-3 opacity-60" strokeWidth={1.5} />
                        <span>~2h 45m</span>
                      </div>
                    </div>
                  </div>
                  <CardTitle className="text-sm font-semibold tracking-tight text-foreground group-hover:text-brand-primary transition-colors mt-2.5 leading-snug">
                    {test.title}
                  </CardTitle>
                </CardHeader>

                <CardContent className="pb-3 flex-1">
                  <div className="flex items-center gap-2 text-xs text-muted-foreground/75">
                    <span className="flex items-center gap-1"><Headphones className="h-3 w-3" /> Listening</span>
                    <span className="flex items-center gap-1"><BookOpen className="h-3 w-3" /> Reading</span>
                    <span className="flex items-center gap-1"><PenLine className="h-3 w-3" /> Writing</span>
                    <span className="flex items-center gap-1"><Mic className="h-3 w-3" /> Speaking</span>
                  </div>
                </CardContent>

                <CardFooter className="py-2.5 px-4 flex items-center justify-between text-[11px] bg-secondary/25 border-t border-border/30">
                  {done ? (
                    <span className="flex items-center gap-1 text-xsmall font-semibold text-emerald-600">
                      <CheckCircle2 className="h-3 w-3" strokeWidth={2} />
                      Completed
                    </span>
                  ) : (
                    <span className="text-xsmall text-muted-foreground/55 font-medium">
                      4 sections · 1 sitting
                    </span>
                  )}
                  <span className="text-[11px] font-semibold text-muted-foreground group-hover:text-brand-primary flex items-center gap-1 transition-colors">
                    <span>{locked ? "Unlock" : done ? "Retake" : "Start mock"}</span>
                    <ArrowRight className="h-3 w-3 transition-transform group-hover:translate-x-0.5" />
                  </span>
                </CardFooter>
              </Card>
            </Link>
          );
        })}
      </div>
    </div>
  );
}

function EmptyState({
  totalTests,
  activeCategory,
  activeSkill,
  filtersActive,
  onReset,
}: {
  totalTests: number;
  activeCategory: HubCategory;
  activeSkill: Skill;
  filtersActive: boolean;
  onReset: () => void;
}) {
  let heading = "No matches found";
  let body = "Try clearing your search or filter values to view all exams.";

  if (totalTests === 0) {
    heading = "No tests yet";
    body =
      "Import a Cambridge book via the Gemini CLI workflow, then run `npm run cambridge:seed` to populate this hub.";
  } else if (activeCategory === "mock") {
    heading = "AI Mocks coming soon";
    body = "Switch to All or Cambridge to see imported tests.";
  } else if (!filtersActive) {
    heading = `No ${activeSkill} tests yet`;
    body =
      activeCategory === "all"
        ? `No ${activeSkill} tests in the library yet.`
        : `Tests exist for this category but not for the ${activeSkill} skill yet.`;
  }

  return (
    <div className="py-16 text-center space-y-4">
      <div className="space-y-1.5 max-w-sm mx-auto">
        <h3 className="text-base font-semibold text-foreground">{heading}</h3>
        <p className="text-xs text-muted-foreground leading-relaxed">{body}</p>
      </div>
      {filtersActive && (
        <button
          onClick={onReset}
          className="text-xs font-semibold text-brand-primary hover:underline cursor-pointer"
        >
          Reset search & filters
        </button>
      )}
    </div>
  );
}
