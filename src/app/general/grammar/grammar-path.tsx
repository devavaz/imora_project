"use client";

import { useCallback, useMemo, useRef, useState, useSyncExternalStore } from "react";
import "./grammar.css";
import { LESSONS } from "./grammar-data";
import LessonStage from "./lesson-stage";
import RoadmapRail from "./roadmap-rail";
import { getServerSnapshot, getSnapshot, markCleared, subscribe } from "./progress-store";
import { usePro } from "@/hooks/usePro";
import { canAccess, isFreeGrammarLesson } from "@/lib/pro/access";
import { ProPaywall } from "@/components/ProPaywall";

/**
 * Owns which lesson the board is showing.
 *
 * Selection is derived, not synced: the board follows the live tile until the
 * learner picks another one, at which point `override` takes over. Clearing a
 * lesson pins the override to it, so the board stays on the lesson you just
 * finished instead of jumping to the next one behind the cleared panel.
 *
 * Progress is local to the device. Writing it server-side would put General
 * grammar rows into the IELTS attempts feed and the XP economy
 * (src/lib/session-xp.ts) — a product call, not a UI one. When it is made,
 * call `recordPracticeSession` from `clear` below.
 */
export default function GrammarPath() {
  const stored = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
  const [override, setOverride] = useState<number | null>(null);
  const boardRef = useRef<HTMLDivElement>(null);
  const { isPro } = usePro();
  const paywalled = (index: number) => !canAccess(isPro, isFreeGrammarLesson(index));

  const doneSet = useMemo(() => {
    const known = new Set(LESSONS.map((l) => l.id));
    return new Set(stored.filter((id) => known.has(id)));
  }, [stored]);

  const firstOpen = LESSONS.findIndex((l) => !doneSet.has(l.id));
  const currentIndex = firstOpen === -1 ? LESSONS.length - 1 : firstOpen;
  const playableCurrent = paywalled(currentIndex) ? 0 : currentIndex;
  const selected = Math.min(override ?? playableCurrent, LESSONS.length - 1);
  const lesson = LESSONS[selected];
  const lessonAllowed = canAccess(isPro, isFreeGrammarLesson(selected));

  /** The rail's CTA: bring the board into view and hand over the keyboard. */
  const focusBoard = useCallback(() => {
    if (!window.matchMedia("(min-width: 1120px)").matches) {
      boardRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    }
    requestAnimationFrame(() => {
      boardRef.current?.querySelector<HTMLButtonElement>("[data-drill-option]")?.focus();
    });
  }, []);

  const clear = useCallback((id: string) => {
    const index = LESSONS.findIndex((l) => l.id === id);
    if (index !== -1) setOverride(index); // hold the board on the cleared lesson
    markCleared(id);
  }, []);

  const select = useCallback(
    (index: number) => {
      setOverride(index);
      focusBoard();
    },
    [focusBoard],
  );

  return (
    // One card, split in two: the board and the road share a frame, the way
    // the reference does. The seam is a hairline, not a gap.
    <div className="pane grid h-full min-h-0 flex-1 overflow-hidden min-[1120px]:grid-cols-[minmax(0,1fr)_320px]">
      <div ref={boardRef} className="min-h-0 min-w-0" style={{ scrollMarginTop: 12 }}>
        {lessonAllowed ? (
          <LessonStage
            key={lesson.id}
            lesson={lesson}
            index={selected}
            wasDone={doneSet.has(lesson.id)}
            onCleared={clear}
            onNext={() => select(Math.min(selected + 1, LESSONS.length - 1))}
          />
        ) : (
          <ProPaywall
            variant="page"
            className="h-full"
            title="Unlock the rest of The Road"
            description="The first lesson is free. Imora Pro opens the full grammar path — every tile, in order."
            freeHint="Free: 1 lesson · Pro: the whole road"
            secondaryHref="/general/grammar"
            secondaryLabel="Stay on lesson 1"
          />
        )}
      </div>

      <RoadmapRail
        doneIds={doneSet}
        currentIndex={playableCurrent}
        selectedIndex={selected}
        extraLocked={paywalled}
        onSelect={select}
        onStart={() => select(playableCurrent)}
      />
    </div>
  );
}
