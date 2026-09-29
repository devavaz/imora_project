"use client";

import { useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  ArrowRight,
  CaretDown,
  Check,
  X,
} from "@phosphor-icons/react";

import { useEssay, type EssayStatus } from "@/lib/admission/essay-store";
import {
  ESSAY_PLACEHOLDER,
  ESSAY_WORDS,
  MAX_ESSAY_LENGTH,
  essayReviewTelegramMessage,
  lengthVerdict,
  wordCount,
  type LengthVerdict,
} from "@/lib/admission/essay";
import { FINAL_CHECKS, GUIDE_PARTS, LETTER_VS_STATEMENT } from "@/lib/admission/essay-guide";
import { telegramChatUrl } from "@/lib/telegram";
import { cn } from "@/lib/utils";

/**
 * The motivation-letter workspace for one application: the draft on the left,
 * the teaching on the right, so a student learns a paragraph and writes it
 * without leaving the page.
 *
 * Ink carries everything except the one primary action. Green is the send
 * button and nothing else — the good example is marked by a tick and by being
 * darker, not by a colour, so the page stays calm while someone is thinking.
 */

const STATUS_LABEL: Record<EssayStatus, string> = {
  idle: "",
  saving: "Saving…",
  saved: "Saved to your account",
  device: "Saved on this device",
};

const VERDICT_LABEL: Record<LengthVerdict, string> = {
  empty: `Most letters run ${ESSAY_WORDS.min}–${ESSAY_WORDS.max} words.`,
  short: "A little short — most letters run",
  good: "Good length —",
  long: "A little long — most letters run",
};

export function EssayWorkspace({
  id,
  university,
  place,
  deadlineLabel,
}: {
  id: string;
  university: string;
  place: string;
  deadlineLabel: string;
}) {
  const { text, status, update, signedIn } = useEssay(id);
  const [copied, setCopied] = useState(false);

  const words = wordCount(text);
  const verdict = lengthVerdict(words);
  const range = `${ESSAY_WORDS.min}–${ESSAY_WORDS.max} words`;

  const reviewUrl = telegramChatUrl(
    undefined,
    essayReviewTelegramMessage({ university, words, deadlineLabel }),
  );

  const copyDraft = () => {
    /* Not awaited: the click has to open Telegram in the same gesture or the
       browser blocks the tab. Copying is near-instant and a refusal is silent
       here — the draft is still on screen to copy by hand. */
    void navigator.clipboard
      ?.writeText(text)
      .then(() => setCopied(true))
      .catch(() => {});
  };

  return (
    <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_400px]">
      {/* ── Draft ─────────────────────────────────────────────────── */}
      <section aria-label="Your letter" className="min-w-0">
        <Link
          href="/admission/applications?tab=letter"
          className="inline-flex items-center gap-1.5 text-[13px] font-medium text-muted-foreground transition-colors hover:text-foreground"
        >
          <ArrowLeft size={14} aria-hidden />
          My Applications
        </Link>

        <h1 className="mt-3 text-2xl font-semibold tracking-tight text-foreground">
          Motivation letter
        </h1>
        <p className="mt-1 text-[13px] text-muted-foreground">
          {university} · {place}
          {deadlineLabel ? ` · deadline ${deadlineLabel}` : ""}
        </p>

        <textarea
          value={text}
          onChange={(e) => update(e.target.value)}
          maxLength={MAX_ESSAY_LENGTH}
          placeholder={ESSAY_PLACEHOLDER}
          aria-label={`Motivation letter for ${university}`}
          spellCheck
          className="mt-5 min-h-[420px] w-full resize-y rounded-2xl border border-border bg-card px-5 py-4 text-[15px] leading-[1.75] text-foreground outline-none transition-colors placeholder:text-muted-foreground/60 focus:border-foreground/40"
        />

        <div className="mt-2 flex flex-wrap items-center justify-between gap-x-4 gap-y-1 text-[12px] text-muted-foreground">
          <span>
            <span className="font-semibold tabular-nums text-foreground/80">{words}</span> words
            {" · "}
            {verdict === "empty"
              ? VERDICT_LABEL.empty
              : verdict === "good"
                ? `${VERDICT_LABEL.good} ${range}.`
                : `${VERDICT_LABEL[verdict]} ${range}.`}
          </span>
          <span aria-live="polite" className="min-h-4">
            {STATUS_LABEL[status]}
          </span>
        </div>

        {!signedIn && (
          <p className="mt-3 rounded-xl border border-border bg-surface/50 px-4 py-3 text-[12.5px] leading-relaxed text-muted-foreground">
            You&apos;re not signed in, so this draft is kept on this device only.{" "}
            <Link href="/login" className="font-semibold text-foreground underline underline-offset-2">
              Sign in
            </Link>{" "}
            to keep it on your account.
          </p>
        )}

        {/* One action. The draft is copied and Telegram opens with a short
            note; the letter itself is too long to travel in the link. */}
        <div className="mt-6 flex flex-wrap items-center gap-4 border-t border-border pt-5">
          <a
            href={reviewUrl}
            target="_blank"
            rel="noopener noreferrer"
            onClick={copyDraft}
            aria-disabled={words === 0}
            className={cn(
              "btn-solid inline-flex items-center gap-2 px-5 text-sm font-bold",
              words === 0 && "pointer-events-none opacity-50",
            )}
          >
            Copy and send to a mentor
            <ArrowRight size={16} aria-hidden />
          </a>
          <p className="max-w-sm text-[12.5px] leading-relaxed text-muted-foreground">
            {copied
              ? "Copied. Paste it into the Telegram chat that just opened."
              : "Your draft is copied and Telegram opens. Paste it in and a mentor reads it."}
          </p>
        </div>
      </section>

      {/* ── Teaching ──────────────────────────────────────────────── */}
      <aside aria-label="How to write it" className="min-w-0 lg:sticky lg:top-6 lg:self-start">
        <h2 className="text-[15px] font-semibold tracking-tight text-foreground">
          How to write it
        </h2>
        <p className="mt-1 text-[12.5px] leading-relaxed text-muted-foreground">
          Four short paragraphs. Open one, read the two examples, then write yours.
        </p>

        <ol className="mt-4 divide-y divide-border/60 border-y border-border/60">
          {GUIDE_PARTS.map((part, i) => (
            <GuideItem key={part.key} index={i + 1} part={part} defaultOpen={i === 0} />
          ))}
        </ol>

        <details className="group mt-5">
          <summary className="flex cursor-pointer list-none items-center justify-between py-1 text-[13.5px] font-semibold text-foreground">
            Before you send it
            <CaretDown size={14} className="transition-transform group-open:rotate-180" aria-hidden />
          </summary>
          <ul className="mt-2 space-y-2.5">
            {FINAL_CHECKS.map((c) => (
              <li key={c} className="flex gap-2.5 text-[12.5px] leading-relaxed text-muted-foreground">
                <Check size={13} className="mt-[3px] shrink-0 text-foreground/60" aria-hidden />
                {c}
              </li>
            ))}
          </ul>
        </details>

        <details className="group mt-3 border-t border-border/60 pt-3">
          <summary className="flex cursor-pointer list-none items-center justify-between py-1 text-[13.5px] font-semibold text-foreground">
            Letter or personal statement?
            <CaretDown size={14} className="transition-transform group-open:rotate-180" aria-hidden />
          </summary>
          <p className="mt-2 text-[12.5px] leading-relaxed text-muted-foreground">
            {LETTER_VS_STATEMENT}
          </p>
        </details>
      </aside>
    </div>
  );
}

