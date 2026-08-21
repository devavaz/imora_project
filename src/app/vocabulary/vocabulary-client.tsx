"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useMemo, useState, useSyncExternalStore } from "react";
import { ArrowRight, Bookmark, Check, Search, Sparkles } from "lucide-react";

import { FreeBadge, ProBadge } from "@/components/ProPaywall";
import { PageHeader, PageShell } from "@/components/PageShell";
import { usePro } from "@/hooks/usePro";
import { useSavedWords } from "@/hooks/useSavedWords";
import { useVocabProgress } from "@/hooks/useVocabProgress";
import { canAccess } from "@/lib/pro/access";
import { pricingHref } from "@/lib/pro/return-path";
import { cn } from "@/lib/utils";
import { MY_WORDS_DECK_ID } from "@/lib/vocab/saved";
import {
  dailyGoal,
  dailySnapshot,
  remainingToday,
  serverDailySnapshot,
  subscribeDaily,
} from "@/lib/vocab/daily";
import { countAvailable, summarizeDeckProgress } from "@/lib/vocab/srs";
import { DECKS, FREE_VOCAB_DECK_ID, type Deck } from "./data";
// Headwords only — this page summarises progress for every deck, and importing
// the full pools would pull ~600KB of word bodies into the route bundle.
import { getDeckHeadwords } from "./deck-words";

function deckIsFree(deckId: string) {
  return deckId === FREE_VOCAB_DECK_ID || deckId === MY_WORDS_DECK_ID;
}

type DeckFilter = "all" | "active" | "untouched";

const FILTERS: Array<{ id: DeckFilter; label: string }> = [
  { id: "all", label: "All decks" },
  { id: "active", label: "In progress" },
  { id: "untouched", label: "Not started" },
];

