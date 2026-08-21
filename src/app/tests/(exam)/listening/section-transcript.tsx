"use client";

import { TranscriptView } from "@/app/podcast/[id]/transcript-view";
import { parseTurns } from "@/data/bbc/transcript";

/**
 * Review transcript for one listening section. Shared by the full listening
 * exam and listening drills so both render review copy identically.
 * - Multi-speaker (Sections 1–3 conversations) → speaker chips via TranscriptView.
 * - Monologue (Section 4 lecture, one/no speaker) → readable body paragraphs,
 *   since chip/narration styling renders a whole lecture as tiny italic text.
 */
export function SectionTranscript({ text }: { text: string }) {
  const turns = parseTurns(text);
  const speakers = new Set(
    turns.map((t) => t.speaker).filter((s): s is string => !!s),
  );

  if (speakers.size >= 2) {
    return <TranscriptView transcript={text} vocab={[]} />;
  }

  // Monologue: split into readable paragraphs (blank lines → single newlines →
  // sentence groups for one unbroken wall of text) and strip any lone label.
  const stripLabel = (s: string) =>
    s.replace(/^[A-Z][A-Za-z .'-]{0,30}:\s*/, "").trim();

  let blocks = text
    .split(/\n\s*\n/)
    .map((p) => p.trim())
    .filter(Boolean);
  if (blocks.length <= 1) {
    blocks = text
      .split(/\n/)
      .map((p) => p.trim())
      .filter(Boolean);
  }
  if (blocks.length <= 1) {
    // One long line — chunk into ~3-sentence paragraphs.
    const sentences = text.match(/[^.!?]+[.!?]+(?:\s|$)/g) ?? [text];
    blocks = [];
    for (let i = 0; i < sentences.length; i += 3) {
      blocks.push(sentences.slice(i, i + 3).join(" ").trim());
    }
  }

  return (
    <div className="space-y-3 text-[15px] leading-[1.85] text-slate-800">
      {blocks.map((p, i) => (
        <p key={i}>{i === 0 ? stripLabel(p) : p}</p>
      ))}
    </div>
  );
}
