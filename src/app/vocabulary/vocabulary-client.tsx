"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useMemo } from "react";
import {
  ArrowRight,
  Bookmark,
  Flame,
  Layers,
  Sparkles,
} from "lucide-react";

import { FreeBadge, ProBadge } from "@/components/ProPaywall";
import { PageHeader, PageShell } from "@/components/PageShell";
import { usePro } from "@/hooks/usePro";
import { useSavedWords } from "@/hooks/useSavedWords";
import { useVocabProgress } from "@/hooks/useVocabProgress";
import { canAccess } from "@/lib/pro/access";
import { pricingHref } from "@/lib/pro/return-path";
import { MY_WORDS_DECK_ID } from "@/lib/vocab/saved";
import { summarizeDeckProgress } from "@/lib/vocab/srs";
import {
  DECKS,
  FREE_VOCAB_DECK_ID,
  getDeckWords,
  type Deck,
} from "./data";

function deckIsFree(deckId: string) {
  return deckId === FREE_VOCAB_DECK_ID || deckId === MY_WORDS_DECK_ID;
}

export function VocabularyClient() {
  const decks = DECKS;
  const { isPro } = usePro();
  const { entries, loading: progressLoading } = useVocabProgress();
  const { asFlashcards, count: savedCount, loading: savedLoading } = useSavedWords();
  const pathname = usePathname();
  const unlockHref = pricingHref(pathname || "/vocabulary");
  const loading = progressLoading || savedLoading;

  const deckSummaries = useMemo(() => {
    return decks.map((deck) => {
      const words =
        deck.id === MY_WORDS_DECK_ID
          ? asFlashcards
          : getDeckWords(deck.id);
      const summary = summarizeDeckProgress(words, deck.id, entries);
      return {
        deck: {
          ...deck,
          total: deck.id === MY_WORDS_DECK_ID ? savedCount : deck.total,
        },
        summary: {
          ...summary,
          total: deck.id === MY_WORDS_DECK_ID ? savedCount : summary.total,
        },
      };
    });
  }, [decks, entries, asFlashcards, savedCount]);

  const totalDue = deckSummaries.reduce((s, d) => s + d.summary.dueCount, 0);
  const totalMastered = deckSummaries.reduce((s, d) => s + d.summary.mastered, 0);

  const firstOpen =
    deckSummaries.find(
      (d) =>
        canAccess(isPro, deckIsFree(d.deck.id)) && d.summary.dueCount > 0,
    ) ??
    deckSummaries.find((d) => canAccess(isPro, deckIsFree(d.deck.id)));

  // Pro users with due cards get the cross-deck "Due today" queue; free users
  // (or when nothing is due) fall back to a single deck.
  const ctaHref =
    isPro && totalDue > 0
      ? "/vocabulary/review"
      : firstOpen
        ? `/vocabulary/${firstOpen.deck.id}/review`
        : `/vocabulary/${FREE_VOCAB_DECK_ID}/review`;

  return (
    <PageShell>
      <PageHeader
        title="Vocabulary"
        description={
          <>
            High-band IELTS words with spaced repetition. Save any word to{" "}
            <span className="font-semibold text-foreground">My words</span> and
            review it later. Free: 1 sample card · Pro: every deck.
          </>
        }
      />

      <div className="grid grid-cols-3 gap-2.5">
        <StatCard
          icon={<Flame className="h-4 w-4" />}
          label="Due today"
          value={loading ? "—" : String(totalDue)}
          accent="text-amber-600 bg-amber-50"
        />
        <StatCard
          icon={<Sparkles className="h-4 w-4" />}
          label="Mastered"
          value={loading ? "—" : String(totalMastered)}
          accent="text-emerald-600 bg-emerald-50"
        />
        <StatCard
          icon={<Bookmark className="h-4 w-4" />}
          label="My words"
          value={loading ? "—" : String(savedCount)}
          accent="text-primary bg-primary/10"
        />
      </div>

      <div className="relative overflow-hidden rounded-2xl border border-border bg-white shadow-sm">
        <div
          className="absolute inset-0 opacity-[0.07]"
          style={{
            background:
              "radial-gradient(120% 120% at 0% 0%, #2ecc71 0%, transparent 55%)",
          }}
        />
        <div className="relative flex flex-col sm:flex-row sm:items-center gap-4 p-5 sm:p-6">
          <div className="flex-1 min-w-0">
            <h2 className="text-lg font-bold text-foreground tracking-tight">
              {totalDue > 0
                ? `${totalDue} word${totalDue === 1 ? "" : "s"} ready to review`
                : "Start learning high-band words"}
            </h2>
            <p className="text-xs text-muted-foreground mt-1 leading-relaxed max-w-md">
              {totalDue > 0
                ? "Spaced repetition scheduled these for now — clear them while they're still sticky."
                : "Open a deck, flip cards, and tap the bookmark to build My words."}
            </p>
          </div>
          <Link
            href={ctaHref}
            className="shrink-0 inline-flex items-center justify-center gap-2 rounded-xl bg-primary px-5 py-3 text-sm font-bold text-white shadow-sm transition-all hover:bg-primary-hover active:scale-[0.98]"
          >
            {totalDue > 0 ? "Review due" : "Start learning"}
            <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
      </div>

      <div className="space-y-3">
        <h3 className="text-base font-bold text-foreground tracking-tight flex items-center gap-2">
          <Layers className="h-4 w-4 text-primary" />
          Word decks
        </h3>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
          {deckSummaries.map(({ deck, summary }) => {
            const free = deckIsFree(deck.id);
            const locked = !canAccess(isPro, free);
            return (
              <DeckCard
                key={deck.id}
                deck={deck}
                locked={locked}
                isFree={free}
                unlockHref={unlockHref}
                dueCount={summary.dueCount}
                mastered={summary.mastered}
                percent={summary.percent}
                loading={loading}
                emptyMine={deck.id === MY_WORDS_DECK_ID && savedCount === 0}
              />
            );
          })}
        </div>
      </div>
    </PageShell>
  );
}

function StatCard({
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
    <div className="rounded-xl border border-border bg-white p-3 shadow-sm">
      <div
        className={`inline-flex h-7 w-7 items-center justify-center rounded-lg ${accent}`}
      >
        {icon}
      </div>
      <p className="mt-2 text-xl font-black tabular-nums tracking-tight">{value}</p>
      <p className="text-[11px] font-medium text-muted-foreground">{label}</p>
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
  percent: number;
  loading: boolean;
  emptyMine?: boolean;
}) {
  const Icon = deck.icon;
  const href = locked ? unlockHref : `/vocabulary/${deck.id}`;

  return (
    <Link
      href={href}
      className="group text-left flex flex-col rounded-xl bg-white border border-border shadow-sm transition-all duration-200 hover:shadow-md hover:border-primary/25 overflow-hidden"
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
              <span className="text-[9px] font-black uppercase tracking-wider text-primary bg-primary/10 rounded-full px-1.5 py-0.5">
                yours
              </span>
            )}
          </div>
        </div>

        <h4 className="mt-2.5 text-[13px] font-bold tracking-tight leading-snug text-foreground group-hover:text-primary transition-colors line-clamp-2">
          {deck.title}
        </h4>
        <p className="mt-0.5 text-[11px] text-muted-foreground leading-snug line-clamp-2">
          {emptyMine
            ? "Empty — open any deck and tap the bookmark to save words here."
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
                  ? "0 saved"
                  : `${mastered}/${deck.total} mastered`}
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
