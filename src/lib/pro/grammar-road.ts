/**
 * `/grammar` Pro gate — the IELTS grammar road.
 *
 * Not `pro/grammar.ts`: `isFreeGrammarLesson` in `pro/access.ts` already gates
 * *The Road* at `/general/grammar`, which is a different course, and two
 * modules a letter apart is how a gate ends up applied to the wrong one.
 *
 * The free set is per level, and pure: the reader's level is device-local, so
 * the server cannot know which road they are on, but it can know every road's
 * free nodes. A node is free if it is free on *any* road — the alternative is
 * locking a lesson because the reader reached it from a level whose sample it
 * is not, which reads as a bug and is not worth the revenue it protects.
 */
import {
  LEVEL_ORDER,
  roadFor,
  startIndexFor,
  type CurriculumLevel,
} from "@/app/grammar/nodes";
import { isFreeGrammarNode, selectFreeGrammarNodes } from "@/lib/pro/access";

/** Node ids open to everyone: each level's preface plus its first lesson. */
export const FREE_GRAMMAR_NODE_IDS: ReadonlySet<string> = (() => {
  const free = new Set<string>();
  for (const level of LEVEL_ORDER) {
    for (const id of selectFreeGrammarNodes(roadFor(level), startIndexFor(level))) {
      free.add(id);
    }
  }
  return free;
})();

/**
 * The free *lesson* on one level's road — what a paywall on that road offers
 * as the way back. Its preface is free too, but a preface argues for the
 * course rather than teaching any of it, so it is the wrong thing to send
 * someone to when they have just been stopped at a lesson.
 */
export function freeGrammarLessonFor(level: CurriculumLevel): string {
  const road = roadFor(level);
  const free = selectFreeGrammarNodes(road, startIndexFor(level));
  const lesson = road.find((n) => free.has(n.id) && n.chapter !== "start");
  return (lesson ?? road[0]).id;
}

/** Whether this node is readable without Pro. Checkpoints always are. */
export function isGrammarNodeFree(nodeId: string, kind?: string): boolean {
  return isFreeGrammarNode(FREE_GRAMMAR_NODE_IDS, nodeId, kind);
}
