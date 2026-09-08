"use client";

import { useCallback, useMemo, useRef, useState, useSyncExternalStore } from "react";
import "./grammar.css";
import { readLessonBody, type CHAPTERS as ChaptersShape, type TeaserLesson } from "./grammar-data";
import LessonStage from "./lesson-stage";
import RoadmapRail from "./roadmap-rail";
import { getServerSnapshot, getSnapshot, markCleared, subscribe } from "./progress-store";
import { grammarLessonKey } from "@/lib/lessons/keys";
import { useLessonXp } from "@/lib/lessons/progress-client";
import { ProPaywall } from "@/components/ProPaywall";

/**
 * Owns which lesson the board is showing.
 *
 * Selection is derived, not synced: the board follows the live tile until the
 * learner picks another one, at which point `override` takes over. Clearing a
 * lesson pins the override to it, so the board stays on the lesson you just
 * finished instead of jumping to the next one behind the cleared panel.
 *
 * Clearing a lesson now pays XP. It does *not* go through
 * `recordPracticeSession` — a grammar tile is not an IELTS attempt and has no
 * business in the attempts feed or the per-skill accuracy averages. It writes
 * through the lesson ledger instead (`lib/lessons/award`), which is where every
 * "I finished a lesson" on the site converges: one payout, once ever, plus the
 * streak day. The localStorage copy stays as the signed-out path.
 */
export default function GrammarPath({
  lessons,
  chapters,
}: {
  /**
   * The road, as this reader is allowed to have it: whole lessons where they
   * have access, teasers everywhere else. Props rather than an import, and
   * that is the fix — importing `LESSONS` here put all twelve lessons and
   * every drill's answer key into the client bundle, whoever was reading.
   *
   * The same reason `RoadmapRail` takes its `lessons` and `chapters` as
   * required props: a data module imported by a `"use client"` file is a data
   * module in everybody's browser.
   */
  lessons: TeaserLesson[];
  chapters: typeof ChaptersShape;
}) {
  const stored = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
  const { progress: remote, complete } = useLessonXp();
  const [override, setOverride] = useState<number | null>(null);
  const boardRef = useRef<HTMLDivElement>(null);
  // A tile is locked when the server did not send its body — never re-derived
  // from a profile query here, or the board would have to render *something*
  // while that resolves, and the only thing it has to render is the lesson.
  const paywalled = (index: number) => readLessonBody(lessons[index]) === null;

  const doneSet = useMemo(() => {
    const known = new Set(lessons.map((l) => l.id));
    const done = new Set(stored.filter((id) => known.has(id)));
    // The account's own record, so the road remembers on a second browser.
    for (const id of known) if (remote[grammarLessonKey(id)]) done.add(id);
    return done;
  }, [lessons, stored, remote]);

  const firstOpen = lessons.findIndex((l) => !doneSet.has(l.id));
  const currentIndex = firstOpen === -1 ? lessons.length - 1 : firstOpen;
  const playableCurrent = paywalled(currentIndex) ? 0 : currentIndex;
  const selected = Math.min(override ?? playableCurrent, lessons.length - 1);
  const lesson = lessons[selected];
  const body = readLessonBody(lesson);

  /** The rail's CTA: bring the board into view and hand over the keyboard. */
  const focusBoard = useCallback(() => {
    if (!window.matchMedia("(min-width: 1120px)").matches) {
      boardRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    }
    requestAnimationFrame(() => {
      boardRef.current?.querySelector<HTMLButtonElement>("[data-drill-option]")?.focus();
    });
  }, []);

  const clear = useCallback(
    (id: string, source: HTMLElement) => {
      const index = lessons.findIndex((l) => l.id === id);
      if (index !== -1) setOverride(index); // hold the board on the cleared lesson
      markCleared(id);
      complete(
        { kind: "grammar", key: grammarLessonKey(id), ids: { lessonId: id } },
        { source, label: lessons[index]?.title },
      );
    },
    [complete, lessons],
  );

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
        {body ? (
          <LessonStage
            key={lesson.id}
            lesson={{ ...lesson, ...body }}
            index={selected}
            total={lessons.length}
            wasDone={doneSet.has(lesson.id)}
            onCleared={clear}
            onNext={() => select(Math.min(selected + 1, lessons.length - 1))}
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
        lessons={lessons}
        chapters={chapters}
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