export function VocabularyClient() {
  const { isPro } = usePro();
  const { entries, loading: progressLoading } = useVocabProgress();
  const { asFlashcards, count: savedCount, loading: savedLoading } = useSavedWords();
  const pathname = usePathname();
  const unlockHref = pricingHref(pathname || "/vocabulary");
  const loading = progressLoading || savedLoading;

  // Today's counters live in localStorage; subscribing keeps the server
  // render and the hydrated one in agreement.
  const daily = useSyncExternalStore(
    subscribeDaily,
    dailySnapshot,
    serverDailySnapshot,
  );

  const [filter, setFilter] = useState<DeckFilter>("all");
  const [query, setQuery] = useState("");

  const deckSummaries = useMemo(() => {
    return DECKS.map((deck) => {
      const words =
        deck.id === MY_WORDS_DECK_ID ? asFlashcards : getDeckHeadwords(deck.id);
      const summary = summarizeDeckProgress(words, entries);
      return {
        deck:
          deck.id === MY_WORDS_DECK_ID ? { ...deck, total: savedCount } : deck,
        summary,
      };
    });
  }, [entries, asFlashcards, savedCount]);

  /** What today's mixed session would draw from — accessible decks only. */
  const availability = useMemo(() => {
    const candidates = DECKS.filter((d) =>
      canAccess(isPro, deckIsFree(d.id)),
    ).flatMap((d) =>
      (d.id === MY_WORDS_DECK_ID ? asFlashcards : getDeckHeadwords(d.id)).map(
        (w) => ({ deckId: d.id, w }),
      ),
    );
    return countAvailable(candidates, entries);
  }, [entries, asFlashcards, isPro]);

  const goal = dailyGoal(isPro);
  const left = remainingToday(goal, daily);
  const todayNew = Math.min(left.newLimit, availability.newCount);
  const todayReviews = Math.min(left.reviewLimit, availability.dueCount);
  const todayTotal = todayNew + todayReviews;
  const studiedToday = daily.newDone + daily.reviewsDone;
  const ringPercent = Math.min(
    100,
    Math.round((daily.newDone / goal.newPerDay) * 100),
  );

  const totals = deckSummaries.reduce(
    (acc, d) => {
      acc.learning += d.summary.learning;
      acc.mastered += d.summary.mastered;
      return acc;
    },
    { learning: 0, mastered: 0 },
  );

  const visibleDecks = deckSummaries.filter(({ deck, summary }) => {
    const q = query.trim().toLowerCase();
    if (q && !deck.title.toLowerCase().includes(q)) return false;
    if (filter === "active") return summary.started > 0;
    if (filter === "untouched") return summary.started === 0;
    return true;
  });

  return (
    <PageShell>
      <PageHeader
        title="Vocabulary"
        description={
          <>
            High-band IELTS words on a spaced-repetition schedule. A measured
            batch each day beats a thousand cards you never come back to.
          </>
        }
      />

      {/* ── Today ─────────────────────────────────────────────────────── */}
      <section className="relative overflow-hidden pane">
        <div
          className="absolute inset-0 opacity-[0.07] pointer-events-none"
          style={{
            background:
              "radial-gradient(120% 120% at 0% 0%, #2ecc71 0%, transparent 55%)",
          }}
        />
        <div className="relative flex flex-col sm:flex-row sm:items-center gap-5 p-5 sm:p-6">
          <DailyRing percent={loading ? 0 : ringPercent}>
            <span className="text-lg font-black tabular-nums leading-none">
              {loading ? "—" : todayTotal}
            </span>
            <span className="text-[9px] font-semibold uppercase tracking-wider text-muted-foreground">
              cards
            </span>
          </DailyRing>

          <div className="flex-1 min-w-0">
            <h2 className="text-lg font-bold text-foreground tracking-tight">
              {loading
                ? "Loading your schedule…"
                : todayTotal > 0
                  ? `${todayTotal} card${todayTotal === 1 ? "" : "s"} to study today`
                  : studiedToday > 0
                    ? "Today's batch is done"
                    : "Nothing scheduled right now"}
            </h2>
            <p className="text-xs text-muted-foreground mt-1 leading-relaxed max-w-md">
              {todayTotal > 0 ? (
                <>
                  <strong className="text-foreground font-semibold">
                    {todayNew} new
                  </strong>{" "}
                  ·{" "}
                  <strong className="text-foreground font-semibold">
                    {todayReviews} review{todayReviews === 1 ? "" : "s"}
                  </strong>{" "}
                  · about {Math.max(1, Math.round(todayTotal * 0.2))} min. Your
                  daily intake is capped at {goal.newPerDay} new words so the
                  reviews stay manageable.
                </>
              ) : studiedToday > 0 ? (
                `${studiedToday} card${studiedToday === 1 ? "" : "s"} studied today. Reviews come back on their own schedule — that gap is what makes them stick.`
              ) : (
                "Open a deck to browse, or save words from anywhere in the app to build My words."
              )}
            </p>
          </div>

          <Link
            href={
              todayTotal > 0
                ? "/vocabulary/review"
                : `/vocabulary/${savedCount > 0 ? MY_WORDS_DECK_ID : FREE_VOCAB_DECK_ID}`
            }
            className="shrink-0 inline-flex items-center justify-center gap-2 rounded-lg bg-primary px-5 py-3 text-sm font-bold text-white transition-all hover:bg-primary-hover active:scale-[0.98]"
          >
            {todayTotal > 0 ? "Start session" : "Browse words"}
            <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
      </section>

      {/* ── Standing totals ───────────────────────────────────────────── */}
      <div className="pane grid grid-cols-3 divide-x divide-border/50 p-0 overflow-hidden">
        <StatCell
          icon={<Sparkles className="h-3.5 w-3.5" />}
          label="Learning"
          value={loading ? "—" : String(totals.learning)}
          accent="text-amber-600"
        />
        <StatCell
          icon={<Check className="h-3.5 w-3.5" />}
          label="Mastered"
          value={loading ? "—" : String(totals.mastered)}
          accent="text-emerald-600"
        />
        <StatCell
          icon={<Bookmark className="h-3.5 w-3.5" />}
          label="My words"
          value={loading ? "—" : String(savedCount)}
          accent="text-primary"
        />
      </div>

      {/* ── Decks ─────────────────────────────────────────────────────── */}
      <section className="space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center gap-2.5">
          <div className="flex items-center gap-1 rounded-lg bg-secondary/40 p-0.5 shrink-0">
            {FILTERS.map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setFilter(f.id)}
                className={cn(
                  "rounded-md px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer",
                  filter === f.id
                    ? "bg-white text-foreground shadow-sm"
                    : "text-muted-foreground hover:text-foreground",
                )}
              >
                {f.label}
              </button>
            ))}
          </div>

          <div className="relative flex-1 min-w-0">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground/60" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search decks"
              aria-label="Search decks"
              className="w-full rounded-lg border border-border bg-white py-2 pl-9 pr-3 text-xs text-foreground placeholder:text-muted-foreground/60 outline-none focus:border-primary/40 focus:ring-2 focus:ring-primary/15 transition-colors"
            />
          </div>
        </div>

        {visibleDecks.length === 0 ? (
          <p className="pane p-6 text-center text-xs text-muted-foreground">
            No deck matches “{query}”.
          </p>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
            {visibleDecks.map(({ deck, summary }) => (
              <DeckCard
                key={deck.id}
                deck={deck}
                locked={!canAccess(isPro, deckIsFree(deck.id))}
                isFree={deckIsFree(deck.id)}
                unlockHref={unlockHref}
                dueCount={summary.dueCount}
                mastered={summary.mastered}
                started={summary.started}
                percent={summary.percent}
                loading={loading}
                emptyMine={deck.id === MY_WORDS_DECK_ID && savedCount === 0}
              />
            ))}
          </div>
        )}
      </section>
    </PageShell>
  );
}

