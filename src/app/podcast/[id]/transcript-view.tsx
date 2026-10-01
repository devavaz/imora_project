import { Fragment } from "react";

import type { ListenVocab } from "@/data/bbc/meta";
import { parseTurns, speakerColor, speakerOrder } from "@/data/bbc/transcript";

/** The BBC's "This is a download…" sentence: every episode says it, none teaches it. */
const DOWNLOAD_LINE = /^this is a download from bbc learning english[.,]?\s*(to find out more,? visit our website\.?)?/i;

const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** Wrap any vocabulary phrase occurrences in a highlighted span. */
function highlightVocab(text: string, vocab: ListenVocab[]) {
  if (!vocab.length) return text;
  const re = new RegExp(`\\b(${vocab.map((v) => escapeRe(v.word)).join("|")})\\b`, "gi");
  const parts = text.split(re);
  return parts.map((p, i) =>
    re.test(p) && i % 2 === 1 ? (
      <mark key={i} className="rounded bg-brand-primary/10 text-brand-primary font-medium px-0.5">
        {p}
      </mark>
    ) : (
      <Fragment key={i}>{p}</Fragment>
    ),
  );
}

export function TranscriptView({
  transcript,
  vocab,
}: {
  transcript: string;
  vocab: ListenVocab[];
}) {
  const turns = parseTurns(transcript)
    .map((t) => ({ ...t, text: t.text.replace(DOWNLOAD_LINE, "").trim() }))
    .filter((t) => t.text);
  const order = speakerOrder(turns);

  return (
    <div className="space-y-3">
      {turns.map((t, i) =>
        t.speaker === null ? (
          <p key={i} className="text-xs italic text-muted-foreground leading-relaxed pl-1 border-l-2 border-border">
            {highlightVocab(t.text, vocab)}
          </p>
        ) : (
          <div key={i} className="flex gap-3">
            <span
              className={`shrink-0 h-fit rounded-lg border px-2 py-0.5 text-[11px] font-semibold ${speakerColor(
                t.speaker,
                order,
              )}`}
            >
              {t.speaker}
            </span>
            <p className="text-sm leading-relaxed text-foreground">
              {highlightVocab(t.text, vocab)}
            </p>
          </div>
        )
      )}
    </div>
  );
}
