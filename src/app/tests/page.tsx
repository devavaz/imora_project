import {
  getCambridgeCatalog,
  type BookSummary,
  type TestRow,
} from "@/data/cambridge/queries";
import { TestsClient, type TestItem } from "./tests-client";

function truncate(text: string, max: number) {
  if (text.length <= max) return text;
  return text.slice(0, max).trimEnd() + "…";
}

function buildTestItems(book: BookSummary, test: TestRow): TestItem[] {
  const data = test.data;
  const baseTitle = `${book.title} · Test ${test.test_number}`;
  const items: TestItem[] = [];

  const hrefFull = (skill: string) =>
    `/tests/${skill}?book=${book.id}&test=${test.test_number}`;
  const hrefPart = (skill: string, part: number) =>
    `/tests/${skill}?book=${book.id}&test=${test.test_number}&part=${part}`;
  const idFor = (skill: string, suffix: string) =>
    `${book.id}-${test.test_number}-${skill}-${suffix}`;

  // ─── Reading ─────────────────────────────────────────────────────────
  const readingTitles = data.reading.map((p) => `"${p.title}"`).join(", ");
  items.push({
    id: idFor("reading", "full"),
    title: baseTitle,
    type: "Reading",
    category: "Cambridge",
    part: "Full Test",
    difficulty: "Hard",
    bandRange: "Band 5.0 – 9.0",
    completed: false,
    isPremium: false,
    duration: 60,
    aiTag: "Official Cambridge passages",
    description: readingTitles
      ? `Passages: ${readingTitles}`
      : "3 academic passages, 40 questions.",
    href: hrefFull("reading"),
  });
  data.reading.forEach((passage, idx) => {
    const n = idx + 1;
    const [from, to] = passage.questionRange;
    items.push({
      id: idFor("reading", `part-${n}`),
      title: `${baseTitle} · Passage ${n}`,
      type: "Reading",
      category: "Cambridge",
      part: `Part ${n}` as TestItem["part"],
      difficulty: n === 3 ? "Hard" : n === 2 ? "Medium" : "Easy",
      bandRange: "Band 5.0 – 9.0",
      completed: false,
      isPremium: false,
      duration: 20,
      aiTag: `Passage ${n} only`,
      description: `${passage.title} · Q${from}–${to}.`,
      href: hrefPart("reading", n),
    });
  });

  // ─── Listening ───────────────────────────────────────────────────────
  const listeningContext = data.listening[0]?.context ?? "";
  items.push({
    id: idFor("listening", "full"),
    title: baseTitle,
    type: "Listening",
    category: "Cambridge",
    part: "Full Test",
    difficulty: "Medium",
    bandRange: "Band 5.0 – 9.0",
    completed: false,
    isPremium: false,
    duration: 40,
    aiTag: "Official Cambridge audio",
    description: listeningContext
      ? `Section 1: ${truncate(listeningContext, 110)}`
      : "4 sections, 40 questions.",
    href: hrefFull("listening"),
  });
  data.listening.forEach((section, idx) => {
    const n = idx + 1;
    const [from, to] = section.questionRange;
    items.push({
      id: idFor("listening", `part-${n}`),
      title: `${baseTitle} · Section ${n}`,
      type: "Listening",
      category: "Cambridge",
      part: `Part ${n}` as TestItem["part"],
      difficulty: n >= 3 ? "Hard" : "Medium",
      bandRange: "Band 5.0 – 9.0",
      completed: false,
      isPremium: false,
      duration: 10,
      aiTag: `Section ${n} only`,
      description: `${truncate(section.context || `Section ${n}`, 90)} · Q${from}–${to}.`,
      href: hrefPart("listening", n),
    });
  });

  // ─── Writing ─────────────────────────────────────────────────────────
  items.push({
    id: idFor("writing", "full"),
    title: baseTitle,
    type: "Writing",
    category: "Cambridge",
    part: "Full Test",
    difficulty: "Hard",
    bandRange: "Band 5.0 – 9.0",
    completed: false,
    isPremium: false,
    duration: 60,
    aiTag: "Two writing tasks",
    description: "Task 1 (150 words) + Task 2 (250 words). 60 minutes.",
    href: hrefFull("writing"),
  });
  data.writing.forEach((task, idx) => {
    const n = idx + 1;
    items.push({
      id: idFor("writing", `part-${n}`),
      title: `${baseTitle} · Task ${n}`,
      type: "Writing",
      category: "Cambridge",
      part: `Part ${n}` as TestItem["part"],
      difficulty: n === 2 ? "Hard" : "Medium",
      bandRange: "Band 5.0 – 9.0",
      completed: false,
      isPremium: false,
      duration: n === 1 ? 20 : 40,
      aiTag: `Task ${n} only`,
      description: truncate(task.prompt, 110),
      href: hrefPart("writing", n),
    });
  });

  // ─── Speaking ────────────────────────────────────────────────────────
  items.push({
    id: idFor("speaking", "full"),
    title: baseTitle,
    type: "Speaking",
    category: "Cambridge",
    part: "Full Test",
    difficulty: "Medium",
    bandRange: "Band 5.0 – 9.0",
    completed: false,
    isPremium: false,
    duration: 15,
    aiTag: "Three speaking parts",
    description: "Parts 1, 2, 3 — interviewer-led discussion. ~15 minutes.",
    href: hrefFull("speaking"),
  });
  data.speaking.forEach((part, idx) => {
    const n = idx + 1;
    const summary =
      part.cueCard?.split("\n")[0] ??
      part.questions[0] ??
      part.topic;
    items.push({
      id: idFor("speaking", `part-${n}`),
      title: `${baseTitle} · Part ${n}`,
      type: "Speaking",
      category: "Cambridge",
      part: `Part ${n}` as TestItem["part"],
      difficulty: n === 3 ? "Hard" : "Medium",
      bandRange: "Band 5.0 – 9.0",
      completed: false,
      isPremium: false,
      duration: n === 1 ? 5 : n === 2 ? 4 : 6,
      aiTag: `Part ${n} — ${part.topic}`,
      description: truncate(summary, 110),
      href: hrefPart("speaking", n),
    });
  });

  return items;
}

export default async function TestsPage() {
  const { books, tests } = await getCambridgeCatalog();

  const booksById = new Map<string, BookSummary>(books.map((b) => [b.id, b]));
  const items: TestItem[] = [];
  for (const row of tests) {
    const book = booksById.get(row.book_id);
    if (!book) continue;
    items.push(...buildTestItems(book, row));
  }

  return <TestsClient tests={items} />;
}