function DailyRing({
  percent,
  children,
}: {
  percent: number;
  children: React.ReactNode;
}) {
  const size = 72;
  const stroke = 6;
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  return (
    <div className="relative shrink-0" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90">
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke="currentColor"
          strokeWidth={stroke}
          className="text-border/70"
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke="#2ecc71"
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={c - (Math.min(100, Math.max(0, percent)) / 100) * c}
          style={{ transition: "stroke-dashoffset 600ms ease" }}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        {children}
      </div>
    </div>
  );
}

function StatCell({
  icon,
  label,
  value,
  accent,
}: {
  icon: React.ReactNode;
  label: string;
  value: string;
  accent: string;
}) {
  return (
    <div className="flex items-center gap-2.5 px-4 py-3">
      <span className={cn("shrink-0", accent)}>{icon}</span>
      <span className="text-lg font-black tabular-nums tracking-tight leading-none">
        {value}
      </span>
      <span className="text-[11px] font-medium text-muted-foreground truncate">
        {label}
      </span>
    </div>
  );
}

function DeckCard({
  deck,
  locked,
  isFree,
  unlockHref,
  dueCount,
  mastered,
  started,
  percent,
  loading,
  emptyMine,
}: {
  deck: Deck;
  locked: boolean;
  isFree: boolean;
  unlockHref: string;
  dueCount: number;
  mastered: number;
  started: number;
  percent: number;
  loading: boolean;
  emptyMine?: boolean;
}) {
  const Icon = deck.icon;
  const href = locked ? unlockHref : `/vocabulary/${deck.id}`;

  return (
    <Link
      href={href}
      className="group flex flex-col overflow-hidden pane pane-interactive text-left"
    >
      <div className="p-3 flex-1">
        <div className="flex items-start justify-between gap-2">
          <div
            className="h-8 w-8 rounded-lg flex items-center justify-center shrink-0"
            style={{ backgroundColor: deck.tint.surface, color: deck.tint.accent }}
          >
            <Icon className="h-4 w-4" strokeWidth={1.85} />
          </div>
          <div className="flex items-center gap-1">
            {locked ? <ProBadge /> : isFree ? <FreeBadge /> : null}
            {deck.pinned && (
              <span className="tag uppercase tracking-wider">yours</span>
            )}
          </div>
        </div>

        <h4 className="mt-2.5 text-[13px] font-bold tracking-tight leading-snug text-foreground group-hover:text-primary transition-colors line-clamp-2">
          {deck.title}
        </h4>
        <p className="mt-0.5 text-[11px] text-muted-foreground leading-snug line-clamp-2">
          {emptyMine
            ? "Empty — tap the bookmark on any word to save it here."
            : deck.blurb}
        </p>

        <div className="mt-3">
          <div className="h-1.5 rounded-full bg-secondary/60 overflow-hidden">
            <div
              className="h-full rounded-full bg-primary transition-all duration-500"
              style={{ width: loading ? "0%" : `${percent}%` }}
            />
          </div>
          <div className="mt-1.5 flex items-center justify-between text-[10px] text-muted-foreground">
            <span>
              {loading
                ? "…"
                : emptyMine
                  ? "Nothing saved"
                  : started === 0
                    ? "Not started"
                    : `${started}/${deck.total} met · ${mastered} mastered`}
            </span>
            {!loading && dueCount > 0 && (
              <span className="font-semibold text-amber-600">{dueCount} due</span>
            )}
          </div>
        </div>
      </div>

      <div className="py-2 px-3 flex items-center justify-between text-[11px] bg-secondary/20 border-t border-border/40">
        <span className="font-medium text-muted-foreground">
          {deck.id === MY_WORDS_DECK_ID
            ? `${deck.total} saved`
            : `${deck.total} words`}
        </span>
        <span className="font-bold text-muted-foreground group-hover:text-primary flex items-center gap-0.5 transition-colors">
          {locked ? "Unlock" : "Open"}
          <ArrowRight className="h-3 w-3 transition-transform group-hover:translate-x-0.5" />
        </span>
      </div>
    </Link>
  );
}
