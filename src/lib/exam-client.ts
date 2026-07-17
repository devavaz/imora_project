import type {
  CambridgeTest,
  ListeningSection,
  QuestionGroup,
  QuestionItem,
  ReadingPassage,
} from "@/data/cambridge/types";

/**
 * Strip secrets from a Cambridge test before it reaches the browser.
 * - Answer keys stay server-side until /api/exams/submit returns them for review.
 * - Listening transcripts stay server-side until submit (same endpoint).
 * - Per-item `answer` fields (legacy seed data) are never sent to the client.
 * Sample writing answers are practice aids — kept (not scoring integrity).
 */

type ItemWithAnswer = QuestionItem & { answer?: unknown };

function stripItemAnswers(items: QuestionItem[]): QuestionItem[] {
  return items.map((item) => {
    if (!("answer" in (item as ItemWithAnswer))) return item;
    const rest = { ...(item as ItemWithAnswer) };
    delete rest.answer;
    return rest;
  });
}

function stripGroupAnswers(group: QuestionGroup): QuestionGroup {
  return {
    ...group,
    items: stripItemAnswers(group.items ?? []),
  };
}

function stripReading(passages: ReadingPassage[]): ReadingPassage[] {
  return passages.map((p) => ({
    ...p,
    groups: (p.groups ?? []).map(stripGroupAnswers),
  }));
}

function stripListening(sections: ListeningSection[]): ListeningSection[] {
  return sections.map((section) => ({
    ...section,
    transcript: "",
    groups: (section.groups ?? []).map(stripGroupAnswers),
  }));
}

export function forClientExam(test: CambridgeTest): CambridgeTest {
  return {
    ...test,
    answerKey: {
      reading: {},
      listening: {},
    },
    reading: stripReading(test.reading ?? []) as CambridgeTest["reading"],
    listening: stripListening(test.listening ?? []) as CambridgeTest["listening"],
  };
}
