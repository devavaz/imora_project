"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import { useRouter, useSelectedLayoutSegment } from "next/navigation";
import "../general/grammar/grammar.css";
import { CHAPTERS, NODES, checkpointCovers, roadFor, startIndexFor, type CurriculumNode } from "./nodes";
import LevelSwitch from "./level-switch";
import { getLevel, getServerLevel, setLevel, subscribeLevel } from "@/lib/curriculum/level";
import { freeGrammarLessonFor, isGrammarNodeFree } from "@/lib/pro/grammar-road";
import { canAccess } from "@/lib/pro/access";
import { usePro } from "@/hooks/usePro";
import RoadmapRail from "../general/grammar/roadmap-rail";
import { curriculumLessonKey } from "@/lib/lessons/keys";
import { useLessonXp } from "@/lib/lessons/progress-client";
import { useGrammarReview } from "@/lib/grammar/review-client";
import {
  applyReviewResults,
  buildCheckpointQueue,
  buildReviewQueue,
  dueCount,
  gradedScore,
  nextDueAt,
  type ReviewPoolEntry,
} from "@/lib/grammar/review";
import { recordPracticeSession } from "@/lib/activity/record";
import ReviewTile from "./review-tile";
import { playReward } from "@/lib/sound";
import { createDoneStore } from "@/lib/lessons/local-done";
import type { Exercise, ExerciseResult } from "@/lib/exercises/types";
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
 * **The selected node is the URL.** `/grammar/<id>` is a route segment whose
 * page renders that one lesson's body; this board lives in the layout above
 * it, so it keeps its state while the segment underneath is swapped by a soft
 * navigation. Selection used to be local state with every written body
 * shipped in one map — fine at a dozen lessons, 2.9MB of HTML at 73. The
 * lesson slot (`lesson-slot.tsx`) is what the page renders; it reads this
 * board through `useGrammarBoard()` and draws the stage, the checkpoint or
 * the review sitting.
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
/** Said when the chapter above a checkpoint is not finished yet. */
const CHECKPOINT_LOCKED = (left: number) =>
  `Finish the ${left} remaining ${left === 1 ? "lesson" : "lessons"} in this stage first — a checkpoint deals from lessons you have already read.`;
/** Said when the chapter is finished but its lessons carry no exercises. */
const CHECKPOINT_EMPTY = "Nothing to deal from this stage yet.";

/** What the lesson slot needs from the board, and the calls it makes back. */
export type GrammarBoard = {
  node: CurriculumNode;
  index: number;
  nodes: CurriculumNode[];
  chapterEnd: boolean;
  /**
   * The free lesson on *this* road — where a locked lesson sends the reader
   * back to. Level is device-local, so only the board can name it.
   */
  freeNode: string;
  missing: Array<{ id: string; title: string }>;
  practice: Record<string, Exercise[]>;
  checkpoint: { remaining: number; cards: ReturnType<typeof buildCheckpointQueue> } | null;
  reviewing: boolean;
  queue: ReturnType<typeof buildReviewQueue>;
  boardEl: () => HTMLElement | null;
  openNode: (id: string) => void;
  select: (at: number) => void;
  finish: (source: HTMLElement, r: { flawless: boolean; results: ExerciseResult[] }) => void;
  finishCheckpoint: (source: HTMLElement | null, results: ExerciseResult[]) => void;
  finishReview: (results: ExerciseResult[]) => void;
  closeReview: () => void;
};

const BoardContext = createContext<GrammarBoard | null>(null);

export function useGrammarBoard(): GrammarBoard {
  const board = useContext(BoardContext);
  if (!board) throw new Error("useGrammarBoard: no GrammarPath above this slot");
  return board;
}

