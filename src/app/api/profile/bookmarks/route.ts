import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getUser } from "@/lib/auth-server";
import { FieldValue } from "@/lib/db";
import { callerKey, checkRateLimit } from "@/lib/rate-limit";
import { apiError, apiUnauthorized } from "@/lib/api-error";

// GET /api/profile/bookmarks — fetch user's bookmarked questions
export async function GET(req: Request) {
  const user = await getUser();
  if (!user) return apiUnauthorized();
  const limited = await checkRateLimit(callerKey(req, user.uid), {
    scope: "bookmarks.get",
    limit: 40,
    windowMs: 60_000,
  });
  if (limited) return limited;

  try {
    const doc = await db.collection("profiles").doc(user.uid).get();
    const bookmarks = doc.exists ? doc.data()?.bookmarks || [] : [];
    return NextResponse.json(bookmarks);
  } catch (error) {
    return apiError(error, "Could not load bookmarks");
  }
}

// POST /api/profile/bookmarks — add a bookmark
export async function POST(request: Request) {
  const user = await getUser();
  if (!user) return apiUnauthorized();
  const limited = await checkRateLimit(callerKey(request, user.uid), {
    scope: "bookmarks.post",
    limit: 30,
    windowMs: 60_000,
  });
  if (limited) return limited;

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

    await db.collection("profiles").doc(user.uid).update({
      bookmarks: FieldValue.arrayUnion(bookmark),
    });

    return NextResponse.json({ ok: true, bookmark });
  } catch (error) {
    return apiError(error, "Could not save bookmark");
  }
}

// DELETE /api/profile/bookmarks — remove a bookmark
export async function DELETE(request: Request) {
  const user = await getUser();
  if (!user) return apiUnauthorized();
  const limited = await checkRateLimit(callerKey(request, user.uid), {
    scope: "bookmarks.delete",
    limit: 30,
    windowMs: 60_000,
  });
  if (limited) return limited;

  try {
    const { searchParams } = new URL(request.url);
    const questionId = searchParams.get("id");

    if (!questionId) {
      return NextResponse.json({ error: "id parameter required" }, { status: 400 });
    }

    // Fetch current bookmarks and remove the one with matching id
    const doc = await db.collection("profiles").doc(user.uid).get();
    const bookmarks = doc.exists ? doc.data()?.bookmarks || [] : [];
    const updated = bookmarks.filter((b: { id: string | number }) => String(b.id) !== String(questionId));

    await db.collection("profiles").doc(user.uid).update({ bookmarks: updated });

    return NextResponse.json({ ok: true });
  } catch (error) {
    return apiError(error, "Could not remove bookmark");
  }
}
