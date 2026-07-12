import type { Metadata } from "next";
import { Suspense } from "react";

export const metadata: Metadata = {
  title: "IELTS Mock Tests — Cambridge Practice Papers",
  description:
    "Take full-length IELTS mock tests using authentic Cambridge practice papers. Covers Academic Listening, Reading, Writing, and Speaking under real exam conditions.",
  alternates: { canonical: "https://get9.uz/tests" },
  openGraph: {
    title: "IELTS Mock Tests — Cambridge Practice Papers | Get9",
    description:
      "Full-length IELTS mock tests with Cambridge materials. Simulate the real exam, track your band score, and identify weak areas.",
    url: "https://get9.uz/tests",
  },
};
import {
  getCambridgeCatalogSummaries,
  type BookSummary,
  type SummaryRow,
} from "@/data/cambridge/queries";
import { getFreeTestPacks } from "@/lib/pro/server";
import { bookCategory, packKey } from "@/lib/pro/access";
import { TestsClient, type TestItem } from "./tests-client";
import type { QuestionGroup, QuestionItem } from "@/data/cambridge/types";

// Dynamic render so the build doesn't need a live Firestore connection.
// The in-process content-cache (1-hour TTL) still limits Firestore round-trips
// per serverless instance.
export const dynamic = "force-dynamic";

function truncate(text: string | null | undefined, max: number) {
  if (!text) return "";
  if (text.length <= max) return text;
  return text.slice(0, max).trimEnd() + "…";
}

// Sorted question numbers across all groups. Some older JSON files carry `id`
// instead of `number` on question items, so accept either.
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
  const baseTitle = `${book.title} · Test ${displayNumber ?? test.test_number}`;
  const items: TestItem[] = [];
  const cat = bookCategory(book.id);

  // Reading/listening/writing exams are statically generated path routes
  // (instant, prefetchable). Speaking still reads its params client-side.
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

  // Completion key mirroring exactly what the exam records
  // (module:source:activityType) — see src/app/tests/(exam)/*/recordPracticeSession.
  const source = `${book.id}/test-${test.test_number}`;
  const keyFor = (module: string, activityType: string) =>
    `${module}:${source}:${activityType}`;

  // ─── Reading ─────────────────────────────────────────────────────────
  const hasReading = (data.reading ?? []).length > 0;
  if (hasReading) {
  const readingTitles = (data.reading ?? []).map((p) => `"${p.title}"`).join(", ");
  items.push({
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
  });
  (data.reading ?? []).forEach((passage, idx) => {
    const n = idx + 1;
    const qr = passage.questionRange ?? (() => {
      const ids = questionNumbers(passage.groups ?? []);
      return ids.length ? [ids[0], ids[ids.length - 1]] : [1, 13];
    })();
    const [from, to] = qr;
    items.push({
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
    });
  });
  } // end hasReading

  // ─── Listening ─────────────────────────────────────────────── (skip stubs)
  const hasListening = (data.listening ?? []).some((s) => s.audioUrl);
  if (!hasListening) return items;

  const listeningContext = data.listening?.[0]?.context ?? "";
  items.push({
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
  });
  (data.listening ?? []).forEach((section, idx) => {
    const n = idx + 1;
    const lqr = section.questionRange ?? (() => {
      const ids = questionNumbers(section.groups ?? []);
      return ids.length ? [ids[0], ids[ids.length - 1]] : [(n - 1) * 10 + 1, n * 10];
    })();
    const [from, to] = lqr;
    items.push({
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
    });
  });

  // ─── Writing ─────────────────────────────────────────────────────────
  items.push({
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
  });
  (Array.isArray(data.writing) ? data.writing : Object.values(data.writing ?? {})).forEach((rawTask, idx) => {
    const task = rawTask as { prompt?: string; instruction?: string };
    const n = idx + 1;
    items.push({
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
    });
  });

  // ─── Speaking ────────────────────────────────────────────────────────
  items.push({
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
  });
  (data.speaking ?? []).forEach((part, idx) => {
    const n = idx + 1;
    const summary =
      part.cueCard?.split("\n")[0] ??
      part.questions?.[0] ??
      part.topic;
    items.push({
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
    });
  });

  return items;
}

export default async function TestsPage() {
  // Summaries + free packs both come from the small book-index read (shared
  // in-process cache), so this page no longer downloads full test docs.
  const [{ books, tests }, freePacks] = await Promise.all([
    getCambridgeCatalogSummaries(),
    getFreeTestPacks(),
  ]);

  const booksById = new Map<string, BookSummary>(books.map((b) => [b.id, b]));
  const items: TestItem[] = [];
  const bookNum = (id: string) => parseInt(id.replace("cambridge-", ""), 10) || 0;
  const sorted = [...tests].sort((a, b) =>
    bookNum(a.book_id) !== bookNum(b.book_id)
      ? bookNum(a.book_id) - bookNum(b.book_id)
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

  return (
    <Suspense>
      <TestsClient tests={items} />
    </Suspense>
  );
}
