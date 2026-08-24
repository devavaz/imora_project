import type { QuestionItem } from "@/data/cambridge/types";
import type { Drill } from "@/data/drills/types";

/**
 * Strip secrets from a drill before it reaches the browser.
 * Answers (and listening transcripts) come back from POST /api/drills/submit.
 */
export function forClientDrill(drill: Drill): Drill {
  const stripItems = (items: QuestionItem[] = []): QuestionItem[] =>
    items.map((item) => {
      if (!("answer" in item)) return item;
      const rest = { ...item } as QuestionItem & { answer?: unknown };
      delete rest.answer;
      return rest;
    });

  return {
    ...drill,
    answers: {},
    group: {
      ...drill.group,
      items: stripItems(drill.group?.items),
    },
    // A reading drill's passage repeats the question groups; strip their
    // items too, or a per-item `answer` survives on that copy of the group.
    passage: drill.passage
      ? {
          ...drill.passage,
          groups: (drill.passage.groups ?? []).map((group) => ({
            ...group,
            items: stripItems(group.items),
          })),
        }
      : undefined,
    listening: drill.listening
      ? {
          ...drill.listening,
          transcript: undefined,
        }
      : undefined,
  };
}

export function forClientDrills(drills: Drill[]): Drill[] {
  return drills.map(forClientDrill);
}
