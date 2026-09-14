"use client";

import Link from "next/link";
import { useSyncExternalStore } from "react";
import { ArrowRight } from "@phosphor-icons/react";

import { Card, CardContent } from "@/components/ui/card";
import { PageHeader, PageShell } from "@/components/PageShell";
import { GradeBadge } from "@/components/drills/productive/shell";
import { SoundCheck } from "@/components/drills/productive/sound-check";
import { SpeakingArt } from "@/components/drills/productive/speaking-preview";
import { PreviewBanner } from "@/components/drills/productive/type-preview";
import { SPEAKING_KINDS, SPEAKING_PARTS, type ProductiveKind } from "@/data/drills/productive/kinds";
import {
  agoLabel,
  getServerSnapshot,
  getSnapshot,
  subscribe,
  type DrillResult,
} from "@/lib/speaking/last-result";

/**
 * The Speaking hub: six drills, one grid, the same card the Writing hub deals.
 *
 * It briefly grew a scale drawing of the fourteen-minute test — the three
 * parts as columns sized to their real durations, Pronunciation as a band
 * running underneath them, the whole thing doubling as the layout. The
 * geometry was true and it taught something real, and it was still the wrong
 * page: a reader arriving here wants to start a drill, and every extra idea
 * standing between them and that is a tax paid on every visit for a lesson
 * learned once. A hub is furniture. It should be unremarkable and identical
 * to its neighbour, so that knowing one screen in this app is knowing all of
 * them.
 *
 * Two things survived that trip and earn their keep:
 *
 * - **The archetypes** (`speaking-preview.tsx`). The grid shipped with six
 *   near-identical Phosphor glyphs, so the cards could only be told apart by
 *   reading six blurbs. A drawing of the work — five timed slots, a card with
 *   four bullets, one loud syllable — is the difference between a grid you
 *   scan and a grid you read.
 * - **The sound check**, as one line rather than a panel. Every drill here
 *   records the reader and grades what the browser heard, and Safari and
 *   Firefox ship no recogniser at all; with no word of that on this page the
 *   reader finds out four screens deep, having already talked for twenty
 *   seconds into nothing.
 *
 * The part label and the result line cost no structure — they are text in
 * slots the card already had. That is the bar anything else has to clear
 * before it goes back on this page.
 */
export function SpeakingHub() {
  const results = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);

  return (
    <PageShell>
      <PageHeader
        title="Drills"
        description="Targeted practice for one IELTS Speaking sub-skill at a time."
      />

      <SoundCheck />

      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="text-base font-semibold tracking-tight text-foreground">Choose a drill</h3>
          <span className="text-xsmall font-mono text-muted-foreground/55">{SPEAKING_KINDS.length} drills</span>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {SPEAKING_KINDS.map((kind) => (
            <DrillCard key={kind.slug} kind={kind} result={results[kind.slug]} />
          ))}
        </div>
      </div>
    </PageShell>
  );
}

/** Where in the test the drill sits — the one line of structure the grid keeps. */
const PART_LABEL: Record<string, string> = Object.fromEntries(
  SPEAKING_PARTS.map((p) => [p.key, p.label]),
);

function DrillCard({ kind, result }: { kind: ProductiveKind; result?: DrillResult }) {
  return (
    <Link href={kind.href ?? `/drills/speaking/${kind.slug}`} className="group block">
      <Card className="relative flex h-full min-h-[172px] flex-col justify-between overflow-hidden transition-all duration-200 hover:border-brand-primary/15 hover:ring-brand-primary/25 group-hover:shadow-md">
        <PreviewBanner>
          <SpeakingArt slug={kind.slug} />
        </PreviewBanner>
        <CardContent className="flex flex-1 flex-col gap-3 pb-3 pt-3">
          <div className="space-y-1">
            <div className="flex items-center justify-between gap-2">
              <p className="truncate font-mono text-[10px] uppercase tracking-wider text-muted-foreground/50">
                {PART_LABEL[kind.part ?? ""] ?? "Speaking"}
              </p>
              {/* Only on the one drill that is not an instant check — on the
                  other five the pill said the same thing five times over. */}
              {kind.grade === "ai" && <GradeBadge grade={kind.grade} />}
            </div>
            <h4 className="text-[15px] font-semibold leading-snug tracking-tight text-foreground transition-colors group-hover:text-brand-primary">
              {kind.label}
            </h4>
            <p className="text-xs leading-relaxed text-muted-foreground/75">{kind.blurb}</p>
          </div>
        </CardContent>
        <div className="flex items-center justify-between gap-2 border-t border-border/30 bg-secondary/25 px-4 py-2.5 text-[11px]">
          <Meta kind={kind} result={result} />
          <span className="flex shrink-0 items-center gap-1 font-semibold text-muted-foreground transition-colors group-hover:text-brand-primary">
            <span>Start drill</span>
            <ArrowRight size={12} weight="bold" className="transition-transform group-hover:translate-x-0.5" />
          </span>
        </div>
      </Card>
    </Link>
  );
}

/**
 * One line, two jobs.
 *
 * Before you have run a drill it says what the drill will measure about you;
 * afterwards the same slot says what it measured. The promise and the receipt
 * are one sentence in one place, so the card gains a memory without gaining a
 * component.
 */
function Meta({ kind, result }: { kind: ProductiveKind; result?: DrillResult }) {
  return (
    <span className="min-w-0 truncate font-mono uppercase tracking-wider text-muted-foreground/55">
      {result
        ? `${result.correct}/${result.outOf} ${result.unit} · ${agoLabel(result.at)}`
        : `${kind.measures ?? kind.criterion} · ${kind.minutes} min`}
    </span>
  );
}
