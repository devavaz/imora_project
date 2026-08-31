"use client";

import { useCallback, useRef, useState } from "react";
import "../general/grammar/grammar.css";
import { CHAPTERS, NODES } from "./curriculum-data";
import CurriculumStage from "./curriculum-stage";
import RoadmapRail from "../general/grammar/roadmap-rail";

/**
 * IELTS Curriculum board + road. Same split pane as The Road; different
 * nodes, no lesson bodies yet. Selection is local — nothing to persist
 * until a node can actually be cleared.
 */
export default function CurriculumPath() {
  const [selected, setSelected] = useState(0);
  const boardRef = useRef<HTMLDivElement>(null);
  const currentIndex = 0;
  const node = NODES[Math.min(selected, NODES.length - 1)];
  const doneIds = EMPTY_DONE;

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

  return (
    <div className="pane grid h-full min-h-0 flex-1 overflow-hidden min-[1120px]:grid-cols-[minmax(0,1fr)_320px]">
      <div ref={boardRef} className="min-h-0 min-w-0" style={{ scrollMarginTop: 12 }}>
        <CurriculumStage node={node} />
      </div>

      <RoadmapRail
        title="Curriculum"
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

const EMPTY_DONE: Set<string> = new Set();
