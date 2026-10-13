/**
 * Build the /tests hub card list once and cache it.
 * Free/Pro badges are catalog-derived (`isPremium`); live Pro status is applied
 * client-side via usePro — so this payload is fully shareable across users.
 */

import {
  getCambridgeCatalogSummaries,
  type BookSummary,
  type SummaryRow,
} from "@/data/cambridge/queries";
import { getFreeTestPacks } from "@/lib/pro/server";
import { bookCategory, packKey } from "@/lib/pro/access";
import { cached } from "@/lib/content-cache";
import type { QuestionGroup, QuestionItem } from "@/data/cambridge/types";
import type { TestItem, MockTestItem } from "./tests-client";

// Production: 1h (match catalog). Dev bypasses entirely via content-cache.
const HUB_TTL_MS = 60 * 60 * 1000;

function truncate(text: string | null | undefined, max: number) {
  if (!text) return "";
  if (text.length <= max) return text;
  return text.slice(0, max).trimEnd() + "…";
}

function questionNumbers(groups: QuestionGroup[]): number[] {
  return groups
    .flatMap((g) => g.items.map((i: QuestionItem & { id?: number }) => i.id ?? i.number))
    .filter((x): x is number => typeof x === "number")
    .sort((a, b) => a - b);
}

function buildTestItems(
  book: BookSummary,
  test: SummaryRow,
  displayNumber: number | undefined,
  isPremium: boolean,
): TestItem[] {
  const data = test.data;
  const testNumber = displayNumber ?? test.test_number;
  const baseTitle = `${book.title} · Test ${testNumber}`;
  const items: TestItem[] = [];
  const cat = bookCategory(book.id);

  const hrefFull = (skill: string) =>
    skill === "speaking"
      ? `/tests/${skill}?book=${book.id}&test=${test.test_number}`
      : `/tests/${skill}/${book.id}/${test.test_number}`;
  const hrefPart = (skill: string, part: number) =>
    skill === "speaking"
      ? `/tests/${skill}?book=${book.id}&test=${test.test_number}&part=${part}`
      : `/tests/${skill}/${book.id}/${test.test_number}?part=${part}`;
  const idFor = (skill: string, suffix: string) =>
    `${book.id}-${test.test_number}-${skill}-${suffix}`;

  const source = `${book.id}/test-${test.test_number}`;
  const keyFor = (module: string, activityType: string) =>
    `${module}:${source}:${activityType}`;

  const withMeta = (
    item: Omit<TestItem, "testNumber" | "bookTitle">,
  ): TestItem => ({
    ...item,
    testNumber,
    bookTitle: book.title,
  });

  const hasReading = (data.reading ?? []).length > 0;
  if (hasReading) {
    const readingTitles = (data.reading ?? []).map((p) => `"${p.title}"`).join(", ");
    items.push(
      withMeta({
        id: idFor("reading", "full"),
        title: baseTitle,
        type: "Reading",
        category: cat,
        part: "Full Test",
        difficulty: "Hard",
        bandRange: "Band 5.0 – 9.0",
        isPremium,
        duration: 60,
        aiTag: "Official Cambridge passages",
        description: readingTitles
          ? `Passages: ${readingTitles}`
          : "3 academic passages, 40 questions.",
        href: hrefFull("reading"),
        sessionKey: keyFor("reading", "full"),
      }),
    );
    (data.reading ?? []).forEach((passage, idx) => {
      const n = idx + 1;
      const qr = passage.questionRange ?? (() => {
        const ids = questionNumbers(passage.groups ?? []);
        return ids.length ? [ids[0], ids[ids.length - 1]] : [1, 13];
      })();
      const [from, to] = qr;
      items.push(
        withMeta({
          id: idFor("reading", `part-${n}`),
          title: `${baseTitle} · Passage ${n}`,
          type: "Reading",
          category: cat,
          part: `Part ${n}` as TestItem["part"],
          difficulty: n === 3 ? "Hard" : n === 2 ? "Medium" : "Easy",
          bandRange: "Band 5.0 – 9.0",
          isPremium,
          duration: 20,
          aiTag: `Passage ${n} only`,
          description: `${passage.title} · Q${from}–${to}.`,
          href: hrefPart("reading", n),
          sessionKey: keyFor("reading", `passage-${n}`),
        }),
      );
    });
  }

  const hasListening = (data.listening ?? []).some((s) => s.audioUrl);
  if (hasListening) {
    const listeningContext = data.listening?.[0]?.context ?? "";
    items.push(
      withMeta({
        id: idFor("listening", "full"),
        title: baseTitle,
        type: "Listening",
        category: cat,
        part: "Full Test",
        difficulty: "Medium",
        bandRange: "Band 5.0 – 9.0",
        isPremium,
        duration: 40,
        aiTag: "Official Cambridge audio",
        description: listeningContext
          ? `Section 1: ${truncate(listeningContext, 110)}`
          : "4 sections, 40 questions.",
        href: hrefFull("listening"),
        sessionKey: keyFor("listening", "full"),
      }),
    );
    (data.listening ?? []).forEach((section, idx) => {
      const n = idx + 1;
      const lqr = section.questionRange ?? (() => {
        const ids = questionNumbers(section.groups ?? []);
        return ids.length ? [ids[0], ids[ids.length - 1]] : [(n - 1) * 10 + 1, n * 10];
      })();
      const [from, to] = lqr;
      items.push(
        withMeta({
          id: idFor("listening", `part-${n}`),
          title: `${baseTitle} · Section ${n}`,
          type: "Listening",
          category: cat,
          part: `Part ${n}` as TestItem["part"],
          difficulty: n >= 3 ? "Hard" : "Medium",
          bandRange: "Band 5.0 – 9.0",
          isPremium,
          duration: 10,
          aiTag: `Section ${n} only`,
          description: `${truncate(section.context || `Section ${n}`, 90)} · Q${from}–${to}.`,
          href: hrefPart("listening", n),
          sessionKey: keyFor("listening", `section-${n}`),
        }),
      );
    });
  }

  const writingTasks = Array.isArray(data.writing)
    ? data.writing
    : Object.values(data.writing ?? {});
  if (hasWritingPrompts(writingTasks)) {
    items.push(
      withMeta({
        id: idFor("writing", "full"),
        title: baseTitle,
        type: "Writing",
        category: cat,
        part: "Full Test",
        difficulty: "Hard",
        bandRange: "Band 5.0 – 9.0",
        isPremium,
        duration: 60,
        aiTag: "Two writing tasks",
        description: "Task 1 (150 words) + Task 2 (250 words). 60 minutes.",
        href: hrefFull("writing"),
        sessionKey: keyFor("writing", "full"),
      }),
    );
    writingTasks.forEach(
      (rawTask, idx) => {
        const task = rawTask as { prompt?: string; instruction?: string };
        const n = idx + 1;
        items.push(
          withMeta({
            id: idFor("writing", `part-${n}`),
            title: `${baseTitle} · Task ${n}`,
            type: "Writing",
            category: cat,
            part: `Part ${n}` as TestItem["part"],
            difficulty: n === 2 ? "Hard" : "Medium",
            bandRange: "Band 5.0 – 9.0",
            isPremium,
            duration: n === 1 ? 20 : 40,
            aiTag: `Task ${n} only`,
            description: truncate(task.prompt ?? task.instruction ?? `Task ${n}`, 110),
            href: hrefPart("writing", n),
            sessionKey: keyFor("writing", `academic-task-${n}`),
          }),
        );
      },
    );
  }

  if ((data.speaking ?? []).length > 0) {
    items.push(
      withMeta({
        id: idFor("speaking", "full"),
        title: baseTitle,
        type: "Speaking",
        category: cat,
        part: "Full Test",
        difficulty: "Medium",
        bandRange: "Band 5.0 – 9.0",
        isPremium,
        duration: 15,
        aiTag: "Three speaking parts",
        description: "Parts 1, 2, 3 — interviewer-led discussion. ~15 minutes.",
        href: hrefFull("speaking"),
        sessionKey: keyFor("speaking", "full"),
      }),
    );
    (data.speaking ?? []).forEach((part, idx) => {
      const n = idx + 1;
      const summary =
        part.cueCard?.split("\n")[0] ?? part.questions?.[0] ?? part.topic;
      items.push(
        withMeta({
          id: idFor("speaking", `part-${n}`),
          title: `${baseTitle} · Part ${n}`,
          type: "Speaking",
          category: cat,
          part: `Part ${n}` as TestItem["part"],
          difficulty: n === 3 ? "Hard" : "Medium",
          bandRange: "Band 5.0 – 9.0",
          isPremium,
          duration: n === 1 ? 5 : n === 2 ? 4 : 6,
          aiTag: `Part ${n} — ${part.topic}`,
          description: truncate(summary ?? `Part ${n}`, 110),
          href: hrefPart("speaking", n),
          sessionKey: keyFor("speaking", `part-${n}`),
        }),
      );
    });
  }

  return items;
}

