"use client";

import type { ReactNode } from "react";
import GrammarStage from "./stage";
import ReviewStage from "./review-stage";
import { CHECKPOINT_BLOCKED, useGrammarBoard } from "./path";
import type { Exercise } from "@/lib/exercises/types";

/**
 * What the lesson pane shows for the route's node.
 *
 * The page renders this with the node's server-compiled beats; everything
 * else — which node is current, its exercises, the checkpoint deck, whether a
 * review sitting is open, and every callback — comes from the board in the
 * layout above through `useGrammarBoard()`. That split is what lets one
 * lesson's body be the only one on the wire while the rail and the board
 * keep their state across the navigation that swaps it.
 *
 * Between a click and the new segment landing, `nodeId` (the old page) and
 * `board.node` (the new URL) disagree for one render; the skeleton covers
 * that beat rather than drawing the old body under the new header.
 */
export default function LessonSlot({
  nodeId,
  beats,
  locked = false,
}: {
  /** The route segment, or null on `/grammar` while the board picks a node. */
  nodeId: string | null;
  /** The node's body, cut into the beats the read screen reveals. */
  beats: ReactNode[];
  /**
   * The page served a teaser, not the lesson — this node is past the free
   * sample and the session is not Pro. Decided on the server (see the note on
   * `[node]/page.tsx`), so the stage draws the paywall from a fact rather than
   * from a profile query it has to wait on.
   */
  locked?: boolean;
}) {
  const b = useGrammarBoard();

  if (b.reviewing) {
    return <ReviewStage cards={b.queue} onDone={b.finishReview} onClose={b.closeReview} />;
  }

  if (nodeId === null || b.node.id !== nodeId) return <StageSkeleton />;

  if (b.checkpoint) {
    const { remaining, cards } = b.checkpoint;
    return (
      <ReviewStage
        key={nodeId}
        heading={b.node.title}
        cards={cards}
        blocked={
          remaining > 0
            ? CHECKPOINT_BLOCKED.locked(remaining)
            : cards.length === 0
              ? CHECKPOINT_BLOCKED.empty
              : undefined
        }
        onDone={(results) => b.finishCheckpoint(b.boardEl(), results)}
        onClose={() => b.select(Math.max(0, b.index - 1))}
      />
    );
  }

  return (
    <GrammarStage
      key={nodeId}
      node={b.node}
      beats={beats}
      locked={locked}
      freeNode={b.freeNode}
      exercises={b.practice[nodeId] ?? EMPTY_EXERCISES}
      hasNext={b.index < b.nodes.length - 1}
      chapterEnd={b.chapterEnd}
      missing={b.missing}
      onOpenNode={b.openNode}
      onFinish={b.finish}
      onNext={() => b.select(b.index + 1)}
    />
  );
}

const EMPTY_EXERCISES: Exercise[] = [];

/** The lesson pane's shape while a segment is on its way. */
function StageSkeleton() {
  return (
    <div aria-busy="true" className="flex h-full min-h-[60dvh] flex-col gap-4 p-6">
      <div className="h-3 w-24 rounded skeleton" />
      <div className="h-7 w-2/3 rounded skeleton" />
      <div className="mt-2 space-y-2.5">
        <div className="h-3.5 w-full rounded skeleton" />
        <div className="h-3.5 w-11/12 rounded skeleton" />
        <div className="h-3.5 w-4/5 rounded skeleton" />
        <div className="h-3.5 w-full rounded skeleton" />
        <div className="h-3.5 w-3/4 rounded skeleton" />
      </div>
      <div className="mt-6 h-20 w-full rounded-xl skeleton" />
    </div>
  );
}
