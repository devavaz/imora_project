import LessonSlot from "./lesson-slot";

/**
 * `/grammar` with no lesson chosen.
 *
 * Which lesson a reader should be on is theirs — the first unfinished node at
 * or after their level's start, from a device-local level and a done store
 * that only the browser holds — so the server cannot pick it. The board works
 * it out on mount and replaces the URL with that node's segment; until the
 * segment lands, the slot draws its skeleton. Deep links of the old shape
 * (`/grammar?node=<id>`) are forwarded by the same effect.
 */
export default function GrammarIndexPage() {
  return <LessonSlot nodeId={null} beats={[]} />;
}
