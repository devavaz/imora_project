"use client";

import Link from "next/link";
import {
  ArrowRight,
  ArrowsLeftRight,
  Cards,
  ChartBar,
  ChartLine,
  ChartPie,
  ChatCircleText,
  FlowArrow,
  Lightning,
  MapTrifold,
  Microphone,
  PenNib,
  Question,
  Scales,
  Sparkle,
  SquaresFour,
  Table,
  TextAa,
  Waveform,
  Wrench,
  type Icon,
} from "@phosphor-icons/react";

import { Card, CardContent } from "@/components/ui/card";
import { PageHeader, PageShell } from "@/components/PageShell";
import { SegmentedTabs } from "@/components/PageTabs";
import { GradeBadge, SKILL_TONE } from "@/components/drills/productive/shell";
import type { ProductiveKind, ProductiveSkill } from "@/data/drills/productive/kinds";
import { TASK1_TYPES, TASK2_TYPES } from "@/data/drills/productive/task-types";
import { hasTypePreview, PreviewBanner, TypePreview } from "@/components/drills/productive/type-preview";
import { hasSpeakingPreview, SpeakingArt } from "@/components/drills/productive/speaking-preview";
import { AccessBadge } from "@/components/ProPaywall";
import { pricingHref } from "@/lib/pro/return-path";
import { cn } from "@/lib/utils";

export type WritingTab = "task-1" | "task-2";

const ICON: Record<string, Icon> = {
  // Writing's own skill kinds are gone — folded into Task 1/Task 2, see
  // src/data/drills/productive/kinds.ts.
  "rapid-fire": Lightning,
  "cue-card": Cards,
  shadowing: Waveform,
  "extend-it": Microphone,
  "word-stress": TextAa,
  "full-part-2": Sparkle,
  // task 1
  "bar-chart": ChartBar,
  "line-graph": ChartLine,
  "pie-chart": ChartPie,
  table: Table,
  process: FlowArrow,
  map: MapTrifold,
  mixed: SquaresFour,
  // task 2
  opinion: ChatCircleText,
  discussion: ArrowsLeftRight,
  advantages: Scales,
  "problem-solution": Wrench,
  "two-part": Question,
};

/**
 * The Writing drill hub.
 *
 * Writing is organised the way the paper is: a Task 1 tab of visual types
 * (bar, line, pie, table, process, map, mixed) and a Task 2 tab of essay
 * types (opinion, discussion, advantages, problem–solution, two-part). A
 * type opens a deck of exercises about that type with its visual or prompt
 * above. There used to be a third Skills tab of moves that cut across both;
 * it is gone — each type's own session already ends on that type's language
 * round (`type-skills.ts`) and, on Task 2, a closing AI-graded sprint
 * (`task-player.tsx`) — so a generic third tab was one screen short of
 * where the reader already was.
 *
 * Speaking used to render from here too, on the same card grid, until it
 * moved to its own page (since retired for `/examiner-room`): the two skills are
 * not shaped alike — a paper of two tasks and twelve question types is a
 * grid, one fourteen-minute conversation in three parts is a line — and
 * sharing a component was forcing the second into the first's shape.
 *
 * Every card says how it is graded. An instant check runs on the device and
 * can be repeated all day; an AI grade is Pro and spends one of the day's six.
 */
/**
 * A marked sample, resolved on the server.
 *
 * The corpus itself (`src/data/writing/samples.ts`) must not be imported
 * here — this is a `"use client"` module, and the essays plus their marks
 * would ride down with the hub for a reader who never opens one. The page
 * reads it and hands over these four fields; see the barrel rule in
 * CLAUDE.md.
 */
export type SampleLink = {
  id: string;
  /** The Task 2 type slug the sample was written for. */
  type: string;
  /** The type's own label — "Advantages & disadvantages". */
  typeLabel: string;
  /** Derived from the criteria, never authored. */
  band: number;
  /** The first sample of each type is free (`freeWritingSampleIds`). */
  isFree: boolean;
  /** Decided on the server: not free and the reader is not Pro. */
  locked: boolean;
};

