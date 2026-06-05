import { NextResponse } from "next/server";
import { adminAuth, adminDb } from "@/lib/firebase/admin";
import { cookies } from "next/headers";
import { FieldValue } from "firebase-admin/firestore";

async function getUser() {
  const cookieStore = await cookies();
  const sessionCookie = cookieStore.get("__session")?.value;
  if (!sessionCookie) return null;
  try {
    return await adminAuth.verifySessionCookie(sessionCookie, true);
  } catch {
    return null;
  }
}

// GET /api/profile/bookmarks — fetch user's bookmarked questions
export async function GET() {
  const user = await getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  try {
    const doc = await adminDb.collection("profiles").doc(user.uid).get();
    const bookmarks = doc.exists ? doc.data()?.bookmarks || [] : [];
    return NextResponse.json(bookmarks);
  } catch (error) {
    return NextResponse.json({ error: (error as Error).message }, { status: 500 });
  }
}

// POST /api/profile/bookmarks — add a bookmark
export async function POST(request: Request) {
  const user = await getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  try {
    const body = await request.json();
    const { question_id, subject, question, difficulty } = body;

    if (!question_id) {
      return NextResponse.json({ error: "question_id required" }, { status: 400 });
    }

    const bookmark = {
      id: question_id,
      subject: subject || "General",
      question: question || `Question #${question_id}`,
      difficulty: difficulty || "Medium",
      bookmarked_at: new Date().toISOString(),
    };

    await adminDb.collection("profiles").doc(user.uid).update({
      bookmarks: FieldValue.arrayUnion(bookmark),
    });

    return NextResponse.json({ ok: true, bookmark });
  } catch (error) {
    return NextResponse.json({ error: (error as Error).message }, { status: 500 });
  }
}

// DELETE /api/profile/bookmarks — remove a bookmark
export async function DELETE(request: Request) {
  const user = await getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  try {
    const { searchParams } = new URL(request.url);
    const questionId = searchParams.get("id");

    if (!questionId) {
      return NextResponse.json({ error: "id parameter required" }, { status: 400 });
    }

    // Fetch current bookmarks and remove the one with matching id
    const doc = await adminDb.collection("profiles").doc(user.uid).get();
    const bookmarks = doc.exists ? doc.data()?.bookmarks || [] : [];
    const updated = bookmarks.filter((b: { id: string | number }) => String(b.id) !== String(questionId));

    await adminDb.collection("profiles").doc(user.uid).update({ bookmarks: updated });

    return NextResponse.json({ ok: true });
  } catch (error) {
    return NextResponse.json({ error: (error as Error).message }, { status: 500 });
  }
}
