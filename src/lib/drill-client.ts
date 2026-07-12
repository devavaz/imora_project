import type { Drill } from "@/data/drills/types";

/**
 * Strip secrets from a drill before it reaches the browser.
 * Answers (and listening transcripts) come back from POST /api/drills/submit.
 */
export function forClientDrill(drill: Drill): Drill {
  return {
    ...drill,
    answers: {},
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
