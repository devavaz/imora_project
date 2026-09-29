import "server-only";

import { taskTypeContent, type TaskTypeContent } from "@/data/drills/productive/session";
import { taskTypes, type TaskType } from "@/data/drills/productive/task-types";

/**
 * The Writing step of the daily Challenge: which question type a day practises.
 *
 * Task 1 and Task 2 alternate — odd days a chart, even days an essay — and each
 * rotates through its own types, so twelve types come round in a fortnight and
 * a reader never writes two essays in a row. The run itself is the type's
 * drill page run (`task-player.tsx`), topic dealt by its reel, Task 2 cut short
 * for a daily step (`short`).
 */
export function writingTypeForDay(day: number): TaskType {
  const d = Math.max(1, Math.floor(day));
  const one = taskTypes(1);
  const two = taskTypes(2);
  return d % 2 === 1 ? one[((d - 1) / 2) % one.length]! : two[(d / 2 - 1) % two.length]!;
}

export async function getDailyWriting(day: number): Promise<{ day: number; type: TaskType; content: TaskTypeContent }> {
  const type = writingTypeForDay(day);
  return { day, type, content: await taskTypeContent(type.task, type.slug) };
}
