"use client";

import { useCallback, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import "../general/grammar/grammar.css";
import { CHAPTERS, nodesForLevel } from "./nodes";
import LevelSwitch from "./level-switch";
import { getLevel, getServerLevel, setLevel, subscribeLevel } from "@/lib/curriculum/level";
import GrammarStage from "./stage";
import RoadmapRail from "../general/grammar/roadmap-rail";
import { curriculumLessonKey } from "@/lib/lessons/keys";
import { useLessonXp } from "@/lib/lessons/progress-client";
import { playReward } from "@/lib/sound";
import { createDoneStore } from "@/lib/lessons/local-done";
import type { Exercise } from "@/lib/exercises/types";
import { PRACTICE_BONUS_XP } from "@/lib/exercises/score";
import { XP_PER_LESSON } from "@/lib/curriculum-core";

/**
 * IELTS Grammar Curriculum board + road. Same split pane as The Road.
 *
 * **The roadmap is the one for the reader's level.** `nodesForLevel` slices the
  * 43 nodes down to the ones a Beginner, an Intermediate or an Advanced
 * candidate is actually here for, and everything downstream — the rail, the
 * live tile, "next lesson", the chapter seal — runs on that slice rather than
 * on `NODES`. Two things must stay true when touching this: completion keys are
 * `curriculum/<id>` and owe nothing to level, so switching never orphans
 * progress; and `selected` is an index *into the slice*, so it is reset when
 * the slice changes or a level switch would land the reader on whatever node
 * happened to inherit that position.
 *
 * Selection is local state, so moving between nodes costs no navigation —
 * which is why `bodies` arrives as a map of every written lesson rather than
 * one fetched on demand. That holds while the written set is small. Past
 * roughly a dozen bodies the page is shipping HTML nobody reads, and the fix
 * is to make the selection a URL param and render only the chosen node.
 *
 * Finishing a node pays XP through the shared lesson ledger — the same rate,
 * the same once-ever guard and the same streak day as a `/courses` lesson. That
 * ledger is the account's, so the rail's ticks and the live tile come back on a
 * new browser, and a reload cannot re-pay a lesson.
 *
 * The device-local set beside it is what lets a *signed-out* reader walk the
 * path at all: the rail locks every node past the current one, so with only the
 * server map a guest would finish lesson one and find the road still shut,
 * their work recorded nowhere but a request that returned 401. Local marks
 * unlock; only the server pays.
 */
export default function GrammarPath({
  bodies,
  practice,
}: {
  /** Each written lesson, already cut into the beats the read screen reveals. */
  bodies: Record<string, ReactNode[]>;
  /** Exercises per node id — the practice that follows each written body. */
  practice: Record<string, Exercise[]>;
}) {
  const [selected, setSelected] = useState(0);
  const level = useSyncExternalStore(subscribeLevel, getLevel, getServerLevel);
  const nodes = useMemo(() => nodesForLevel(level), [level]);
  const boardRef = useRef<HTMLDivElement>(null);
  const { progress, complete } = useLessonXp();
  const localDone = useSyncExternalStore(
    localStore.subscribe,
    localStore.getSnapshot,
    localStore.getServerSnapshot,
  );

  const doneIds = useMemo(() => {
    const known = new Set(nodes.map((n) => n.id));
    const ids = new Set<string>(localDone.filter((id) => known.has(id)));
    for (const id of known) if (progress[curriculumLessonKey(id)]) ids.add(id);
    return ids;
  }, [progress, localDone, nodes]);

  /** The live tile: the first node of this level still unfinished. */
  const firstOpen = nodes.findIndex((n) => !doneIds.has(n.id));
  const currentIndex = firstOpen === -1 ? nodes.length - 1 : firstOpen;
  const index = Math.min(selected, nodes.length - 1);
  const node = nodes[index];
  const chapterEnd = index === nodes.length - 1 || nodes[index + 1].chapter !== node.chapter;

  const focusBoard = useCallback(() => {
    if (!window.matchMedia("(min-width: 1120px)").matches) {
      boardRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  }, []);

  const select = useCallback(
    (index: number) => {
      setSelected(index);
      focusBoard();
    },
    [focusBoard],
  );

  /* The board runs its own seal animation; this adds the XP badge, flying out
     of the button that was pressed. Both are one-shot, and `complete` is a
     no-op on a lesson already paid for. */
  const finish = useCallback(
    (source: HTMLElement, { flawless }: { flawless: boolean }) => {
      playReward();
      localStore.markDone(node.id);
      complete(
        {
          kind: "curriculum",
          key: curriculumLessonKey(node.id),
          ids: { nodeId: node.id, flawless },
          // The badge shows what the server is about to pay, bonus included.
          xp: XP_PER_LESSON + (flawless ? PRACTICE_BONUS_XP : 0),
        },
        { source, label: node.title },
      );
    },
    [complete, node.id, node.title],
  );

  return (
    <div className="pane grid h-full min-h-0 flex-1 overflow-hidden min-[1120px]:grid-cols-[minmax(0,1fr)_320px]">
      <div ref={boardRef} className="min-h-0 min-w-0" style={{ scrollMarginTop: 12 }}>
        <GrammarStage
          key={node.id}
          node={node}
          beats={bodies[node.id] ?? EMPTY_BEATS}
          exercises={practice[node.id] ?? EMPTY_EXERCISES}
          hasNext={index < nodes.length - 1}
          chapterEnd={chapterEnd}
          onFinish={finish}
          onNext={() => select(index + 1)}
        />
      </div>

      <RoadmapRail
        title="Grammar"
        lessons={nodes}
        control={
          <LevelSwitch
            level={level}
            onChange={(next) => {
              setLevel(next);
              // `selected` indexes the slice, so it cannot survive a new one.
              setSelected(0);
            }}
          />
        }
        chapters={CHAPTERS}
        doneIds={doneIds}
        currentIndex={currentIndex}
        selectedIndex={selected}
        onSelect={select}
        onStart={() => select(currentIndex)}
      />
    </div>
  );
}

const EMPTY_BEATS: ReactNode[] = [];
const EMPTY_EXERCISES: Exercise[] = [];

const localStore = createDoneStore("imora:curriculum:done:v1");
