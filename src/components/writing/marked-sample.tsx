"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { ArrowRight, BookOpen, X } from "@phosphor-icons/react";

import { overallFromCriteria } from "@/lib/ielts-rubric";
import type { MarkKind, Segment, WritingSample } from "@/data/writing/samples";
import { SampleShell } from "./sample-shell";
import { cn } from "@/lib/utils";

/**
 * A marked Task 2 sample: the question, the essay, and — only when asked for
 * — why a phrase was marked.
 *
 * **One column, and the essay is the page.** The first cut of this screen put
 * a stats grid, a nudgeable band rail, the mean-of-four arithmetic, a
 * band-descriptor comparison and a second pair of essays around the text,
 * with the app's sidebar beside all of it. Every one of those was true and
 * none of them was what the reader came for: five panels competing with the
 * thing they are all about is a dashboard, and a dashboard is not read. It
 * sits in `SampleShell` now — no sidebar, one 720px column — and everything
 * that used to shout from a rail either speaks once in a line of small type
 * or is gone.
 *
 * **The essay is set in the app's own face, not the serif reading face.** A
 * model answer is the thing the reader will be writing themselves, in the
 * same editor this product gives them; setting it in Georgia dressed it as a
 * printed specimen, which is the opposite of the point.
 *
 * **Marks are quiet until touched.** They are thin underlines in the prose —
 * no fills, no boxes, no pills — so a reader can simply *read the essay*, which
 * is the first thing anyone does with a model answer. Tapping one opens its
 * note directly under the paragraph it belongs to, where the eye already is;
 * the old version answered in a rail on the far side of the screen, which is a
 * saccade across 340px to read two sentences about a phrase you are pointing
 * at. One note is open at a time, and tapping the same mark closes it.
 *
 * **The layer switcher is gone, not replaced.** Five chunky pills existed to
 * stop four colours from decorating the page; thin underlines do not need
 * stopping. What is left is one text button in the header that turns every
 * mark off, for reading the essay straight through.
 *
 * The overall band is still derived (`overallFromCriteria`), never authored —
 * a header claiming 7.0 over criteria averaging 6.5 is the exact defect that
 * function exists to prevent. It is now one number in a line of meta rather
 * than a 48px plate.
 */

type Props = {
  sample: WritingSample;
  /** Counted on the server with the examiner's own word rule. */
  wordCount: number;
  wordMinimum: number;
  /** Back to the task type this sample belongs to. */
  typeHref: string;
  typeLabel: string;
};

/**
 * Each kind's tone, all four from the palette the rest of the app uses:
 * claret for what costs marks, gold for the paraphrase chain, blue for
 * linking, violet for what is worth stealing.
 *
 * Underline only — a wash behind the words is what turned the essay into a
 * highlighted page. The open mark gets one so the reader can see which phrase
 * the note below is about.
 */
const TONE: Record<
  MarkKind,
  { label: string; text: string; dot: string; line: string; wash: string }
> = {
  error: {
    label: "Error",
    text: "text-claret",
    dot: "bg-claret",
    line: "decoration-claret/80 decoration-wavy",
    wash: "bg-claret/10",
  },
  cohesion: {
    label: "Linking",
    text: "text-blue",
    dot: "bg-blue",
    line: "decoration-blue/70 decoration-dotted",
    wash: "bg-blue/10",
  },
  paraphrase: {
    label: "Paraphrase",
    text: "text-gold",
    dot: "bg-gold",
    line: "decoration-gold/80 decoration-dotted",
    wash: "bg-gold/15",
  },
  model: {
    label: "Worth stealing",
    text: "text-module-listening",
    dot: "bg-module-listening",
    line: "decoration-module-listening/60 decoration-dotted",
    wash: "bg-module-listening/10",
  },
};

/** The legend's order — errors first, because that is what a reader looks for. */
const KINDS: MarkKind[] = ["error", "paraphrase", "cohesion", "model"];

type Mark = Extract<Segment, { kind: MarkKind }> & { id: number };
type Piece = string | Mark;