export default function GrammarPath({
  practice,
  children,
}: {
  /** Exercises per node id — the practice that follows each written body. */
  practice: Record<string, Exercise[]>;
  /** The route segment's lesson slot. */
  children: ReactNode;
}) {
  const router = useRouter();
  /**
   * Selection is the route segment — `/grammar/<id>` — read here rather than
   * held in state, so the rail, the header and the body underneath can never
   * disagree: they all change at once, when the navigation lands.
   */
  const selectedId = useSelectedLayoutSegment();
  /** The lesson pane is showing a lesson, or the review sitting. */
  const [reviewing, setReviewing] = useState(false);
  const level = useSyncExternalStore(subscribeLevel, getLevel, getServerLevel);
  const nodes = useMemo(() => roadFor(level), [level]);
  /** Where this reader's own work starts; everything before it is foundation. */
  const startIndex = useMemo(() => startIndexFor(level), [level]);
  const freeNode = useMemo(() => freeGrammarLessonFor(level), [level]);
  const { isPro, loading: proLoading } = usePro();
  const boardRef = useRef<HTMLDivElement>(null);
  const { progress, complete } = useLessonXp();
  const review = useGrammarReview();
  const localDone = useSyncExternalStore(
    localStore.subscribe,
    localStore.getSnapshot,
    localStore.getServerSnapshot,
  );

  /**
   * `?node=<id>` — the address a grade report links a reader to.
   *
   * Read from `window.location.search` in an effect rather than through
   * `useSearchParams()`, which would opt this route out of static rendering
   * (`/grammar` is prerendered, and CLAUDE.md names that trap). Runs once: it
   * is an entry point, not a synced piece of state, and re-applying it would
   * fight the reader every time they picked another lesson.
   *
   * It no longer touches the reader's level. It had to while the roads were
   * disjoint — `agreement` is a Beginner node and an Intermediate reader could
   * not see it — so following a link meant moving them to another road. Every
   * node is on every road now, so the link just selects.
   */

  /**
   * Every node the reader has finished.
   *
   * One set now, where there were two: the road is whole, so "finished on this
   * road" and "finished at all" are the same question. The distinction existed
   * only because the slices were disjoint and the review pool had to see past
   * them.
   */
  const doneIds = useMemo(() => {
    const ids = new Set<string>(localDone);
    for (const node of NODES) if (progress[curriculumLessonKey(node.id)]) ids.add(node.id);
    return ids;
  }, [progress, localDone]);

  /**
   * The live tile: the first unfinished node **at or after** the reader's own
   * start.
   *
   * Searching from 0 would put a Band 7 reader's marker on `clause` and tell
   * them to begin at the beginning — which is the thing the level filter was
   * protecting them from, and the thing this has to keep doing without hiding
   * anything.
   */
  const firstOpen = nodes.findIndex((n, i) => i >= startIndex && !doneIds.has(n.id));
  const currentIndex = firstOpen === -1 ? nodes.length - 1 : firstOpen;
  const index = Math.max(
    0,
    selectedId ? nodes.findIndex((n) => n.id === selectedId) : currentIndex,
  );
  const node = nodes[index];
  const chapterEnd = index === nodes.length - 1 || nodes[index + 1].chapter !== node.chapter;

  /**
   * The prerequisites this lesson names that the reader has not finished.
   *
   * Computed against `doneIds`, so a chip disappears the moment the dependency
   * is done — including when it was done months ago on another level, since
   * completion has never been level-scoped.
   */
  const missing = useMemo(
    () =>
      (node.prereq ?? [])
        .filter((id) => !doneIds.has(id))
        .map((id) => NODES.find((n) => n.id === id))
        .filter((n): n is (typeof NODES)[number] => Boolean(n))
        .map((n) => ({ id: n.id, title: n.title })),
    [node, doneIds],
  );

  const focusBoard = useCallback(() => {
    if (!window.matchMedia("(min-width: 1120px)").matches) {
      boardRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  }, []);

  const openNode = useCallback(
    (id: string) => {
      router.push(`/grammar/${id}`);
      focusBoard();
    },
    [router, focusBoard],
  );

  const select = useCallback(
    (at: number) => {
      const target = nodes[at];
      if (target) openNode(target.id);
    },
    [nodes, openNode],
  );

  /**
   * `/grammar` with no segment: land the reader somewhere. A `?node=<id>`
   * (the shape a grade report links to) wins; otherwise it is their own
   * current node. One effect, one decision — as two, the "current node" one
   * ran second and overrode the deep link every time. `replace`, not `push`,
   * so Back leaves the road rather than returning to the empty index and
   * being bounced forward again.
   */
  useEffect(() => {
    if (selectedId !== null || !node) return;
    const wanted = new URLSearchParams(window.location.search).get("node");
    const target = wanted && NODES.some((n) => n.id === wanted) ? wanted : node.id;
    router.replace(`/grammar/${target}`);
  }, [selectedId, node, router]);

  /**
   * The URL names a node this road does not carry — adopt the road that does.
   *
   * `roadFor` keeps only the reader's own preface, so the other two levels'
   * prefaces are off every other road. Both are in the sitemap, so a visitor
   * arriving from search at `/grammar/what-this-is-advanced` on the default
   * beginner road used to hit `findIndex` -> -1 -> `Math.max(0, -1)` -> the
   * *beginner* preface, at which point `lesson-slot` waits for
   * `b.node.id === nodeId` forever and the reader looks at a skeleton that
   * never resolves. The segment is the reader's intent and the page has
   * already 404'd anything that is not a real node, so switching the level is
   * both safe and what they asked for. Costs nothing when the id is on the
   * road, which is every other navigation.
   */
  useEffect(() => {
    if (selectedId === null || nodes.some((n) => n.id === selectedId)) return;
    const offRoad = NODES.find((n) => n.id === selectedId);
    if (!offRoad || offRoad.level === "all") return;
    setLevel(offRoad.level);
  }, [selectedId, nodes]);

  /** What the reader may be asked about: every finished lesson's exercises. */
  const pool = useMemo<ReviewPoolEntry[]>(() => {
    const out: ReviewPoolEntry[] = [];
    for (const [nodeId, exercises] of Object.entries(practice)) {
      // Finished lessons, plus any the examiner flagged. A flagged node is
      // usually one the reader has *not* opened — that is the point of the
      // flag — so gating the pool on completion would quietly delete the whole
      // feature. Nothing else changes: an unfinished node has no schedule
      // entries, so only the flagged branch of the queue can reach it.
      if (!doneIds.has(nodeId) && !review.flagged.has(nodeId)) continue;
      out.push({ nodeId, exercises });
    }
    return out;
  }, [practice, doneIds, review.flagged]);

  const due = useMemo(
    () => dueCount({ pool, entries: review.entries, flagged: review.flagged }),
    [pool, review.entries, review.flagged],
  );
  const nextDue = useMemo(
    () => nextDueAt({ pool, entries: review.entries }),
    [pool, review.entries],
  );
  const [queue, setQueue] = useState<ReturnType<typeof buildReviewQueue>>([]);

  const openReview = useCallback(() => {
    // Frozen at the moment it opens. Rebuilding from live `entries` mid-sitting
    // would drop each card out of the deck as it was answered.
    setQueue(buildReviewQueue({ pool, entries: review.entries, flagged: review.flagged }));
    setReviewing(true);
    focusBoard();
  }, [pool, review.entries, review.flagged, focusBoard]);

  /**
   * What a checkpoint tests, and whether it is open yet.
   *
   * The run of lessons behind it, not its chapter: on one road `complex` holds
   * two checkpoints, so a chapter-scoped gate would make the intermediate one
   * demand the nine advanced lessons that come after it.
   */
  const checkpoint = useMemo(() => {
    if (node.kind !== "checkpoint") return null;
    const lessons = checkpointCovers(nodes, node.id);
    const remaining = lessons.filter((n) => !doneIds.has(n.id));
    const nodeIds = new Set(lessons.map((n) => n.id));
    return {
      remaining: remaining.length,
      cards:
        remaining.length === 0
          ? buildCheckpointQueue({ pool, entries: review.entries, nodeIds })
          : [],
    };
  }, [node, nodes, doneIds, pool, review.entries]);

  const finishCheckpoint = useCallback(
    (source: HTMLElement | null, results: ExerciseResult[]) => {
      if (!checkpoint) return;
      review.recordDelta(applyReviewResults(review.entries, checkpoint.cards, results));
      const { correct, total } = gradedScore(results);
      if (total > 0) {
        void recordPracticeSession({
          module: "drill",
          skill: "grammar",
          activityType: "grammar-checkpoint",
          label: `${node.title} · ${total} items`,
          correct,
          total,
          source: `grammar/${node.id}`,
        });
      }
      localStore.markDone(node.id);
      // Paid once, like any other node on the road — retaking a checkpoint is
      // real practice and still records a session, it just does not re-pay the
      // lesson. The completion map is the guard, not this call.
      complete(
        {
          kind: "curriculum",
          key: curriculumLessonKey(node.id),
          ids: { nodeId: node.id, flawless: false },
          xp: XP_PER_LESSON,
        },
        { source: source ?? undefined, label: node.title },
      );
    },
    [checkpoint, review, complete, node.id, node.title],
  );

  const finishReview = useCallback(
    (results: ExerciseResult[]) => {
      review.recordDelta(applyReviewResults(review.entries, queue, results));
      const { correct, total } = gradedScore(results);
      // Stage 5: this is what puts grammar into the dashboard's recent
      // sessions, practice accuracy, weekly XP and the streak. Only a *review*
      // records one — a first pass through a lesson already pays
      // XP_PER_LESSON, and recording that too would pay twice for one sitting.
      if (total > 0) {
        void recordPracticeSession({
          module: "drill",
          skill: "grammar",
          activityType: "grammar-review",
          label: `Grammar review · ${total} items`,
          correct,
          total,
          source: "grammar/review",
        });
      }
    },
    [review, queue],
  );

  /* The board runs its own seal animation; this adds the XP badge, flying out
     of the button that was pressed. Both are one-shot, and `complete` is a
     no-op on a lesson already paid for. */
  const finish = useCallback(
    (
      source: HTMLElement,
      { flawless, results }: { flawless: boolean; results: ExerciseResult[] },
    ) => {
      playReward();
      localStore.markDone(node.id);
      // Schedule before paying: the XP is once-ever and the schedule is not, so
      // if one of the two is going to be lost to a dropped request it should be
      // the one that can be rebuilt by answering the set again.
      review.record(node.id, results);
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
    [complete, review, node.id, node.title],
  );

  const closeReview = useCallback(() => setReviewing(false), []);
  const boardEl = useCallback(() => boardRef.current, []);

  const board = useMemo<GrammarBoard>(
    () => ({
      node,
      index,
      nodes,
      chapterEnd,
      freeNode,
      missing,
      practice,
      checkpoint,
      reviewing,
      queue,
      boardEl,
      openNode,
      select,
      finish,
      finishCheckpoint,
      finishReview,
      closeReview,
    }),
    [
      node, index, nodes, chapterEnd, freeNode, missing, practice, checkpoint, reviewing,
      queue, boardEl, openNode, select, finish, finishCheckpoint, finishReview,
      closeReview,
    ],
  );

  return (
    <div className="pane grid h-full min-h-0 flex-1 overflow-hidden min-[1120px]:grid-cols-[minmax(0,1fr)_320px]">
      <div ref={boardRef} className="min-h-0 min-w-0" style={{ scrollMarginTop: 12 }}>
        <BoardContext.Provider value={board}>{children}</BoardContext.Provider>
      </div>

      <RoadmapRail
        title="Grammar"
        lessons={nodes}
        review={
          review.signedIn && review.ready ? (
            <ReviewTile due={due} nextDue={nextDue} onOpen={openReview} />
          ) : null
        }
        control={
          <LevelSwitch
            level={level}
            onChange={(next) => {
              setLevel(next);
              // Choosing a level is the reader saying where they are, so the
              // marker moves to the new level's own current node — the first
              // unfinished one at or after its start. Because the road is
              // whole, nothing they had opened has become unreachable.
              const road = roadFor(next);
              const from = startIndexFor(next);
              const open = road.findIndex((n, i) => i >= from && !doneIds.has(n.id));
              const target = road[open === -1 ? road.length - 1 : open];
              if (target) router.replace(`/grammar/${target.id}`);
            }}
          />
        }
        chapters={CHAPTERS}
        /* The rail's own lock already means "not yet" — a node further up the
           road than the reader has walked. A paywalled node reads the same
           way, so it takes the same mark rather than inventing a second one:
           what the reader needs from the rail is which rows they can open, and
           why is the lesson screen's job. */
        extraLocked={(at) => {
          // Nothing is locked while `usePro` is still resolving, or the whole
          // rail greys out for a beat on every load and settles afterwards.
          if (proLoading) return false;
          const n = nodes[at];
          return !!n && !canAccess(isPro, isGrammarNodeFree(n.id, n.kind));
        }}
        foundationBefore={startIndex}
        doneIds={doneIds}
        currentIndex={currentIndex}
        selectedIndex={index}
        onSelect={select}
        onStart={() => select(currentIndex)}
      />
    </div>
  );
}

/** Said when the chapter above a checkpoint is not finished yet. */
export const CHECKPOINT_BLOCKED = { locked: CHECKPOINT_LOCKED, empty: CHECKPOINT_EMPTY };

const localStore = createDoneStore("imora:curriculum:done:v1");
