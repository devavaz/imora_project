/**
 * Writing drills freemium: the first topic of every question type is free,
 * the same rule as the listening and reading drill reels
 * (`FREE_DRILLS_PER_TYPE`), and so is the first marked sample of each type.
 *
 * Pure — the pages decide Pro on the server and call these.
 */
import type { Round } from "@/data/drills/productive/deal";
import type { TaskTypeContent } from "@/data/drills/productive/session";
import { selectFreeDrillIds } from "@/lib/pro/access";

/** The free topic ids of one type: its first topic(s) in authoring order. */
export function freeWritingTopicIds(rounds: readonly Round[]): Set<string> {
  return selectFreeDrillIds(rounds.filter((r) => !r.skill).map((r) => r.id));
}

/**
 * The type's content with every locked topic emptied — id and title kept so
 * the reel can list it with a Pro badge, the chart and questions dropped so
 * they never reach a free reader's browser. The type's own rounds (language,
 * plan, cohesion, examiner, sprint) are part of the free run and stay.
 */
export function freeWritingContent(content: TaskTypeContent): TaskTypeContent {
  const free = freeWritingTopicIds(content.rounds);
  return {
    ...content,
    rounds: content.rounds.map((r) =>
      r.skill || free.has(r.id) ? r : { ...r, visual: undefined, exercises: [] },
    ),
    overviews: Object.fromEntries(Object.entries(content.overviews).filter(([id]) => free.has(id))),
  };
}

/** The first marked sample of each question type. */
export function freeWritingSampleIds(samples: readonly { id: string; type: string }[]): Set<string> {
  const seen = new Set<string>();
  const free = new Set<string>();
  for (const s of samples) {
    if (seen.has(s.type)) continue;
    seen.add(s.type);
    free.add(s.id);
  }
  return free;
}