export default function MarkedSample({
  sample,
  wordCount,
  wordMinimum,
  typeHref,
  typeLabel,
}: Props) {
  const [open, setOpen] = useState<number | null>(null);
  const [marksOn, setMarksOn] = useState(true);

  // Number the marks in reading order once, keeping them inside their own
  // paragraph — the note renders under the paragraph it belongs to, so the
  // paragraph has to know which of its marks is open without a lookup table.
  const paragraphs = useMemo(() => {
    let n = 0;
    return sample.paragraphs.map((p) => ({
      role: p.role,
      pieces: p.segments.map((s): Piece => (typeof s === "string" ? s : { ...s, id: n++ })),
    }));
  }, [sample]);

  const marks = useMemo(
    () => paragraphs.flatMap((p) => p.pieces.filter((s): s is Mark => typeof s !== "string")),
    [paragraphs],
  );

  const band = overallFromCriteria(sample.criteria.map((c) => c.band));
  const short = wordCount < wordMinimum;

  function toggle(id: number) {
    setOpen((cur) => (cur === id ? null : id));
  }

  function toggleMarks() {
    setMarksOn((on) => {
      if (on) setOpen(null);
      return !on;
    });
  }

  return (
    <SampleShell
      closeHref={typeHref}
      closeLabel={typeLabel}
      headerRight={
        <button
          type="button"
          onClick={toggleMarks}
          aria-pressed={!marksOn}
          className="shrink-0 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-muted transition-colors hover:bg-secondary hover:text-foreground"
        >
          {marksOn ? "Hide marks" : "Show marks"}
        </button>
      }
    >
      {/* ── the question ──────────────────────────────────────────────── */}
      <header>
        <h1 className="text-[22px] leading-[1.45] tracking-tight text-foreground sm:text-[26px] sm:leading-[1.4]">
          {sample.prompt}
        </h1>
        <p className="mt-4 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-muted">
          <span className="font-bold text-foreground">Band {band.toFixed(1)}</span>
          <span aria-hidden>·</span>
          <span className={cn("tabular-nums", short && "font-semibold text-claret")}>
            {wordCount} words
          </span>
          {short && (
            <span className="font-semibold text-claret">under the {wordMinimum} minimum</span>
          )}
          <span aria-hidden>·</span>
          <span>{typeLabel}</span>
        </p>
      </header>

      {/* ── the key, in one line of small type ────────────────────────── */}
      <ul className="mt-7 flex flex-wrap items-center gap-x-4 gap-y-1.5 border-y border-border py-2.5">
        {KINDS.map((k) => {
          const n = marks.filter((m) => m.kind === k).length;
          if (!n) return null;
          return (
            <li
              key={k}
              className={cn(
                "inline-flex items-center gap-1.5 text-[11px] font-semibold transition-opacity",
                marksOn ? "text-muted" : "opacity-35",
              )}
            >
              <span className={cn("h-1.5 w-1.5 rounded-full", TONE[k].dot)} aria-hidden />
              {TONE[k].label}
              <span className="font-normal tabular-nums text-muted">{n}</span>
            </li>
          );
        })}
      </ul>

      {/* ── the essay ─────────────────────────────────────────────────── */}
      <article className="mt-9 space-y-9">
        {paragraphs.map((p) => {
          const note = marksOn
            ? (p.pieces.find((s): s is Mark => typeof s !== "string" && s.id === open) ?? null)
            : null;
          return (
            <section key={p.role}>
              <p className="mb-2 text-[10px] font-bold uppercase tracking-[0.08em] text-muted">
                {p.role}
              </p>
              <p className="text-[17px] leading-[1.75] text-foreground">
                {p.pieces.map((s, i) => {
                  if (typeof s === "string") return <span key={i}>{s}</span>;
                  if (!marksOn) return <span key={i}>{s.text}</span>;
                  const tone = TONE[s.kind];
                  const on = s.id === open;
                  // A span, not a button. A mark is frequently a whole clause,
                  // and a `<button>` is inline-block — it cannot break across
                  // lines, so a long one is pushed onto a line of its own and
                  // tears a hole in the paragraph. A span is inline by nature,
                  // wraps mid-clause and carries its underline across the
                  // break; the role, tabIndex and key handler put back
                  // everything the button element was giving us.
                  return (
                    <span
                      key={i}
                      role="button"
                      tabIndex={0}
                      onClick={() => toggle(s.id)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" || e.key === " ") {
                          e.preventDefault();
                          toggle(s.id);
                        }
                      }}
                      aria-expanded={on}
                      className={cn(
                        "cursor-pointer rounded-[3px] underline underline-offset-[5px] transition-colors",
                        tone.line,
                        on && cn(tone.wash, "px-0.5"),
                      )}
                    >
                      {s.text}
                    </span>
                  );
                })}
              </p>

              {note && <MarkNote mark={note} onClose={() => setOpen(null)} />}
            </section>
          );
        })}
      </article>

      {/* ── the examiner's four lines ─────────────────────────────────── */}
      <section className="mt-14 border-t border-border pt-6">
        <h2 className="text-[10px] font-bold uppercase tracking-[0.08em] text-muted">
          Examiner&rsquo;s marks
        </h2>
        <dl className="mt-4 space-y-3.5">
          {sample.criteria.map((c) => (
            <div key={c.code} className="flex gap-3.5">
              <dt className="w-8 shrink-0 pt-px text-sm font-bold tabular-nums text-foreground">
                {c.band.toFixed(1)}
              </dt>
              <dd className="min-w-0 flex-1">
                <span className="text-xs font-bold text-foreground">{c.name}</span>
                <p className="mt-0.5 text-xs leading-relaxed text-muted">{c.comment}</p>
              </dd>
            </div>
          ))}
        </dl>
        {/* The overall band is the mean of the four, which is the one
            strategic fact a candidate can act on — it earns a sentence, not
            the calculator and descriptor panels it used to get. */}
        <p className="mt-5 text-xs leading-relaxed text-muted">
          The overall band is the mean of these four, so half a band gained anywhere moves it by
          the same amount. The cheapest half-band is always the lowest line.
        </p>
      </section>

      <Link
        href={typeHref}
        className="mt-10 inline-flex items-center gap-2 text-sm font-bold text-primary transition-colors hover:text-foreground"
      >
        Write this one yourself
        <ArrowRight size={14} weight="bold" />
      </Link>
    </SampleShell>
  );
}

