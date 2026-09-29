"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { ArrowSquareOut, Check, Eye, EyeSlash, Quotes, X } from "@phosphor-icons/react";

import type { Block, LimitRow, Panel } from "@/data/admission/essay/types";
import { useStored } from "@/lib/admission/essay-local";
import { wordCount } from "@/lib/admission/essay";
import { cn } from "@/lib/utils";

/**
 * One component per block type in `data/admission/essay/types.ts`.
 *
 * Ink does the work. Green is the one primary button on a page, so the blocks
 * mark right and wrong with a tick, a cross and weight — never a colour wash —
 * and stay calm while somebody is thinking. Every block that reveals an answer
 * waits until the student has committed to one; nothing here shows the answer
 * first.
 */

const CARD = "rounded-2xl border border-border bg-card";
const LABEL = "text-[11px] font-bold uppercase tracking-[0.12em] text-muted-foreground";
const BTN =
  "inline-flex items-center gap-1.5 rounded-lg border border-border bg-card px-3 py-1.5 text-[12.5px] font-semibold text-foreground transition-colors hover:border-foreground/40 disabled:opacity-40";

/** `**bold**` inside a string. Nothing else — the copy is plain on purpose. */
export function Rich({ text }: { text: string }) {
  return (
    <>
      {text.split("**").map((part, i) =>
        i % 2 === 1 ? (
          <strong key={i} className="font-semibold text-foreground">
            {part}
          </strong>
        ) : (
          <span key={i}>{part}</span>
        ),
      )}
    </>
  );
}

function SourceLink({ url, children }: { url: string; children: ReactNode }) {
  return (
    <a
      href={url}
      target="_blank"
      rel="noopener noreferrer"
      className="inline-flex items-center gap-1 font-medium text-foreground underline decoration-border underline-offset-2 hover:decoration-foreground"
    >
      {children}
      <ArrowSquareOut size={11} aria-hidden />
    </a>
  );
}

export function BlockView({ block }: { block: Block }) {
  switch (block.t) {
    case "p":
      return (
        <p className="max-w-[62ch] text-[15px] leading-[1.75] text-foreground/90">
          <Rich text={block.text} />
        </p>
      );
    case "h":
      return <h2 className="pt-4 text-lg font-semibold tracking-tight text-foreground">{block.text}</h2>;
    case "say":
      return <Say {...block} />;
    case "defs":
      return <Defs items={block.items} />;
    case "limits":
      return <Limits {...block} />;
    case "recall":
      return <Recall {...block} />;
    case "annotated":
      return <Annotated {...block} />;
    case "fix":
      return <Fix {...block} />;
    case "sorter":
      return <Sorter {...block} />;
    case "swap":
      return <Swap {...block} />;
    case "panels":
      return <Panels {...block} />;
    case "readings":
      return <Readings {...block} />;
    case "policies":
      return <Policies {...block} />;
    case "pairs":
      return <Pairs {...block} />;
    case "scratch":
      return <Scratch {...block} />;
    case "checklist":
      return <Checklist {...block} />;
  }
}

/* ── Say: what a source advises, paraphrased, with its page ─────────────── */

function Say({ text, by, url }: { text: string; by: string; url: string }) {
  return (
    <figure className="flex max-w-[62ch] gap-3 border-l-2 border-foreground/25 pl-4">
      <Quotes size={16} className="mt-1 shrink-0 text-muted-foreground" aria-hidden />
      <div>
        <blockquote className="text-[14.5px] leading-relaxed text-foreground/90">
          <Rich text={text} />
        </blockquote>
        <figcaption className="mt-1.5 text-[12px] text-muted-foreground">
          <SourceLink url={url}>{by}</SourceLink>
        </figcaption>
      </div>
    </figure>
  );
}

/* ── Defs ───────────────────────────────────────────────────────────────── */

function Defs({ items }: { items: { term: string; body: string }[] }) {
  return (
    <dl className={cn(CARD, "divide-y divide-border/60")}>
      {items.map((d) => (
        <div key={d.term} className="grid gap-1 px-5 py-3.5 sm:grid-cols-[170px_1fr] sm:gap-5">
          <dt className="text-[13.5px] font-semibold text-foreground">{d.term}</dt>
          <dd className="text-[13.5px] leading-relaxed text-muted-foreground">
            <Rich text={d.body} />
          </dd>
        </div>
      ))}
    </dl>
  );
}

