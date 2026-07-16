/**
 * Map Cambridge speaking parts → gym CueCard shape.
 * Pure — no I/O.
 */

import type { SpeakingPart } from "@/data/cambridge/types";
import type { CueCard } from "./cues";

/** Turn a Part 2 cueCard string into bullet lines for the UI. */
export function bulletsFromCueCard(topic: string, cueCard?: string | null): string[] {
  if (!cueCard?.trim()) return [];

  let text = cueCard.trim();
  // Drop a leading repeat of the topic / "Describe…"
  if (topic && text.toLowerCase().startsWith(topic.toLowerCase().slice(0, 24))) {
    text = text.slice(topic.length).trim();
  }
  text = text.replace(/^describe[^\n]*\n+/i, "");

  const say = text.search(/you should say[:\s]*/i);
  if (say >= 0) {
    text = text.slice(say).replace(/you should say[:\s]*/i, "");
  }

  const lines = text
    .split(/\n+/)
    .map((l) =>
      l
        .replace(/^[-•*]\s*/, "")
        .replace(/^\d+[.)]\s*/, "")
        .replace(/^and\s+/i, "")
        .trim(),
    )
    .filter((l) => l.length > 2)
    .filter((l) => !/^describe\b/i.test(l))
    .filter((l) => !/^you should say/i.test(l));

  // Dedupe while preserving order
  const seen = new Set<string>();
  const out: string[] = [];
  for (const l of lines) {
    const k = l.toLowerCase();
    if (seen.has(k)) continue;
    seen.add(k);
    out.push(l);
    if (out.length >= 6) break;
  }
  return out;
}

export function part2ToCueCard(
  part: Pick<SpeakingPart, "topic" | "cueCard" | "questions">,
  meta: { bookId: string; testNumber: number; bookTitle?: string },
): CueCard | null {
  const topic = (part.topic ?? "").trim();
  const cueCard = part.cueCard?.trim();
  if (topic.length < 8 && !cueCard) return null;

  // Prefer explicit cue body; some books put the full prompt only in topic.
  let finalTopic = topic;
  if (!finalTopic && cueCard) {
    finalTopic = cueCard.split("\n")[0]?.trim() || "Part 2 cue card";
  }
  // If topic is short label ("Sleep") and cue starts with Describe, use Describe line.
  if (finalTopic.length < 20 && cueCard && /^describe\b/i.test(cueCard)) {
    finalTopic = cueCard.split("\n")[0]!.trim();
  }

  let bullets = bulletsFromCueCard(finalTopic, cueCard);
  if (bullets.length === 0 && Array.isArray(part.questions) && part.questions.length) {
    bullets = part.questions.map((q) => String(q).trim()).filter(Boolean).slice(0, 6);
  }
  if (bullets.length === 0 && cueCard && cueCard.includes("\n")) {
    bullets = cueCard
      .split("\n")
      .slice(1)
      .map((l) => l.trim())
      .filter(Boolean)
      .slice(0, 6);
  }
  if (bullets.length === 0) {
    // Still usable — UI shows topic only
    bullets = ["what it is", "when it happened", "what you did", "and explain how you felt"];
  }

  const bookLabel =
    meta.bookTitle?.replace(/^Cambridge IELTS\s*/i, "Cambridge ").trim() ||
    (meta.bookId.startsWith("cambridge-")
      ? `Cambridge ${meta.bookId.replace("cambridge-", "")}`
      : meta.bookId);

  return {
    id: `${meta.bookId}__test-${meta.testNumber}__p2`,
    topic: finalTopic,
    bullets,
    source: `${bookLabel} · Test ${meta.testNumber}`,
    bookId: meta.bookId,
    testNumber: meta.testNumber,
  };
}

export function isPart2(
  p: { number?: number; part?: number; cueCard?: string; topic?: string },
  index: number,
): boolean {
  const n = p.number ?? p.part;
  if (n === 2) return true;
  if (n === 1 || n === 3) return false;
  // Fallback: cueCard implies Part 2
  if (p.cueCard && String(p.cueCard).trim()) return true;
  // Position fallback (array order [1,2,3])
  return index === 1;
}