/**
 * One mark's note, under the paragraph it was found in.
 *
 * It carries the correction and, for an error, the lesson that fixes it —
 * the two things a reader can do something with. Everything else the mark
 * knows is in the sentence above it.
 */
function MarkNote({ mark, onClose }: { mark: Mark; onClose: () => void }) {
  const tone = TONE[mark.kind];
  return (
    <div className="mt-4 rounded-xl border border-border bg-card p-4">
      <div className="flex items-start justify-between gap-3">
        <p
          className={cn(
            "inline-flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-[0.08em]",
            tone.text,
          )}
        >
          <span className={cn("h-1.5 w-1.5 rounded-full", tone.dot)} aria-hidden />
          {tone.label}
        </p>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close this note"
          className="-m-1 shrink-0 rounded p-1 text-muted transition-colors hover:text-foreground"
        >
          <X size={13} weight="bold" />
        </button>
      </div>

      <p className="mt-2 text-[13px] leading-relaxed text-muted">{mark.note}</p>

      {mark.fix && (
        <p className="mt-3 border-l-2 border-forest pl-3 text-[15px] leading-snug text-foreground">
          {mark.fix}
        </p>
      )}

      {mark.grammar && (
        <Link
          href={`/grammar/${mark.grammar.id}`}
          className="mt-3 inline-flex items-center gap-1.5 text-xs font-bold text-primary transition-colors hover:text-foreground"
        >
          <BookOpen size={13} weight="bold" />
          {mark.grammar.title}
          <ArrowRight size={12} weight="bold" />
        </Link>
      )}
    </div>
  );
}
