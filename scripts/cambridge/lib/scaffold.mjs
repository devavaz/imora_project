/**
 * Empty CambridgeTest skeleton that validates structure and is safe to fill.
 */

export function emptyGroup(lo, hi, type = "short_answer") {
  const items = [];
  for (let n = lo; n <= hi; n++) {
    items.push({ number: n, prompt: "MISSING" });
  }
  return {
    range: [lo, hi],
    type,
    instructions: "MISSING",
    items,
  };
}

export function scaffoldTest(bookId, testNumber) {
  const n = Number(testNumber);
  return {
    bookId,
    testNumber: n,
    reading: [
      {
        number: 1,
        title: "MISSING",
        paragraphs: [{ text: "MISSING" }],
        questionRange: [1, 13],
        groups: [emptyGroup(1, 13)],
      },
      {
        number: 2,
        title: "MISSING",
        paragraphs: [{ text: "MISSING" }],
        questionRange: [14, 26],
        groups: [emptyGroup(14, 26)],
      },
      {
        number: 3,
        title: "MISSING",
        paragraphs: [{ text: "MISSING" }],
        questionRange: [27, 40],
        groups: [emptyGroup(27, 40)],
      },
    ],
    listening: [1, 2, 3, 4].map((sec) => ({
      number: sec,
      context: "MISSING",
      audioUrl: `/cambridge/${bookId}/test-${n}/listening-section-${sec}.mp3`,
      transcript: "TODO",
      questionRange: [sec * 10 - 9, sec * 10],
      groups: [emptyGroup(sec * 10 - 9, sec * 10)],
    })),
    writing: [
      {
        number: 1,
        recommendedTime: "20 minutes",
        wordCount: "at least 150 words",
        prompt: "MISSING",
        imageUrl: `/cambridge/${bookId}/test-${n}/writing-task-1.png`,
      },
      {
        number: 2,
        recommendedTime: "40 minutes",
        wordCount: "at least 250 words",
        prompt: "MISSING",
      },
    ],
    speaking: [
      { number: 1, topic: "MISSING", questions: ["MISSING"] },
      { number: 2, topic: "MISSING", cueCard: "MISSING", questions: [] },
      { number: 3, topic: "MISSING", questions: ["MISSING"] },
    ],
    answerKey: {
      reading: Object.fromEntries(
        Array.from({ length: 40 }, (_, i) => [String(i + 1), "MISSING"]),
      ),
      listening: Object.fromEntries(
        Array.from({ length: 40 }, (_, i) => [String(i + 1), "MISSING"]),
      ),
    },
  };
}

export function scaffoldBook(bookId, title, publishedYear, testNumbers = [1, 2, 3, 4]) {
  return {
    id: bookId,
    title: title || bookId,
    publishedYear: publishedYear || new Date().getFullYear(),
    testNumbers,
  };
}
