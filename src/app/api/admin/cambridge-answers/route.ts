import { NextRequest, NextResponse } from "next/server";
import { adminDb } from "@/lib/firebase/admin";
import { getUser } from "@/lib/auth-server";
import { isAdminUser } from "@/lib/admin";
import type { CambridgeTest, QuestionItem } from "@/data/cambridge/types";

export const dynamic = "force-dynamic";

async function requireAdmin() {
  const user = await getUser({ checkRevoked: true });
  return isAdminUser(user) ? user : null;
}

export interface QuestionRow {
  number: number;
  module: "listening" | "reading";
  sectionNumber: number;
  type: string;
  prompt: string;
  options?: { label: string; text: string }[];
  answer: string;
}

function extractQuestions(test: CambridgeTest): QuestionRow[] {
  const rows: QuestionRow[] = [];

  for (const section of test.listening) {
    for (const group of section.groups) {
      for (const item of group.items as (QuestionItem & { answer?: string })[]) {
        rows.push({
          number: item.number,
          module: "listening",
          sectionNumber: section.number,
          type: group.type,
          prompt: item.prompt ?? "",
          options: item.options,
          answer: item.answer ?? (test.answerKey?.listening?.[item.number] as string) ?? "",
        });
      }
    }
  }

  for (const passage of test.reading) {
    for (const group of passage.groups) {
      for (const item of group.items as (QuestionItem & { answer?: string })[]) {
        rows.push({
          number: item.number,
          module: "reading",
          sectionNumber: passage.number,
          type: group.type,
          prompt: item.prompt ?? "",
          options: item.options,
          answer: item.answer ?? (test.answerKey?.reading?.[item.number] as string) ?? "",
        });
      }
    }
  }

  return rows.sort((a, b) =>
    a.module.localeCompare(b.module) || a.number - b.number,
  );
}

// GET ?bookId=gold-1&testNumber=4  →  questions with current answers
export async function GET(req: NextRequest) {
  if (!(await requireAdmin())) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  const { searchParams } = new URL(req.url);
  const bookId = searchParams.get("bookId");
  const testNumber = parseInt(searchParams.get("testNumber") ?? "");
  if (!bookId || isNaN(testNumber)) {
    return NextResponse.json({ error: "bookId and testNumber required" }, { status: 400 });
  }

  const snap = await adminDb
    .collection("cambridge_tests")
    .where("book_id", "==", bookId)
    .where("test_number", "==", testNumber)
    .limit(1)
    .get();

  if (snap.empty) return NextResponse.json({ error: "Not found" }, { status: 404 });

  const test = snap.docs[0].data().data as CambridgeTest;
  return NextResponse.json({ questions: extractQuestions(test) });
}

// PATCH  { bookId, testNumber, updates: [{module, questionNumber, answer}] }
export async function PATCH(req: NextRequest) {
  if (!(await requireAdmin())) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  const body = await req.json() as {
    bookId: string;
    testNumber: number;
    updates: { module: "listening" | "reading"; questionNumber: number; answer: string }[];
  };

  const { bookId, testNumber, updates } = body;
  if (!bookId || !testNumber || !Array.isArray(updates) || updates.length === 0) {
    return NextResponse.json({ error: "bookId, testNumber, updates[] required" }, { status: 400 });
  }

  const snap = await adminDb
    .collection("cambridge_tests")
    .where("book_id", "==", bookId)
    .where("test_number", "==", testNumber)
    .limit(1)
    .get();

  if (snap.empty) return NextResponse.json({ error: "Not found" }, { status: 404 });

  const docRef = snap.docs[0].ref;
  const test = snap.docs[0].data().data as CambridgeTest;

  for (const { module, questionNumber, answer } of updates) {
    // Update answerKey flat map
    if (!test.answerKey) test.answerKey = { listening: {}, reading: {} };
    if (!test.answerKey[module]) test.answerKey[module] = {};
    if (answer === "") {
      delete (test.answerKey[module] as Record<string, unknown>)[String(questionNumber)];
    } else {
      (test.answerKey[module] as Record<string, unknown>)[String(questionNumber)] = answer;
    }

    // Update embedded item.answer
    const sections = module === "listening" ? test.listening : test.reading;
    for (const section of sections) {
      for (const group of section.groups) {
        for (const item of group.items as (QuestionItem & { answer?: string })[]) {
          if (item.number === questionNumber) {
            item.answer = answer;
          }
        }
      }
    }
  }

  await docRef.update({ data: test });
  return NextResponse.json({ ok: true, updated: updates.length });
}
