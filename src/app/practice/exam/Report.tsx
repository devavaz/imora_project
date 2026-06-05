"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import {
  CheckCircle,
  XCircle,
  MinusCircle,
  Flag,
  CaretDown,
  ArrowClockwise,
  House,
  TrendUp,
} from "@phosphor-icons/react";
import MathText from "@/components/math/MathText";
import { gridInMatches } from "../questions/data";
import {
  type ExamQuestion,
  type ExamBank,
  type SectionKey,
  rawToBand,
  overallBand,
  formatBand,
  splitRW,
} from "./types";

type Filter = "all" | "incorrect" | "flagged";

interface Routes {
  rw?: "upper" | "lower";
  math?: "upper" | "lower";
}

interface ReviewItem {
  q: ExamQuestion;
  moduleLabel: string;
  number: number;
  your: string;
  status: "correct" | "incorrect" | "skipped";
}

function isCorrect(q: ExamQuestion, ans: string): boolean {
  if (ans == null || ans === "") return false;
  return q.type === "grid-in" ? gridInMatches(ans, q.correct, q.acceptedAnswers) : ans === q.correct;
}

export default function Report({
  bank,
  answers,
  flagged,
  routes,
  onRetake,
}: {
  bank: ExamBank;
  answers: Record<number, string>;
  flagged: Set<number>;
  routes: Routes;
  onRetake: () => void;
}) {
  const [filter, setFilter] = useState<Filter>("all");

  const modules: { key: string; label: string; section: SectionKey; qs: ExamQuestion[] }[] = useMemo(
    () => [
      { key: "rw1", label: "Listening · Part 1", section: "rw", qs: bank.rw[1] },
      { key: "rw2", label: "Listening · Part 2", section: "rw", qs: bank.rw[2] },
      { key: "m1", label: "Reading · Part 1", section: "math", qs: bank.math[1] },
      { key: "m2", label: "Reading · Part 2", section: "math", qs: bank.math[2] },
    ],
    [bank]
  );

  const items: ReviewItem[] = useMemo(() => {
    const out: ReviewItem[] = [];
    for (const m of modules) {
      m.qs.forEach((q, i) => {
        const your = answers[q.id] ?? "";
        const status: ReviewItem["status"] =
          your === "" ? "skipped" : isCorrect(q, your) ? "correct" : "incorrect";
        out.push({ q, moduleLabel: m.label, number: i + 1, your, status });
      });
    }
    return out;
  }, [modules, answers]);

  const rwQs = [...bank.rw[1], ...bank.rw[2]];
  const mathQs = [...bank.math[1], ...bank.math[2]];
  const rwCorrect = rwQs.filter((q) => isCorrect(q, answers[q.id] ?? "")).length;
  const mathCorrect = mathQs.filter((q) => isCorrect(q, answers[q.id] ?? "")).length;
  // Listening (rw) and Reading (math) bands from raw correct counts.
  const listeningBand = rawToBand(rwCorrect, rwQs.length);
  const readingBand = rawToBand(mathCorrect, mathQs.length);
  // Overall band averages the two measured sections here. Writing & Speaking
  // are rubric-scored elsewhere and not part of this objective exam shell.
  const overall = overallBand([listeningBand, readingBand]);

  const filtered = items.filter((it) =>
    filter === "all" ? true : filter === "flagged" ? flagged.has(it.q.id) : it.status === "incorrect"
  );

  return (
    <div className="exam-hall-bg flex-1 overflow-y-auto">
      <div className="mx-auto w-full max-w-[840px] px-6 py-12 max-md:px-4 max-md:py-7">
        {/* ── Score certificate ── */}
        <div className="hall-rise relative overflow-hidden rounded-lg border border-rule-strong bg-paper px-8 py-10 text-center shadow-[0_18px_50px_-22px_rgba(30,27,22,0.35)] max-md:px-5 max-md:py-7">
          {/* gold corner flourishes */}
          <span className="pointer-events-none absolute left-4 top-4 h-6 w-6 border-l border-t border-gold/40" />
          <span className="pointer-events-none absolute right-4 top-4 h-6 w-6 border-r border-t border-gold/40" />
          <span className="pointer-events-none absolute bottom-4 left-4 h-6 w-6 border-b border-l border-gold/40" />
          <span className="pointer-events-none absolute bottom-4 right-4 h-6 w-6 border-b border-r border-gold/40" />

          <p className="text-[10px] font-bold uppercase tracking-[0.3em] text-ink-faint">
            Certificate of Performance
          </p>
          <div className="mx-auto mt-3 flex max-w-[220px] items-center gap-3">
            <span className="h-px flex-1 bg-rule-strong" />
            <span className="font-display text-[12px] italic text-gold">Estimated Band</span>
            <span className="h-px flex-1 bg-rule-strong" />
          </div>

          <p className="stamp-in mt-3 font-display text-[88px] font-light leading-none tracking-[-0.02em] text-ink tabular-nums max-md:text-[64px]">
            {formatBand(overall)}
          </p>
          <p className="text-[12px] font-medium tracking-wide text-ink-faint">overall band (0–9)</p>

          <div className="mx-auto mt-7 grid max-w-[460px] grid-cols-2 gap-px overflow-hidden rounded-md bg-rule-strong ring-1 ring-rule-strong">
            <ScoreCard numeral="I" label="Listening" band={listeningBand} correct={rwCorrect} total={rwQs.length} />
            <ScoreCard numeral="II" label="Reading" band={readingBand} correct={mathCorrect} total={mathQs.length} />
          </div>

          <p className="mt-5 font-reading text-[12.5px] italic leading-relaxed text-ink-faint">
            Bands are an approximation of the official IELTS conversion — directional, not official. Writing &amp;
            Speaking are rubric-scored separately and not included in this overall.
          </p>
        </div>

        {/* ── Adaptive routing ── */}
        {(routes.rw || routes.math) && (
          <div className="hall-rise-1 mt-4 flex items-start gap-3 rounded-lg border border-rule bg-paper p-4">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-navy/20 bg-navy/[0.06] text-navy">
              <TrendUp size={15} weight="duotone" />
            </div>
            <div className="text-left">
              <p className="font-display text-[14px] text-ink">Adaptive routing</p>
              <p className="mt-1 text-[12.5px] leading-relaxed text-ink-soft">
                {routes.rw && (
                  <>
                    Listening Part 2: <RouteTag r={routes.rw} />{" "}
                  </>
                )}
                {routes.math && (
                  <>
                    · Reading Part 2: <RouteTag r={routes.math} />
                  </>
                )}
                <span className="mt-1 block font-reading text-[12px] italic text-ink-faint">
                  Routed on Part 1 performance. (This bank ships one Part 2 form, so the decision is
                  recorded but not yet served as a distinct form.)
                </span>
              </p>
            </div>
          </div>
        )}

        {/* ── Per-module raw ── */}
        <div className="hall-rise-1 mt-4 grid grid-cols-4 gap-px overflow-hidden rounded-lg bg-rule ring-1 ring-rule max-md:grid-cols-2">
          {modules.map((m) => {
            const c = m.qs.filter((q) => isCorrect(q, answers[q.id] ?? "")).length;
            return (
              <div key={m.key} className="bg-paper px-4 py-4 text-center">
                <p className="text-[9px] font-bold uppercase tracking-[0.14em] text-ink-faint">{m.label}</p>
                <p className="mt-1.5 font-display text-[22px] text-ink tabular-nums">
                  {c}
                  <span className="text-[13px] text-ink-faint">/{m.qs.length}</span>
                </p>
              </div>
            );
          })}
        </div>

        {/* ── Review ── */}
        <div className="hall-rise-2 mt-10 flex items-center justify-between">
          <h2 className="font-display text-[26px] font-light text-ink">Question Review</h2>
          <div className="flex items-center gap-0.5 rounded-md border border-rule-strong bg-paper p-0.5">
            {(["all", "incorrect", "flagged"] as Filter[]).map((f) => (
              <button
                key={f}
                onClick={() => setFilter(f)}
                className={`rounded-[5px] px-3 py-1 text-[11px] font-medium capitalize tracking-wide transition-colors ${
                  filter === f ? "bg-navy text-paper" : "text-ink-soft hover:text-ink"
                }`}
              >
                {f}
              </button>
            ))}
          </div>
        </div>

        <div className="mt-4 flex flex-col gap-2">
          {filtered.length === 0 ? (
            <div className="rounded-lg border border-dashed border-rule-strong bg-paper py-12 text-center font-display text-[15px] italic text-ink-faint">
              Nothing to show here.
            </div>
          ) : (
            filtered.map((it) => <ReviewRow key={it.q.id} item={it} flagged={flagged.has(it.q.id)} />)
          )}
        </div>

        {/* ── Actions ── */}
        <div className="hall-rise-3 mt-10 flex items-center justify-center gap-3">
          <Link
            href="/practice/tests"
            className="flex h-11 items-center gap-1.5 rounded-md border border-rule-strong bg-paper px-5 text-[12.5px] font-medium tracking-wide text-ink transition-colors hover:bg-paper-2"
          >
            <House size={15} weight="duotone" /> All tests
          </Link>
          <button
            onClick={onRetake}
            className="group flex h-11 items-center gap-2 rounded-md bg-navy px-6 font-display text-[14px] tracking-wide text-paper transition-colors hover:bg-navy-hover"
          >
            <ArrowClockwise size={15} weight="bold" className="text-gold/80 transition-transform group-hover:-rotate-180" />
            Retake Examination
          </button>
        </div>
      </div>
    </div>
  );
}

