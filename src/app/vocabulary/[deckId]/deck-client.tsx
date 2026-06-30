"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  ArrowRight,
  ChevronDown,
  Search,
  Volume2,
} from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import {
  getDeck,
  getDeckWords,
  type Word,
  type WordState,
} from "../data";

/* ── Small circular progress ring ────────────────────────────────────────── */
function Ring({
  percent,
  color,
  size = 56,
  stroke = 5,
  children,
}: {
  percent: number;
  color: string;
  size?: number;
  stroke?: number;
  children?: React.ReactNode;
}) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const offset = c - (Math.min(100, Math.max(0, percent)) / 100) * c;
  return (
    <div className="relative shrink-0" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="currentColor" strokeWidth={stroke} className="text-border/70" />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={color}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={offset}
          style={{ transition: "stroke-dashoffset 600ms ease" }}
        />
      </svg>
      <div className="absolute inset-0 flex items-center justify-center">{children}</div>
    </div>
  );
}

const STATE_STYLE: Record<WordState, { label: string; cls: string }> = {
  mastered: { label: "Mastered", cls: "bg-emerald-500/12 text-emerald-600" },
  learning: { label: "Learning", cls: "bg-amber-500/12 text-amber-600" },
  new: { label: "New", cls: "bg-secondary text-muted-foreground" },
};

type FilterId = "all" | "due" | "learning" | "mastered" | "new";

export function DeckClient({ deckId }: { deckId: string }) {
  const deck = getDeck(deckId)!;
  const words = useMemo(() => getDeckWords(deckId), [deckId]);

  const [filter, setFilter] = useState<FilterId>("all");
  const [query, setQuery] = useState("");

  const dueCount = words.filter((w) => w.due === "Due today").length;

  const FILTERS: Array<{ id: FilterId; label: string; n: number }> = [
    { id: "all", label: "All", n: words.length },
    { id: "due", label: "Due", n: dueCount },
    { id: "learning", label: "Learning", n: words.filter((w) => w.state === "learning").length },
    { id: "mastered", label: "Mastered", n: words.filter((w) => w.state === "mastered").length },
    { id: "new", label: "New", n: words.filter((w) => w.state === "new").length },
  ];

  const visible = words.filter((w) => {
    const matchesFilter =
      filter === "all" ||
      (filter === "due" && w.due === "Due today") ||
      filter === w.state;
    const matchesQuery =
      !query || w.word.toLowerCase().includes(query.trim().toLowerCase());
    return matchesFilter && matchesQuery;
  });

  const percent = deck.total ? Math.round((deck.mastered / deck.total) * 100) : 0;
  const newCount = Math.max(0, deck.total - deck.mastered - deck.learning);

  return (
    <div className="flex-1 p-6 md:p-8 overflow-y-auto space-y-6 max-w-3xl mx-auto w-full">
      {/* ─── BACK ─── */}
      <Link
        href="/vocabulary"
        className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground hover:text-brand-primary transition-colors"
      >
        <ArrowLeft className="h-3.5 w-3.5" />
        All decks
      </Link>

      {/* ─── DECK HEADER ─── */}
      <div className="rounded-2xl bg-card ring-1 ring-foreground/10 shadow-sm p-5 sm:p-6">
        <div className="flex items-start gap-4">
          <div
            className="h-12 w-12 rounded-xl flex items-center justify-center shrink-0"
            style={{ backgroundColor: deck.tint.surface, color: deck.tint.accent }}
          >
            <deck.icon className="h-5 w-5" strokeWidth={1.85} />
          </div>

          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h1 className="text-xl font-semibold tracking-tight text-foreground">
                {deck.title}
              </h1>
              {deck.pinned && (
                <Badge variant="brandSurface" className="text-xsmall px-1.5 py-0 normal-case tracking-normal">
                  yours
                </Badge>
              )}
            </div>
            <p className="text-xs text-muted-foreground mt-1 leading-relaxed max-w-md">
              {deck.blurb}
            </p>
          </div>

          <Ring percent={percent} color={deck.tint.ring} size={56} stroke={5}>
            <span className="text-[11px] font-bold font-mono text-foreground">{percent}%</span>
          </Ring>
        </div>

        {/* segmented progress */}
        <div className="mt-5">
          <div className="flex h-2 rounded-full overflow-hidden bg-secondary/50">
            <div className="bg-emerald-500" style={{ width: `${(deck.mastered / deck.total) * 100}%` }} />
            <div className="bg-amber-400" style={{ width: `${(deck.learning / deck.total) * 100}%` }} />
          </div>
          <div className="flex items-center gap-4 mt-2 text-[11px] text-muted-foreground/80">
            <Legend color="bg-emerald-500" label={`${deck.mastered} mastered`} />
            <Legend color="bg-amber-400" label={`${deck.learning} learning`} />
            <Legend color="bg-secondary" label={`${newCount} new`} />
          </div>
        </div>

        {/* review CTA */}
        <div className="mt-5 flex items-center gap-3 flex-wrap">
          <Link
            href={`/vocabulary/${deck.id}/review`}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-brand-primary px-4 py-2.5 text-sm font-semibold text-white shadow-sm shadow-brand-glow transition-all hover:bg-brand-wine hover:shadow-md active:scale-[0.98] cursor-pointer"
          >
            {dueCount > 0 ? `Review ${dueCount} due` : "Practice with flashcards"}
            <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
      </div>

      {/* ─── FILTERS + SEARCH ─── */}
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <div className="flex flex-wrap gap-1 bg-secondary/40 p-0.5 rounded-lg border border-border/45 w-fit">
          {FILTERS.map((f) => {
            const active = filter === f.id;
            return (
              <button
                key={f.id}
                onClick={() => setFilter(f.id)}
                className={cn(
                  "text-xs font-semibold tracking-tight transition-all px-2.5 py-1.5 rounded-md cursor-pointer outline-none flex items-center gap-1.5",
                  active
                    ? "bg-card text-brand-primary shadow-2xs ring-1 ring-black/[0.03]"
                    : "text-muted-foreground/60 hover:text-foreground hover:bg-secondary/20",
                )}
              >
                {f.label}
                <span className="text-xsmall font-mono text-muted-foreground/55">{f.n}</span>
              </button>
            );
          })}
        </div>

        <div className="relative">
          <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground/55" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search words"
            className="bg-card border border-border/80 rounded-lg pl-8 pr-3 py-1.5 text-xs text-foreground placeholder:text-muted-foreground/55 outline-none focus:ring-1 focus:ring-brand-primary/30 focus:border-brand-primary/25 w-40"
          />
        </div>
      </div>

      {/* ─── WORD LIST ─── */}
      <div className="space-y-2.5">
        {visible.map((w) => (
          <WordRow key={w.word} word={w} accent={deck.tint.accent} />
        ))}

        {visible.length === 0 && (
          <div className="py-14 text-center text-xs text-muted-foreground">
            No words match this filter.
          </div>
        )}
      </div>
    </div>
  );
}

