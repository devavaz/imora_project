import type { QuestionItem } from "@/data/cambridge/types";
import type { Drill } from "@/data/drills/types";

/**
 * Strip secrets from a drill before it reaches the browser.
 * Answers (and listening transcripts) come back from POST /api/drills/submit.
 *
 * `evidence` goes with them. It is the verbatim excerpt the answer turns on,
 * and for `matching_information` or `matching_headings` that excerpt *is* the
 * answer — locating it in the passage is one Ctrl-F. It used to ride down with
 * the questions because the renderer highlights it after a check; it now comes
 * back from submit alongside the key, so review is unchanged and the drill
 * payload carries nothing that settles a question.
 */
export function forClientDrill(drill: Drill): Drill {
  const stripItems = (items: QuestionItem[] = []): QuestionItem[] =>
    items.map((item) => {
      if (!("answer" in item) && item.evidence === undefined) return item;
      const rest = { ...item } as QuestionItem & { answer?: unknown };
      delete rest.answer;
      delete rest.evidence;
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
