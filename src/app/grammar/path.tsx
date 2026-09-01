"use client";

import { useCallback, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import "../general/grammar/grammar.css";
import { CHAPTERS, NODES } from "./nodes";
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
  bodies: Record<string, ReactNode>;
  /** Exercises per node id — the practice that follows each written body. */
  practice: Record<string, Exercise[]>;
}) {
  const [selected, setSelected] = useState(0);
  const boardRef = useRef<HTMLDivElement>(null);
  const { progress, complete } = useLessonXp();
  const localDone = useSyncExternalStore(
    localStore.subscribe,
    localStore.getSnapshot,
    localStore.getServerSnapshot,
  );

  const doneIds = useMemo(() => {
    const known = new Set(NODES.map((n) => n.id));
    const ids = new Set<string>(localDone.filter((id) => known.has(id)));
    for (const id of known) if (progress[curriculumLessonKey(id)]) ids.add(id);
    return ids;
  }, [progress, localDone]);

  /** The live tile: the first node still unfinished. */
  const firstOpen = NODES.findIndex((n) => !doneIds.has(n.id));
  const currentIndex = firstOpen === -1 ? NODES.length - 1 : firstOpen;
  const index = Math.min(selected, NODES.length - 1);
  const node = NODES[index];
  const chapterEnd = index === NODES.length - 1 || NODES[index + 1].chapter !== node.chapter;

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
          body={bodies[node.id] ?? null}
          exercises={practice[node.id] ?? EMPTY_EXERCISES}
          hasNext={index < NODES.length - 1}
          chapterEnd={chapterEnd}
          onFinish={finish}
          onNext={() => select(index + 1)}
        />
      </div>

      <RoadmapRail
        title="Grammatika"
        lessons={NODES}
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

const EMPTY_EXERCISES: Exercise[] = [];

const localStore = createDoneStore("imora:curriculum:done:v1");
