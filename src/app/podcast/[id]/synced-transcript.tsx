"use client";

import { useEffect, useMemo, useRef } from "react";

import type { ListenVocab } from "@/data/bbc/meta";
import { speakerColor, speakerOrder } from "@/data/bbc/transcript";
import {
  findActiveWordIndex,
  flattenTimedWords,
  inRanges,
  transcriptBlocks,
  type TimeRange,
  type TimedTranscript,
} from "@/data/bbc/timings";

const MUSIC_WORD = /^[♪♫🎵]+$/;

/** Bare word token (lowercased, stripped of surrounding punctuation) for vocab matching. */
const bareWord = (w: string) => w.toLowerCase().replace(/^[^a-z0-9']+|[^a-z0-9']+$/gi, "");

/**
 * Karaoke-style transcript: highlights the word currently being spoken (driven
 * by `currentTime`), auto-scrolls it into view, and lets the user click any word
 * to seek. Falls back gracefully when `timings` has no words.
 */
export function SyncedTranscript({
  timings,
  vocab,
  currentTime,
  onSeek,
  startAt = 0,
  hide = [],
}: {
  timings: TimedTranscript;
  vocab: ListenVocab[];
  currentTime: number;
  onSeek: (seconds: number) => void;
  /** Where the player opens (`findConversationStart`): the BBC download line and promos before it are not shown. */
  startAt?: number;
  /** The website plug after the hello (`findPromoSentences`). */
  hide?: TimeRange[];
}) {
  const flatWords = useMemo(() => flattenTimedWords(timings.segments), [timings]);
  const activeIndex = findActiveWordIndex(flatWords, currentTime);

  // Global word index at which each segment begins (for karaoke indexing).
  const segmentOffsets = useMemo(() => {
    const offsets: number[] = [];
    let running = 0;
    for (const seg of timings.segments) {
      offsets.push(running);
      running += seg.words.length;
    }
    return offsets;
  }, [timings]);

  // Cut by position, not by each word's time: Whisper's timings are not always
  // in order ("Hi, Neil. How're you…" with "How're" stamped before "Neil."), so
  // a time filter drops words from the middle of a sentence.
  const firstShown = useMemo(() => {
    const i = flatWords.findIndex((w) => w.start >= startAt);
    return i < 0 ? flatWords.length : i;
  }, [flatWords, startAt]);

  const order = useMemo(() => speakerOrder(timings.segments), [timings]);
  const blocks = useMemo(() => transcriptBlocks(timings.segments), [timings]);
  // With names, an unnamed line is the odd announcer between turns and reads
  // as an aside. Without any (Whisper-only episodes), it is the episode.
  const named = order.length > 0;

  const vocabTokens = useMemo(() => {
    const set = new Set<string>();
    for (const v of vocab) for (const t of v.word.split(/\s+/)) set.add(bareWord(t));
    set.delete("");
    return set;
  }, [vocab]);

  const activeRef = useRef<HTMLSpanElement | null>(null);
  useEffect(() => {
    activeRef.current?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, [activeIndex]);

  return (
    <div className="space-y-3">
      {blocks.map((block, bi) => {
        const speaker = block.speaker;
        const shown = block.segments.flatMap((si) =>
          timings.segments[si].words
            .map((w, wi) => ({ w, idx: segmentOffsets[si] + wi }))
            // Whisper writes music as "♪" words; they are not speech.
            .filter(({ w, idx }) => idx >= firstShown && !inRanges(w.start, hide) && !MUSIC_WORD.test(w.word)),
        );
        if (!shown.length) return null;
        return (
          <div
            key={bi}
            className={speaker ? "flex gap-3" : named ? "pl-1 border-l-2 border-border" : ""}
          >
            {speaker && (
              <span
                className={`shrink-0 h-fit rounded-lg border px-2 py-0.5 text-[11px] font-semibold ${speakerColor(
                  speaker,
                  order,
                )}`}
              >
                {speaker}
              </span>
            )}
            <p
              className={`leading-relaxed ${
                speaker || !named ? "text-sm text-foreground" : "text-xs italic text-muted-foreground"
              }`}
            >
              {shown.map(({ w, idx }) => {
                const active = idx === activeIndex;
                // Dim words not yet reached — but only while something is playing,
                // so an idle transcript stays fully readable.
                const upcoming = activeIndex >= 0 && idx > activeIndex;
                const isVocab = vocabTokens.has(bareWord(w.word));
                return (
                  <span
                    key={idx}
                    ref={active ? activeRef : null}
                    onClick={() => onSeek(w.start)}
                    // Scroll margins keep the auto-scrolled word clear of the
                    // pinned player above and the mobile nav bar below.
                    className={`cursor-pointer scroll-mb-24 scroll-mt-36 rounded px-0.5 transition-colors ${
                      active
                        ? "bg-brand-primary text-white"
                        : upcoming
                          ? "text-muted-foreground/60"
                          : ""
                    } ${isVocab && !active ? "underline decoration-dotted decoration-brand-primary/60 underline-offset-2" : ""} hover:bg-brand-primary/15`}
                  >
                    {w.word}{" "}
                  </span>
                );
              })}
            </p>
          </div>
        );
      })}
    </div>
  );
}
