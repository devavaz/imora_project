"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  ArrowRight,
  Bookmark,
  Layers,
} from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { FreeBadge, ProBadge } from "@/components/ProPaywall";
import { usePro } from "@/hooks/usePro";
import { canAccess } from "@/lib/pro/access";
import { pricingHref } from "@/lib/pro/return-path";
import { DECKS, type Deck } from "./data";

const FREE_DECK_ID = DECKS[0]?.id ?? "saved";

/* ─────────────────────────────────────────────────────────────────────────
 * Vocabulary hub. Deck + word content (./data) is real and browsable — each
 * deck opens a flashcard session. Spaced-repetition progress tracking (mastered
 * counts, streaks, "due today") is not wired to the backend yet, so the hub
 * surfaces decks without fabricated progress numbers and flags tracking as
 * coming soon. Wire to Firestore SRS later.
 * ──────────────────────────────────────────────────────────────────────── */

export function VocabularyClient() {
  const decks = DECKS;
  const firstDeck = decks[0];
  const { isPro } = usePro();
  const pathname = usePathname();
  const unlockHref = pricingHref(pathname || "/vocabulary");

  return (
    <div className="flex-1 p-6 md:p-8 overflow-y-auto space-y-6 max-w-5xl mx-auto w-full">
      {/* ─── HEADER ─── */}
      <div>

        <h1 className="text-2xl font-semibold tracking-tight text-foreground">
          Vocabulary
        </h1>
        <p className="text-xs text-muted-foreground mt-0.5 max-w-xl">
          Build high-band vocabulary one deck at a time — each set opens a quick
          flashcard session. Free includes 1 sample card; Pro unlocks every deck.
        </p>
      </div>

      {/* ─── HERO ─── */}
      <div className="relative overflow-hidden rounded-2xl bg-card ring-1 ring-foreground/10 shadow-sm">
        <div
          className="absolute inset-0 opacity-[0.06]"
          style={{
            background:
              "radial-gradient(120% 120% at 0% 0%, #2ecc71 0%, transparent 55%)",
          }}
        />
        <div className="relative flex flex-col sm:flex-row sm:items-center gap-5 p-5 sm:p-6">
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="text-lg font-semibold text-foreground tracking-tight">
                Start learning high-band words
              </h2>
              <Badge variant="outline" className="normal-case tracking-normal border-border/70">
                Progress tracking coming soon
              </Badge>
            </div>
            <p className="text-xs text-muted-foreground mt-1 leading-relaxed max-w-md">
              Pick a deck below and flip through its words. Spaced-repetition
              review — streaks, due-today reminders and mastery tracking — is on
              the way.
            </p>
          </div>

          {firstDeck && (
            <Link
              href={`/vocabulary/${firstDeck.id}/review`}
              className="shrink-0 inline-flex items-center justify-center gap-2 rounded-xl bg-brand-primary px-5 py-3 text-sm font-semibold text-white shadow-sm shadow-brand-glow transition-all hover:bg-brand-wine hover:shadow-md active:scale-[0.98] cursor-pointer"
            >
              Start learning
              <ArrowRight className="h-4 w-4" />
            </Link>
          )}
        </div>
      </div>

      {/* ─── DECKS ─── */}
      <div className="space-y-3 pt-1">
        <div className="flex items-center justify-between gap-3 flex-wrap">
          <h3 className="text-base font-semibold text-foreground tracking-tight flex items-center gap-2">
            <Layers className="h-4 w-4 text-brand-primary" />
            Word decks
          </h3>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
          {decks.map((deck) => {
            const isFree = deck.id === FREE_DECK_ID;
            const locked = !canAccess(isPro, isFree);
            return (
              <DeckCard
                key={deck.id}
                deck={deck}
                locked={locked}
                isFree={isFree}
                unlockHref={unlockHref}
              />
            );
          })}
        </div>
      </div>

      {/* ─── SAVE-A-WORD HINT ─── */}
      <div className="bg-brand-surface ring-1 ring-brand-primary/10 rounded-xl p-4 flex items-start gap-3">
        <div className="h-8 w-8 rounded-lg bg-card border border-brand-primary/15 text-brand-primary flex items-center justify-center shrink-0">
          <Bookmark className="h-4 w-4" />
        </div>
        <div className="space-y-0.5">
          <h2 className="text-sm font-semibold text-foreground">
            Save-a-word is coming soon
          </h2>
          <p className="text-xs text-muted-foreground leading-relaxed">
            Soon you&apos;ll be able to tap any unfamiliar word in a Reading
            passage, drill, or Get9 AI reply to save it into your own deck and
            review it later.
          </p>
        </div>
      </div>
    </div>
  );
}

function DeckCard({
  deck,
  locked,
  isFree,
  unlockHref,
}: {
  deck: Deck;
  locked: boolean;
  isFree: boolean;
  unlockHref: string;
}) {
  const Icon = deck.icon;
  const href = locked ? unlockHref : `/vocabulary/${deck.id}/review`;

  return (
    <Link
      href={href}
      className="group text-left flex flex-col rounded-lg bg-card ring-1 ring-foreground/10 shadow-sm transition-all duration-200 hover:shadow-md hover:ring-foreground/15 cursor-pointer overflow-hidden"
    >
      <div className="p-2.5 flex-1">
        <div className="flex items-start justify-between gap-2">
          <div
            className="h-7 w-7 rounded-md flex items-center justify-center shrink-0"
            style={{ backgroundColor: deck.tint.surface, color: deck.tint.accent }}
          >
            <Icon className="h-3.5 w-3.5" strokeWidth={1.85} />
          </div>

          <div className="flex items-center gap-1">
            {locked ? <ProBadge /> : isFree ? <FreeBadge /> : null}
            <Badge
              variant="outline"
              className="text-xsmall px-1.5 py-0 border-border/70 bg-background/50 font-medium normal-case tracking-normal"
            >
              {deck.total} words
            </Badge>
          </div>
        </div>

        <div className="mt-2 space-y-0.5">
          <div className="flex items-center gap-1">
            <h4 className="text-[13px] font-semibold tracking-tight leading-snug text-foreground group-hover:text-brand-primary transition-colors line-clamp-2">
              {deck.title}
            </h4>
            {deck.pinned && (
              <Badge variant="brandSurface" className="text-[10px] px-1 py-0 normal-case tracking-normal shrink-0">
                yours
              </Badge>
            )}
          </div>
          <p className="text-[11px] text-muted-foreground/75 leading-snug line-clamp-2">
            {deck.blurb}
          </p>
        </div>
      </div>

      <div className="py-1.5 px-2.5 flex items-center justify-end text-[10px] bg-secondary/25 border-t border-border/30">
        <span className="text-[10px] font-semibold text-muted-foreground group-hover:text-brand-primary flex items-center gap-0.5 transition-colors shrink-0">
          <span>{locked ? "Unlock" : "Start"}</span>
          <ArrowRight className="h-3 w-3 transition-transform group-hover:translate-x-0.5" />
        </span>
      </div>
    </Link>
  );
}