function Legend({ color, label }: { color: string; label: string }) {
  return (
    <span className="inline-flex items-center gap-1.5">
      <span className={cn("h-2 w-2 rounded-full", color)} />
      {label}
    </span>
  );
}

function WordRow({ word, accent }: { word: Word; accent: string }) {
  const [open, setOpen] = useState(false);
  const state = STATE_STYLE[word.state];

  return (
    <div className="rounded-xl bg-card ring-1 ring-foreground/10 shadow-sm overflow-hidden transition-all hover:ring-foreground/15">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className="w-full text-left px-4 py-3 flex items-center gap-3 cursor-pointer"
      >
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-sm font-semibold text-foreground">{word.word}</span>
            <span className="text-[11px] text-muted-foreground/60 font-mono">{word.ipa}</span>
            <span className="text-[11px] italic text-muted-foreground/55">{word.pos}</span>
          </div>
          <p className="text-xs text-muted-foreground/85 mt-0.5 truncate">
            {word.definition}
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <BoxDots box={word.box} accent={accent} />
          <span className={cn("text-[10px] font-semibold uppercase tracking-wide rounded-full px-2 py-0.5", state.cls)}>
            {state.label}
          </span>
          <ChevronDown className={cn("h-4 w-4 text-muted-foreground/50 transition-transform", open && "rotate-180")} />
        </div>
      </button>

      {open && (
        <div className="px-4 pb-4 pt-0 space-y-3 border-t border-border/40">
          <div className="flex items-center gap-2 pt-3">
            <button
              type="button"
              className="inline-flex items-center justify-center h-7 w-7 rounded-full text-muted-foreground hover:text-brand-primary hover:bg-brand-surface transition-colors cursor-pointer"
              aria-label="Play pronunciation"
            >
              <Volume2 className="h-4 w-4" />
            </button>
            <Badge variant="outline" className="border-border/70">{word.band}</Badge>
            <span className="text-[11px] text-muted-foreground/60 ml-auto">{word.due}</span>
          </div>

          <p className="text-sm text-muted-foreground leading-relaxed border-l-2 pl-3" style={{ borderColor: accent }}>
            {word.example}
          </p>

          <div className="flex items-center gap-1.5 flex-wrap">
            {word.collocations.map((c) => (
              <span key={c} className="text-[11px] font-medium text-foreground/70 bg-secondary/50 rounded-full px-2.5 py-1">
                {c}
              </span>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

/** Leitner box indicator — 5 dots, filled up to the word's current box. */
function BoxDots({ box, accent }: { box: number; accent: string }) {
  return (
    <span className="hidden sm:flex items-center gap-1" title={`Leitner box ${box}/5`}>
      {[1, 2, 3, 4, 5].map((i) => (
        <span
          key={i}
          className="h-1.5 w-1.5 rounded-full"
          style={{ backgroundColor: i <= box ? accent : "var(--color-border)" }}
        />
      ))}
    </span>
  );
}