function RouteTag({ r }: { r: "upper" | "lower" }) {
  return (
    <span
      className={`rounded px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide ${
        r === "upper" ? "bg-forest/12 text-forest" : "bg-paper-2 text-ink-soft ring-1 ring-rule-strong"
      }`}
    >
      {r === "upper" ? "Harder form" : "Standard form"}
    </span>
  );
}

function ScoreCard({
  numeral,
  label,
  band,
  correct,
  total,
}: {
  numeral: string;
  label: string;
  band: number;
  correct: number;
  total: number;
}) {
  return (
    <div className="bg-paper px-5 py-4 text-left">
      <div className="flex items-baseline gap-1.5">
        <span className="font-display text-[13px] italic text-gold">{numeral}.</span>
        <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-ink-faint">{label}</p>
      </div>
      <p className="mt-1 font-display text-[34px] font-light leading-none text-ink tabular-nums">
        {formatBand(band)}
      </p>
      <p className="mt-1.5 text-[11.5px] font-medium text-ink-soft">
        {correct}/{total} correct
      </p>
    </div>
  );
}

function ReviewRow({ item, flagged }: { item: ReviewItem; flagged: boolean }) {
  const [open, setOpen] = useState(false);
  const { q, status, your, moduleLabel, number } = item;
  const isMath = q.topic === "Math";
  const { prompt } = isMath ? { prompt: q.question } : splitRW(q.question);

  const StatusIcon =
    status === "correct" ? CheckCircle : status === "incorrect" ? XCircle : MinusCircle;
  const statusColor =
    status === "correct" ? "text-forest" : status === "incorrect" ? "text-claret" : "text-ink-faint";
  const accentBar =
    status === "correct" ? "bg-forest" : status === "incorrect" ? "bg-claret" : "bg-rule-strong";

  return (
    <div className="relative overflow-hidden rounded-lg border border-rule-strong bg-paper">
      <span className={`absolute left-0 top-0 h-full w-[3px] ${accentBar}`} />
      <button onClick={() => setOpen((v) => !v)} className="flex w-full items-center gap-3 px-4 py-3.5 pl-5 text-left">
        <StatusIcon size={18} weight="fill" className={`shrink-0 ${statusColor}`} />
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <span className="text-[9.5px] font-bold uppercase tracking-[0.14em] text-ink-faint">
              {moduleLabel} · Q{number}
            </span>
            {flagged && <Flag size={11} weight="fill" className="text-gold" />}
          </div>
          <p className={`mt-0.5 line-clamp-1 text-[14px] text-ink/85 ${isMath ? "" : "font-reading"}`}>
            {isMath ? <MathText>{prompt}</MathText> : prompt}
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <span className="font-display text-[13px] text-ink-soft tabular-nums">
            {your === "" ? "—" : your}
            <span className="mx-1 text-rule-strong">→</span>
            <span className="text-ink">{q.correct}</span>
          </span>
          <CaretDown size={13} weight="bold" className={`text-ink-faint transition-transform ${open ? "rotate-180" : ""}`} />
        </div>
      </button>

      {open && (
        <div className="border-t border-rule px-5 py-5">
          <p className={`mb-4 text-[16px] leading-[1.6] text-ink ${isMath ? "" : "font-reading"}`}>
            {isMath ? <MathText>{q.question}</MathText> : q.question}
          </p>
          {!isMath && q.choices.length > 0 && (
            <div className="mb-4 flex flex-col gap-1.5">
              {q.choices.map((c) => {
                const correct = c.label === q.correct;
                const chosen = c.label === your;
                return (
                  <div
                    key={c.label}
                    className={`flex items-center gap-2.5 rounded-md border px-3 py-2 font-reading text-[15px] ${
                      correct
                        ? "border-forest/40 bg-forest/[0.05] text-ink"
                        : chosen
                          ? "border-claret/40 bg-claret/[0.05] text-ink"
                          : "border-rule text-ink/70"
                    }`}
                  >
                    <span className="font-sans font-bold not-italic">{c.label}</span>
                    <span className="flex-1">{c.text}</span>
                    {correct && <span className="text-[10px] font-bold uppercase tracking-wide text-forest">Correct</span>}
                    {chosen && !correct && (
                      <span className="text-[10px] font-bold uppercase tracking-wide text-claret">Your answer</span>
                    )}
                  </div>
                );
              })}
            </div>
          )}
          <div className="rounded-md border border-rule bg-paper-2/50 px-4 py-3">
            <p className="mb-1 text-[10px] font-bold uppercase tracking-[0.18em] text-gold">Explanation</p>
            <p className={`text-[14.5px] leading-[1.65] text-ink-soft ${isMath ? "" : "font-reading"}`}>
              {isMath ? <MathText>{q.explanation}</MathText> : q.explanation}
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