function GuideItem({
  index,
  part,
  defaultOpen,
}: {
  index: number;
  part: (typeof GUIDE_PARTS)[number];
  defaultOpen: boolean;
}) {
  return (
    <li>
      <details className="group py-3" open={defaultOpen}>
        <summary className="flex cursor-pointer list-none items-center gap-3">
          <span className="flex size-6 shrink-0 items-center justify-center rounded-full border border-border text-[11px] font-bold tabular-nums text-muted-foreground">
            {index}
          </span>
          <span className="flex-1 text-[13.5px] font-semibold text-foreground">{part.title}</span>
          <CaretDown
            size={14}
            className="shrink-0 text-muted-foreground transition-transform group-open:rotate-180"
            aria-hidden
          />
        </summary>

        <div className="mt-3 space-y-3 pl-9">
          <p className="text-[13px] leading-relaxed text-foreground">{part.job}</p>
          <p className="text-[12.5px] leading-relaxed text-muted-foreground">
            <span className="font-semibold text-foreground/80">Common mistake: </span>
            {part.mistake}
          </p>

          <Example tone="weak" text={part.weak} />
          <Example tone="strong" text={part.strong} />

          <p className="text-[12.5px] leading-relaxed text-muted-foreground">{part.why}</p>
        </div>
      </details>
    </li>
  );
}

function Example({ tone, text }: { tone: "weak" | "strong"; text: string }) {
  const strong = tone === "strong";
  return (
    <figure
      className={cn(
        "rounded-xl border px-3.5 py-3",
        strong ? "border-foreground/25 bg-card" : "border-border/70 bg-surface/40",
      )}
    >
      <figcaption className="mb-1 flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.1em] text-muted-foreground">
        {strong ? <Check size={12} aria-hidden /> : <X size={12} aria-hidden />}
        {strong ? "Stronger" : "Weak"}
      </figcaption>
      <blockquote
        className={cn(
          "text-[13px] leading-relaxed",
          strong ? "text-foreground" : "text-muted-foreground",
        )}
      >
        {text}
      </blockquote>
    </figure>
  );
}