export function ProductiveHub({
  skill,
  tab = "task-1",
  samples = [],
  sizes = {},
}: {
  skill: ProductiveSkill;
  tab?: WritingTab;
  samples?: SampleLink[];
  /**
   * Questions per type, keyed `<task>:<slug>` — counted by `sessionSize` on
   * the server and passed in. Calling it here read `task-content.ts`, the
   * barrel over every set on the paper, to print fourteen small integers.
   * A type with no entry simply shows its criterion, which is what the card
   * said before the count existed.
   */
  sizes?: Record<string, number>;
}) {
  const tone = SKILL_TONE[skill];

  // A type card promises the run it opens: "12 questions" is the number a
  // reader is choosing between, where a minute count was a guess.
  const typeMeta = (t: (typeof TASK1_TYPES)[number]) => {
    const n = sizes[`${t.task}:${t.slug}`];
    return n ? `${t.criterion} · ${n} questions` : t.criterion;
  };
  const items: { kind: ProductiveKind; href: string; meta?: string }[] =
    tab === "task-1"
      ? TASK1_TYPES.map((t) => ({ kind: t, href: `/drills/writing/task-1/${t.slug}`, meta: typeMeta(t) }))
      : TASK2_TYPES.map((t) => ({ kind: t, href: `/drills/writing/task-2/${t.slug}`, meta: typeMeta(t) }));

  return (
    <PageShell>
      <PageHeader
        title="Drills"
        description={`Targeted practice for one IELTS ${tone.label} question type or move at a time.`}
      />

      <SegmentedTabs
        active={tab}
        items={[
          { key: "task-1", label: "Task 1", icon: ChartBar, href: "/drills/writing?tab=task-1", badge: <Count n={TASK1_TYPES.length} /> },
          { key: "task-2", label: "Task 2", icon: PenNib, href: "/drills/writing?tab=task-2", badge: <Count n={TASK2_TYPES.length} /> },
        ]}
      />

      {tab === "task-2" && samples.length > 0 && <MarkedSamples samples={samples} />}

      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="text-base font-semibold tracking-tight text-foreground">
            {tab === "task-1" ? "Choose a Task 1 type" : "Choose a Task 2 type"}
          </h3>
          <span className="text-xsmall font-mono text-muted-foreground/55">{items.length} types</span>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {items.map(({ kind, href, meta }) => (
            <KindCard key={kind.slug} kind={kind} href={href} tone={tone} meta={meta} />
          ))}
        </div>
      </div>
    </PageShell>
  );
}

/**
 * The Speaking hub: the sound check, then the test's own three parts.
 *
 * The part is the heading and the drills are under it, rather than a chip on
 * each card — a reader scanning for "the two-minute one" finds the Part 2
 * heading before they read a single blurb, and the two Pronunciation drills
 * stop looking like Part 3 drills they can skip.
 */
/**
 * The way into the marked samples — above the type grid, not inside a card.
 *
 * It sits here rather than on the type it belongs to because a type card is
 * one `<Link>` end to end (nesting a second anchor inside is invalid), and
 * because reading a marked answer is a different intention from starting a
 * drill: a reader who wants to see what band 7 looks like should not have to
 * guess which of five types is hiding it. Each row names its band and its
 * type, so the strip stays honest as the corpus grows past one essay.
 */
function MarkedSamples({ samples }: { samples: SampleLink[] }) {
  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <h3 className="text-base font-semibold tracking-tight text-foreground">Read a marked answer</h3>
        <span className="text-xsmall font-mono text-muted-foreground/55">
          {samples.length} {samples.length === 1 ? "sample" : "samples"}
        </span>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        {samples.map((s) => (
          <Link
            key={s.id}
            href={s.locked ? pricingHref("/drills/writing?tab=task-2") : `/drills/writing/task-2/samples/${s.id}`}
            className="group block"
          >
            <Card className="transition-all duration-200 hover:border-brand-primary/15 hover:ring-brand-primary/25 group-hover:shadow-md">
              <CardContent className="flex items-center gap-4 py-4">
                <div className="flex h-12 w-12 shrink-0 flex-col items-center justify-center rounded-lg bg-brand-primary/10 text-brand-primary">
                  <span className="font-mono text-base font-bold leading-none">{s.band.toFixed(1)}</span>
                  <span className="text-[9px] font-medium uppercase tracking-wider opacity-70">band</span>
                </div>
                <div className="min-w-0 flex-1 space-y-0.5">
                  <div className="flex items-center gap-2">
                    <h4 className="truncate text-[15px] font-semibold leading-snug tracking-tight text-foreground transition-colors group-hover:text-brand-primary">
                      {s.typeLabel}
                    </h4>
                    <AccessBadge locked={s.locked} isFree={s.isFree} />
                  </div>
                  <p className="text-xs leading-relaxed text-muted-foreground/75">
                    Every mark explained — the errors, the linking and the phrases worth stealing.
                  </p>
                </div>
                <ArrowRight
                  size={14}
                  weight="bold"
                  className="shrink-0 text-muted-foreground transition-all group-hover:translate-x-0.5 group-hover:text-brand-primary"
                />
              </CardContent>
            </Card>
          </Link>
        ))}
      </div>
    </div>
  );
}