/* ── Limits: real, dated caps, with a live counter ──────────────────────── */

const WORDS_PER_PAGE = 500;

function fits(row: LimitRow, words: number, chars: number): boolean | null {
  if (row.max === undefined) return null;
  if (row.unit === "words") return words <= row.max;
  if (row.unit === "chars") return chars <= row.max;
  return words / WORDS_PER_PAGE <= row.max;
}

function Limits({ title, rows }: { title: string; rows: LimitRow[] }) {
  const [text, setText] = useState("");
  const [kind, setKind] = useState<"all" | "university" | "scholarship">("all");
  const words = wordCount(text);
  const chars = text.length;
  const shown = rows.filter((r) => kind === "all" || r.kind === kind);

  return (
    <div className={cn(CARD, "p-5")}>
      <p className={LABEL}>{title}</p>
      <p className="mt-1.5 max-w-[60ch] text-[13px] leading-relaxed text-muted-foreground">
        Paste your draft and see which of these it would fit. Nothing is saved or sent.
      </p>
      <textarea
        value={text}
        onChange={(e) => setText(e.target.value)}
        rows={3}
        aria-label="Paste a draft to count it"
        placeholder="Paste a paragraph or your whole letter…"
        className="mt-3 w-full resize-y rounded-xl border border-border bg-background px-3.5 py-2.5 text-[13.5px] leading-relaxed outline-none focus:border-foreground/40"
      />
      <p className="mt-1.5 text-[12px] tabular-nums text-muted-foreground">
        <strong className="font-semibold text-foreground/80">{words}</strong> words ·{" "}
        <strong className="font-semibold text-foreground/80">{chars}</strong> characters with spaces · about{" "}
        <strong className="font-semibold text-foreground/80">{(words / WORDS_PER_PAGE).toFixed(1)}</strong> pages
      </p>

      <div className="mt-4 flex gap-1.5" role="tablist" aria-label="Filter">
        {(["all", "university", "scholarship"] as const).map((k) => (
          <button
            key={k}
            type="button"
            role="tab"
            aria-selected={kind === k}
            onClick={() => setKind(k)}
            className={cn(
              "rounded-full border px-3 py-1 text-[12px] font-semibold transition-colors",
              kind === k ? "border-foreground bg-foreground text-background" : "border-border text-muted-foreground hover:text-foreground",
            )}
          >
            {k === "all" ? "All" : k === "university" ? "Universities" : "Scholarships"}
          </button>
        ))}
      </div>

      <ul className="mt-3 divide-y divide-border/60 border-t border-border/60">
        {shown.map((r) => {
          const ok = words > 0 ? fits(r, words, chars) : null;
          return (
            <li key={r.who + r.doc} className="grid gap-x-4 gap-y-1 py-3 sm:grid-cols-[1fr_auto]">
              <div className="min-w-0">
                <p className="text-[13.5px] font-semibold text-foreground">
                  {r.who} <span className="font-normal text-muted-foreground">· {r.doc}</span>
                </p>
                {r.note && (
                  <p className="mt-0.5 text-[12.5px] leading-relaxed text-muted-foreground">
                    <Rich text={r.note} />
                  </p>
                )}
                <p className="mt-0.5 text-[11.5px] text-muted-foreground">
                  {r.year} · <SourceLink url={r.url}>official page</SourceLink>
                </p>
              </div>
              <div className="flex items-start gap-2 sm:justify-end">
                <span className="text-[13px] font-semibold tabular-nums text-foreground">{r.label}</span>
                {ok !== null && (
                  <span
                    className={cn("mt-0.5", ok ? "text-foreground" : "text-muted-foreground")}
                    title={ok ? "Your draft fits" : "Your draft is over"}
                  >
                    {ok ? <Check size={15} weight="bold" aria-label="fits" /> : <X size={15} weight="bold" aria-label="over" />}
                  </span>
                )}
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

/* ── Recall: read for a few seconds, then say what stuck ────────────────── */

function Recall({
  title,
  passage,
  seconds,
  questions,
}: {
  title: string;
  passage: string;
  seconds: number;
  questions: { q: string; options: string[]; answer: number; why: string }[];
}) {
  const [phase, setPhase] = useState<"ready" | "reading" | "quiz">("ready");
  const [left, setLeft] = useState(seconds);
  const [picked, setPicked] = useState<Record<number, number>>({});
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(() => () => {
    if (timer.current) clearInterval(timer.current);
  }, []);

  const start = () => {
    setPhase("reading");
    setLeft(seconds);
    setPicked({});
    let n = seconds;
    timer.current = setInterval(() => {
      n -= 1;
      setLeft(n);
      if (n <= 0) {
        if (timer.current) clearInterval(timer.current);
        setPhase("quiz");
      }
    }, 1000);
  };

  const answered = Object.keys(picked).length;
  const right = questions.filter((q, i) => picked[i] === q.answer).length;

  return (
    <div className={cn(CARD, "p-5")}>
      <p className={LABEL}>{title}</p>

      {phase === "ready" && (
        <div className="mt-3">
          <p className="max-w-[58ch] text-[13.5px] leading-relaxed text-muted-foreground">
            A reader gets through a great many of these. You will see one opening for <strong className="font-semibold text-foreground">{seconds} seconds</strong>, then it
            disappears and you say what you remember.
          </p>
          <button type="button" onClick={start} className={cn(BTN, "mt-4")}>
            <Eye size={14} aria-hidden /> Start reading
          </button>
        </div>
      )}

      {phase === "reading" && (
        <div className="mt-3">
          <p className="text-[15px] leading-[1.75] text-foreground">{passage}</p>
          <p className="mt-3 text-[12px] font-semibold tabular-nums text-muted-foreground" aria-live="off">
            {Math.max(left, 0)}s left
          </p>
        </div>
      )}

      {phase === "quiz" && (
        <div className="mt-3 space-y-5">
          <p className="flex items-center gap-1.5 text-[12.5px] text-muted-foreground">
            <EyeSlash size={14} aria-hidden /> The passage is hidden. What did you take away?
          </p>
          {questions.map((q, qi) => (
            <fieldset key={q.q}>
              <legend className="text-[13.5px] font-semibold text-foreground">{q.q}</legend>
              <div className="mt-2 grid gap-1.5">
                {q.options.map((o, oi) => {
                  const chosen = picked[qi] === oi;
                  const done = picked[qi] !== undefined;
                  const correct = q.answer === oi;
                  return (
                    <button
                      key={o}
                      type="button"
                      disabled={done}
                      onClick={() => setPicked((p) => ({ ...p, [qi]: oi }))}
                      className={cn(
                        "flex items-center justify-between gap-3 rounded-xl border px-3.5 py-2 text-left text-[13px] transition-colors",
                        done && correct ? "border-foreground bg-foreground/[0.04] font-semibold text-foreground" : "border-border text-foreground/85",
                        done && chosen && !correct && "text-muted-foreground line-through",
                        !done && "hover:border-foreground/40",
                      )}
                    >
                      <span>{o}</span>
                      {done && correct && <Check size={14} weight="bold" aria-hidden />}
                    </button>
                  );
                })}
              </div>
              {picked[qi] !== undefined && (
                <p className="mt-2 text-[12.5px] leading-relaxed text-muted-foreground">
                  <Rich text={q.why} />
                </p>
              )}
            </fieldset>
          ))}
          {answered === questions.length && (
            <div className="border-t border-border pt-4">
              <p className="text-[13.5px] font-semibold text-foreground">
                You kept {right} of {questions.length}.
              </p>
              <p className="mt-1 max-w-[58ch] text-[13px] leading-relaxed text-muted-foreground">
                What people keep after a few seconds is the specific: a place, a number, a thing someone did. The
                phrases that sound impressive are the first to go.
              </p>
              <button type="button" onClick={start} className={cn(BTN, "mt-3")}>
                Read it again
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

/* ── Annotated: tappable margin notes ───────────────────────────────────── */

function Annotated({
  title,
  intro,
  segments,
}: {
  title: string;
  intro?: string;
  segments: { text: string; note?: string; kind?: "good" | "weak" }[];
}) {
  const noted = segments.map((s, i) => (s.note ? i : -1)).filter((i) => i >= 0);
  const [open, setOpen] = useState<number[]>([]);
  const all = open.length === noted.length;
  const toggle = (i: number) => setOpen((o) => (o.includes(i) ? o.filter((x) => x !== i) : [...o, i]));

  return (
    <div className={cn(CARD, "p-5")}>
      <div className="flex items-start justify-between gap-3">
        <p className={LABEL}>{title}</p>
        <button type="button" onClick={() => setOpen(all ? [] : noted)} className={BTN}>
          {all ? "Hide notes" : "Show all notes"}
        </button>
      </div>
      {intro && <p className="mt-1.5 max-w-[60ch] text-[13px] leading-relaxed text-muted-foreground">{intro}</p>}

      <p className="mt-4 max-w-[64ch] text-[15px] leading-[1.9] text-foreground">
        {segments.map((s, i) =>
          s.note ? (
            <button
              key={i}
              type="button"
              onClick={() => toggle(i)}
              aria-expanded={open.includes(i)}
              className={cn(
                "rounded px-0.5 text-left underline decoration-2 underline-offset-4 transition-colors",
                s.kind === "weak" ? "decoration-muted-foreground/50 decoration-dashed" : "decoration-foreground/50",
                open.includes(i) && "bg-foreground/[0.07]",
              )}
            >
              {s.text}
              <sup className="ml-0.5 text-[10px] font-bold text-muted-foreground">{noted.indexOf(i) + 1}</sup>
            </button>
          ) : (
            <span key={i}>{s.text}</span>
          ),
        )}
      </p>

      <ol className="mt-4 space-y-2">
        {noted
          .filter((i) => open.includes(i))
          .map((i) => (
            <li key={i} className="flex gap-3 rounded-xl bg-surface/60 px-3.5 py-2.5 text-[13px] leading-relaxed text-foreground/85">
              <span className="mt-px flex size-5 shrink-0 items-center justify-center rounded-full border border-border text-[10px] font-bold tabular-nums">
                {noted.indexOf(i) + 1}
              </span>
              <span>
                <Rich text={segments[i].note as string} />
              </span>
            </li>
          ))}
      </ol>
      {open.length === 0 && <p className="mt-3 text-[12px] text-muted-foreground">Tap an underlined phrase.</p>}
    </div>
  );
}

/* ── Fix: rewrite it, then compare ──────────────────────────────────────── */

function Fix({
  title,
  id,
  weak,
  task,
  better,
  principle,
  by,
}: {
  title: string;
  id: string;
  weak: string;
  task: string;
  better: string;
  principle: string;
  by?: { name: string; url: string };
}) {
  const [mine, setMine] = useStored(`fix.${id}`);
  const [shown, setShown] = useState(false);
  const ready = wordCount(mine) >= 6;

  return (
    <div className={cn(CARD, "p-5")}>
      <p className={LABEL}>{title}</p>
      <blockquote className="mt-3 rounded-xl border border-border/70 bg-surface/50 px-4 py-3 text-[14px] leading-relaxed text-muted-foreground">
        {weak}
      </blockquote>
      <p className="mt-3 text-[13.5px] font-semibold text-foreground">
        <Rich text={task} />
      </p>
      <textarea
        value={mine}
        onChange={(e) => setMine(e.target.value)}
        rows={4}
        aria-label={title}
        placeholder="Rewrite it here…"
        className="mt-2 w-full resize-y rounded-xl border border-border bg-background px-3.5 py-2.5 text-[14px] leading-relaxed outline-none focus:border-foreground/40"
      />
      <div className="mt-2 flex items-center justify-between gap-3">
        <span className="text-[12px] text-muted-foreground">Saved on this device.</span>
        <button type="button" disabled={!ready} onClick={() => setShown((v) => !v)} className={BTN}>
          {shown ? "Hide the stronger version" : "Compare with a stronger version"}
        </button>
      </div>
      {!ready && <p className="mt-1 text-[12px] text-muted-foreground">Write your own first — the comparison opens after.</p>}

      {shown && (
        <div className="mt-4 space-y-3 border-t border-border pt-4">
          <blockquote className="rounded-xl border border-foreground/25 bg-card px-4 py-3 text-[14px] leading-relaxed text-foreground">
            <Rich text={better} />
          </blockquote>
          <p className="text-[13px] leading-relaxed text-muted-foreground">
            <Rich text={principle} />
            {by && (
              <>
                {" "}
                <SourceLink url={by.url}>{by.name}</SourceLink>
              </>
            )}
          </p>
        </div>
      )}
    </div>
  );
}

/* ── Sorter: choose what stays ──────────────────────────────────────────── */

function Sorter({
  title,
  intro,
  items,
}: {
  title: string;
  intro: string;
  items: { text: string; keep: boolean; why: string }[];
}) {
  const need = items.filter((i) => i.keep).length;
  const [sel, setSel] = useState<number[]>([]);
  const [checked, setChecked] = useState(false);
  const toggle = (i: number) =>
    setSel((s) => (s.includes(i) ? s.filter((x) => x !== i) : s.length < need ? [...s, i] : s));
  const hits = sel.filter((i) => items[i].keep).length;

  return (
    <div className={cn(CARD, "p-5")}>
      <p className={LABEL}>{title}</p>
      <p className="mt-1.5 max-w-[60ch] text-[13px] leading-relaxed text-muted-foreground">{intro}</p>
      <p className="mt-2 text-[12.5px] font-semibold text-foreground">
        Pick {need}. <span className="font-normal tabular-nums text-muted-foreground">{sel.length} of {need} chosen</span>
      </p>

      <ul className="mt-3 space-y-1.5">
        {items.map((it, i) => {
          const on = sel.includes(i);
          return (
            <li key={it.text}>
              <button
                type="button"
                disabled={checked}
                onClick={() => toggle(i)}
                aria-pressed={on}
                className={cn(
                  "flex w-full items-start gap-3 rounded-xl border px-3.5 py-2.5 text-left transition-colors",
                  on ? "border-foreground bg-foreground/[0.04]" : "border-border hover:border-foreground/40",
                )}
              >
                <span
                  className={cn(
                    "mt-0.5 flex size-[18px] shrink-0 items-center justify-center rounded border",
                    on ? "border-foreground bg-foreground text-background" : "border-border",
                  )}
                  aria-hidden
                >
                  {on && <Check size={11} weight="bold" />}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-[13.5px] leading-snug text-foreground">{it.text}</span>
                  {checked && (
                    <span className="mt-1.5 block text-[12.5px] leading-relaxed text-muted-foreground">
                      <strong className="font-semibold text-foreground">{it.keep ? "Keep. " : "Cut. "}</strong>
                      <Rich text={it.why} />
                    </span>
                  )}
                </span>
              </button>
            </li>
          );
        })}
      </ul>

      <div className="mt-4 flex flex-wrap items-center gap-3">
        <button type="button" disabled={sel.length !== need || checked} onClick={() => setChecked(true)} className={BTN}>
          Check my three
        </button>
        {checked && (
          <>
            <span className="text-[13px] font-semibold text-foreground">
              {hits} of {need} match.
            </span>
            <button
              type="button"
              onClick={() => {
                setSel([]);
                setChecked(false);
              }}
              className="text-[12.5px] font-medium text-muted-foreground underline underline-offset-2 hover:text-foreground"
            >
              Try again
            </button>
          </>
        )}
      </div>
    </div>
  );
}

/* ── Swap test ──────────────────────────────────────────────────────────── */

function Swap({
  title,
  intro,
  items,
}: {
  title: string;
  intro: string;
  items: { text: string; generic: boolean; why: string }[];
}) {
  const [ans, setAns] = useState<Record<number, boolean>>({});
  const done = Object.keys(ans).length === items.length;
  const right = items.filter((it, i) => ans[i] === it.generic).length;

  return (
    <div className={cn(CARD, "p-5")}>
      <p className={LABEL}>{title}</p>
      <p className="mt-1.5 max-w-[60ch] text-[13px] leading-relaxed text-muted-foreground">{intro}</p>

      <ul className="mt-4 space-y-4">
        {items.map((it, i) => {
          const a = ans[i];
          const answered = a !== undefined;
          return (
            <li key={it.text}>
              <p className="text-[14px] leading-relaxed text-foreground">“{it.text}”</p>
              <div className="mt-2 flex flex-wrap gap-2">
                {[
                  { label: "Fits any university", value: true },
                  { label: "Only this one", value: false },
                ].map((o) => (
                  <button
                    key={o.label}
                    type="button"
                    disabled={answered}
                    onClick={() => setAns((p) => ({ ...p, [i]: o.value }))}
                    className={cn(
                      BTN,
                      answered && a === o.value && "border-foreground bg-foreground/[0.04]",
                      answered && a !== o.value && "opacity-40",
                    )}
                  >
                    {o.label}
                  </button>
                ))}
              </div>
              {answered && (
                <p className="mt-2 text-[12.5px] leading-relaxed text-muted-foreground">
                  <strong className="font-semibold text-foreground">
                    {a === it.generic ? "Right. " : "Not quite. "}
                  </strong>
                  <Rich text={it.why} />
                </p>
              )}
            </li>
          );
        })}
      </ul>
      {done && (
        <p className="mt-4 border-t border-border pt-3 text-[13px] font-semibold text-foreground">
          {right} of {items.length} right.
        </p>
      )}
    </div>
  );
}

/* ── Panels: scholarship cards with a filter ────────────────────────────── */

function Panels({ title, items }: { title: string; items: Panel[] }) {
  const [picked, setPicked] = useState<string[]>([]);
  const shown = picked.length ? items.filter((p) => picked.includes(p.id)) : items;
  const toggle = (id: string) => setPicked((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]));

  return (
    <div>
      <p className={LABEL}>{title}</p>
      <p className="mt-1.5 text-[13px] text-muted-foreground">Tap the ones you are applying to. Leave all off to see everything.</p>
      <div className="mt-3 flex flex-wrap gap-1.5">
        {items.map((p) => (
          <button
            key={p.id}
            type="button"
            aria-pressed={picked.includes(p.id)}
            onClick={() => toggle(p.id)}
            className={cn(
              "rounded-full border px-3 py-1 text-[12px] font-semibold transition-colors",
              picked.includes(p.id)
                ? "border-foreground bg-foreground text-background"
                : "border-border text-muted-foreground hover:text-foreground",
            )}
          >
            {p.name}
          </button>
        ))}
      </div>
      <div className="mt-4 grid gap-3 md:grid-cols-2">
        {shown.map((p) => (
          <article key={p.id} className={cn(CARD, "flex flex-col p-5")}>
            <div className="flex items-baseline justify-between gap-3">
              <h3 className="text-[15px] font-semibold text-foreground">{p.name}</h3>
              <span className="shrink-0 text-[11.5px] text-muted-foreground">{p.where}</span>
            </div>
            <p className="mt-2 text-[13px] font-semibold text-foreground">
              <Rich text={p.limit} />
            </p>
            <p className={cn(LABEL, "mt-3")}>It looks for</p>
            <ul className="mt-1.5 space-y-1.5">
              {p.looksFor.map((l) => (
                <li key={l} className="flex gap-2 text-[13px] leading-relaxed text-foreground/85">
                  <Check size={12} weight="bold" className="mt-[5px] shrink-0 text-muted-foreground" aria-hidden />
                  <span>
                    <Rich text={l} />
                  </span>
                </li>
              ))}
            </ul>
            <p className={cn(LABEL, "mt-3")}>Watch out</p>
            <p className="mt-1 text-[13px] leading-relaxed text-muted-foreground">
              <Rich text={p.watchOut} />
            </p>
            <p className="mt-auto pt-4 text-[11.5px] text-muted-foreground">
              {p.year} · <SourceLink url={p.url}>official page</SourceLink>
              {p.also && (
                <>
                  {" · "}
                  <SourceLink url={p.also.url}>{p.also.label}</SourceLink>
                </>
              )}
            </p>
          </article>
        ))}
      </div>
    </div>
  );
}

/* ── Readings: real samples, linked and never copied ────────────────────── */

function Readings({
  title,
  items,
}: {
  title: string;
  items: { title: string; publisher: string; url: string; shows: string; lookFor: string[] }[];
}) {
  return (
    <div>
      <p className={LABEL}>{title}</p>
      <ul className="mt-3 grid gap-3 md:grid-cols-2">
        {items.map((r) => (
          <li key={r.url} className={cn(CARD, "flex flex-col p-5")}>
            <p className="text-[11.5px] text-muted-foreground">{r.publisher}</p>
            <h3 className="mt-0.5 text-[14px] font-semibold leading-snug text-foreground">{r.title}</h3>
            <p className="mt-1.5 text-[12.5px] leading-relaxed text-muted-foreground">
              <Rich text={r.shows} />
            </p>
            <p className={cn(LABEL, "mt-3")}>As you read, find</p>
            <ul className="mt-1.5 space-y-1">
              {r.lookFor.map((l) => (
                <li key={l} className="text-[13px] leading-relaxed text-foreground/85">
                  — <Rich text={l} />
                </li>
              ))}
            </ul>
            <p className="mt-auto pt-4 text-[12.5px]">
              <SourceLink url={r.url}>Open the sample</SourceLink>
            </p>
          </li>
        ))}
      </ul>
    </div>
  );
}

/* ── Policies ───────────────────────────────────────────────────────────── */

function Policies({ title, items }: { title: string; items: { who: string; rule: string; year: string; url: string }[] }) {
  return (
    <div className={cn(CARD, "p-5")}>
      <p className={LABEL}>{title}</p>
      <ul className="mt-3 divide-y divide-border/60">
        {items.map((p) => (
          <li key={p.who} className="grid gap-1 py-3 sm:grid-cols-[130px_1fr] sm:gap-5">
            <p className="text-[13.5px] font-semibold text-foreground">{p.who}</p>
            <div>
              <p className="text-[13px] leading-relaxed text-foreground/85">
                <Rich text={p.rule} />
              </p>
              <p className="mt-1 text-[11.5px] text-muted-foreground">
                {p.year} · <SourceLink url={p.url}>official page</SourceLink>
              </p>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}

/* ── Pairs: what you write / what a foreign reader needs ────────────────── */

function Pairs({ title, left, right, items }: { title: string; left: string; right: string; items: [string, string][] }) {
  return (
    <div className={cn(CARD, "overflow-hidden")}>
      <p className={cn(LABEL, "px-5 pt-5")}>{title}</p>
      <div className="mt-3 grid grid-cols-2 border-y border-border/60 bg-surface/50 px-5 py-2 text-[11.5px] font-semibold text-muted-foreground">
        <span>{left}</span>
        <span>{right}</span>
      </div>
      <ul className="divide-y divide-border/60">
        {items.map(([a, b]) => (
          <li key={a} className="grid grid-cols-2 gap-4 px-5 py-3 text-[13px] leading-relaxed">
            <span className="text-muted-foreground">
              <Rich text={a} />
            </span>
            <span className="text-foreground">
              <Rich text={b} />
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/* ── Scratch and checklist: kept on the device ──────────────────────────── */

function Scratch({ id, title, prompt, rows = 6 }: { id: string; title: string; prompt: string; rows?: number }) {
  const [text, setText] = useStored(`scratch.${id}`);
  const words = wordCount(text);
  return (
    <div className={cn(CARD, "p-5")}>
      <p className={LABEL}>Your turn · {title}</p>
      <p className="mt-2 max-w-[60ch] text-[14px] leading-relaxed text-foreground">
        <Rich text={prompt} />
      </p>
      <textarea
        value={text}
        onChange={(e) => setText(e.target.value)}
        rows={rows}
        aria-label={title}
        className="mt-3 w-full resize-y rounded-xl border border-border bg-background px-3.5 py-3 text-[14.5px] leading-[1.7] outline-none focus:border-foreground/40"
      />
      <p className="mt-1.5 text-[12px] tabular-nums text-muted-foreground">
        {words} words · saved on this device
      </p>
    </div>
  );
}

function Checklist({ id, title, items }: { id: string; title: string; items: string[] }) {
  const [raw, setRaw] = useStored(`check.${id}`);
  const done = new Set(raw ? raw.split(",").map(Number) : []);
  const toggle = (i: number) => {
    const next = new Set(done);
    if (next.has(i)) next.delete(i);
    else next.add(i);
    setRaw([...next].sort((a, b) => a - b).join(","));
  };
  return (
    <div className={cn(CARD, "p-5")}>
      <div className="flex items-baseline justify-between">
        <p className={LABEL}>{title}</p>
        <span className="text-[12px] tabular-nums text-muted-foreground">
          {done.size} of {items.length}
        </span>
      </div>
      <ul className="mt-3 space-y-1">
        {items.map((it, i) => {
          const on = done.has(i);
          return (
            <li key={it}>
              <button
                type="button"
                onClick={() => toggle(i)}
                aria-pressed={on}
                className="flex w-full items-start gap-3 rounded-lg px-1.5 py-2 text-left transition-colors hover:bg-secondary/50"
              >
                <span
                  className={cn(
                    "mt-0.5 flex size-[18px] shrink-0 items-center justify-center rounded border",
                    on ? "border-foreground bg-foreground text-background" : "border-border",
                  )}
                  aria-hidden
                >
                  {on && <Check size={11} weight="bold" />}
                </span>
                <span className={cn("text-[13.5px] leading-relaxed", on ? "text-muted-foreground line-through" : "text-foreground")}>
                  <Rich text={it} />
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
