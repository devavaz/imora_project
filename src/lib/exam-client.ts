import type { CambridgeTest, ListeningSection } from "@/data/cambridge/types";

/**
 * Strip secrets from a Cambridge test before it reaches the browser.
 * - Answer keys stay server-side until /api/exams/submit returns them for review.
 * - Listening transcripts stay server-side until submit (same endpoint).
 * Sample writing answers are practice aids — kept (not scoring integrity).
 */
export function forClientExam(test: CambridgeTest): CambridgeTest {
  return {
    ...test,
    answerKey: {
      reading: {},
      listening: {},
    },
    listening: (test.listening ?? []).map(
      (section): ListeningSection => ({
        ...section,
        transcript: "",
      }),
    ) as CambridgeTest["listening"],
  };
}
