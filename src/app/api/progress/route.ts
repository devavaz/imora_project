import { NextResponse } from "next/server";
import { adminAuth, adminDb } from "@/lib/firebase/admin";
import { cookies } from "next/headers";
import { FieldValue } from "firebase-admin/firestore";

async function getUser() {
  const cookieStore = await cookies();
  const sessionCookie = cookieStore.get("__session")?.value;
  if (!sessionCookie) return null;
  try {
    const decodedClaims = await adminAuth.verifySessionCookie(sessionCookie, true);
    return decodedClaims;
  } catch {
    return null;
  }
}

// GET /api/progress — fetch user's answered questions
export async function GET() {
  const user = await getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  try {
    const snapshot = await adminDb
      .collection("question_progress")
      .where("user_id", "==", user.uid)
      .orderBy("attempted_at", "desc")
      .get();
      
    const data = snapshot.docs.map(doc => doc.data());
    return NextResponse.json(data);
  } catch (error) {
    return NextResponse.json({ error: (error as Error).message }, { status: 500 });
  }
}

// POST /api/progress — save a question answer
export async function POST(request: Request) {
  const user = await getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  try {
    const body = await request.json();
    const { question_id, correct, time_spent_seconds, topic, subTopic, difficulty } = body;

    await adminDb.collection("question_progress").add({
      user_id: user.uid,
      question_id,
      correct,
      time_spent_seconds,
      topic: topic || null,
      subTopic: subTopic || null,
      difficulty: difficulty || null,
      attempted_at: new Date().toISOString()
    });

    // Increment daily problem count on user profile for streak enforcement
    const today = new Date().toISOString().split("T")[0];
    const dailyRef = adminDb.collection("profiles").doc(user.uid).collection("dailyActivity").doc(today);
    await dailyRef.set({
      problemsSolved: FieldValue.increment(1),
      date: today,
    }, { merge: true });

    return NextResponse.json({ ok: true });
  } catch (error) {
    return NextResponse.json({ error: (error as Error).message }, { status: 500 });
  }
}