/**
 * A writing section with something to write about.
 *
 * The reading-only books (`readingOnly`, `skills: ["reading"]`) carry two
 * placeholder tasks with an empty `prompt`, the same way they carry four
 * listening sections with no `audioUrl`. Listening was already gated on the
 * audio; writing was gated on the array's length, so twenty tests were listed
 * under Writing — some of them free — and opened on a blank question.
 */
function hasWritingPrompts(tasks: readonly unknown[]): boolean {
  return (
    tasks.length > 0 &&
    tasks.every((t) => {
      const task = t as { prompt?: string; instruction?: string } | null;
      return ((task?.prompt ?? task?.instruction ?? "") as string).trim().length > 0;
    })
  );
}

/** Newest Cambridge books first (19 → 1). Tests within a book stay ascending. */
function bookNum(id: string) {
  return parseInt(id.replace("cambridge-", ""), 10) || 0;
}

/** A test qualifies for a full mock only if it has all three timed sections. */
function qualifiesForMock(data: SummaryRow["data"]): boolean {
  const listening = data.listening ?? [];
  const reading = data.reading ?? [];
  const writing = Array.isArray(data.writing)
    ? data.writing
    : Object.values(data.writing ?? {});
  return (
    listening.length === 4 &&
    listening.every((s) => !!s.audioUrl) &&
    reading.length === 3 &&
    writing.length === 2 &&
    hasWritingPrompts(writing)
  );
}