function Count({ n }: { n: number }) {
  return <span className="rounded-full bg-secondary px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground">{n}</span>;
}

function KindCard({
  kind,
  href,
  tone,
  meta,
}: {
  kind: ProductiveKind;
  href: string;
  tone: (typeof SKILL_TONE)[ProductiveSkill];
  /** The foot line. Defaults to the criterion and a minute count. */
  meta?: string;
}) {
  const KindIcon = ICON[kind.slug] ?? Sparkle;
  // A question type has a shape — Task 1's visual, Task 2's paragraph plan —
  // so its card leads with a drawing of it. So does a speaking drill, though
  // what it draws is the shape of the *work* rather than a printed visual:
  // five timed slots, a card with four bullets, one loud syllable. A writing
  // skill drill isolates a move, has no such shape, and keeps the glyph.
  const speaking = kind.skill === "speaking" && hasSpeakingPreview(kind.slug);
  const preview = speaking || hasTypePreview(kind.slug);
  return (
    <Link href={href} className="group block">
      <Card className="relative flex h-full min-h-[172px] flex-col justify-between overflow-hidden transition-all duration-200 hover:border-brand-primary/15 hover:ring-brand-primary/25 group-hover:shadow-md">
        {/* No grade badge on a type card. Every Task 1 and Task 2 type is an
            instant check, so the pill said the same thing twelve times over —
            a label that never varies is not information, and it cost the
            drawing beneath it a reserved corner. It stays on the skill cards,
            where two of the drills really are AI-graded and Pro. */}
        {speaking ? (
          <PreviewBanner>
            <SpeakingArt slug={kind.slug} />
          </PreviewBanner>
        ) : (
          preview && <TypePreview slug={kind.slug} />
        )}
        <CardContent className={cn("flex flex-1 flex-col gap-3 pb-3", preview ? "pt-3" : "pt-1")}>
          {!preview && (
            <div className="flex items-start justify-between gap-2">
              <div className={cn("flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-transparent transition-colors", tone.bg, tone.text)}>
                <KindIcon size={18} weight="bold" />
              </div>
              <GradeBadge grade={kind.grade} />
            </div>
          )}
          <div className="space-y-1">
            <h4 className="text-[15px] font-semibold leading-snug tracking-tight text-foreground transition-colors group-hover:text-brand-primary">
              {kind.label}
            </h4>
            <p className="text-xs leading-relaxed text-muted-foreground/75">{kind.blurb}</p>
          </div>
        </CardContent>
        <div className="flex items-center justify-between gap-2 border-t border-border/30 bg-secondary/25 px-4 py-2.5 text-[11px]">
          {/* The speaking foot carries the grade badge where the writing foot
              carries the criterion, because on this hub the criterion is the
              thing that never varies: every Part 1/2/3 drill is Fluency &
              Coherence and the Pronunciation pair sits under a heading that
              already says so. How it is graded is what actually differs — one
              of the six is the Pro, AI-graded take — and that is the fact a
              reader is choosing on. */}
          {kind.skill === "speaking" ? (
            <GradeBadge grade={kind.grade} />
          ) : (
            <span className="min-w-0 font-mono uppercase tracking-wider text-muted-foreground/55">
              {meta ?? `${kind.criterion} · ${kind.minutes} min`}
            </span>
          )}
          <span className="flex shrink-0 items-center gap-1 font-semibold text-muted-foreground transition-colors group-hover:text-brand-primary">
            <span>{kind.skill === "speaking" ? `${kind.minutes} min` : "Start drill"}</span>
            <ArrowRight size={12} weight="bold" className="transition-transform group-hover:translate-x-0.5" />
          </span>
        </div>
      </Card>
    </Link>
  );
}