export async function getTestsHubItems(): Promise<TestItem[]> {
  return cached(
    "tests:hub-items",
    async () => {
      const [{ books, tests }, freePacks] = await Promise.all([
        getCambridgeCatalogSummaries(),
        getFreeTestPacks(),
      ]);

      const booksById = new Map<string, BookSummary>(books.map((b) => [b.id, b]));
      const items: TestItem[] = [];
      const sorted = [...tests].sort((a, b) =>
        bookNum(a.book_id) !== bookNum(b.book_id)
          ? bookNum(b.book_id) - bookNum(a.book_id)
          : a.test_number - b.test_number,
      );

      const bookCounter = new Map<string, number>();
      for (const row of sorted) {
        const book = booksById.get(row.book_id);
        if (!book) continue;
        const seq = (bookCounter.get(row.book_id) ?? 0) + 1;
        bookCounter.set(row.book_id, seq);
        const isPremium = !freePacks.has(packKey(row.book_id, row.test_number));
        items.push(...buildTestItems(book, row, seq, isPremium));
      }
      return items;
    },
    HUB_TTL_MS,
    ["cambridge-content", "tests-hub"],
  );
}

/**
 * One "Full Mock" card per test that has all three timed sections — the entries
 * shown under the /tests "Full Mock" tab. Linked to `/tests/mock/<book>/<test>`.
 */
export async function getMockTestItems(): Promise<MockTestItem[]> {
  return cached(
    "tests:mock-items",
    async () => {
      const [{ books, tests }, freePacks] = await Promise.all([
        getCambridgeCatalogSummaries(),
        getFreeTestPacks(),
      ]);

      const booksById = new Map<string, BookSummary>(books.map((b) => [b.id, b]));
      const sorted = [...tests].sort((a, b) =>
        bookNum(a.book_id) !== bookNum(b.book_id)
          ? bookNum(b.book_id) - bookNum(a.book_id)
          : a.test_number - b.test_number,
      );

      const items: MockTestItem[] = [];
      const bookCounter = new Map<string, number>();
      for (const row of sorted) {
        const book = booksById.get(row.book_id);
        if (!book) continue;
        const seq = (bookCounter.get(row.book_id) ?? 0) + 1;
        bookCounter.set(row.book_id, seq);
        if (!qualifiesForMock(row.data)) continue;
        const isPremium = !freePacks.has(packKey(row.book_id, row.test_number));
        items.push({
          id: `${row.book_id}-${row.test_number}-mock`,
          bookId: row.book_id,
          testNumber: seq,
          title: `${book.title} · Test ${seq}`,
          bookTitle: book.title,
          category: bookCategory(book.id),
          href: `/tests/mock/${row.book_id}/${row.test_number}`,
          isPremium,
          sessionKey: `mock:${row.book_id}/test-${row.test_number}:full`,
        });
      }
      return items;
    },
    HUB_TTL_MS,
    ["cambridge-content", "tests-hub"],
  );
}
