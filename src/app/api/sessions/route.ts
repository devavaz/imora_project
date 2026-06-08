import { NextResponse } from "next/server";
import { adminAuth, adminDb } from "@/lib/firebase/admin";
import { cookies } from "next/headers";
import { FieldValue } from "firebase-admin/firestore";
import { callerKey, checkRateLimit } from "@/lib/rate-limit";

const XP_PER_CORRECT = 10;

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

// POST /api/sessions — save a completed practice session
export async function POST(request: Request) {
  const user = await getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  // 30 sessions / 5 min per user. A real session takes minutes; anything tighter is abuse.
  const limited = checkRateLimit(callerKey(request, user.uid), {
    scope: "sessions.post",
    limit: 30,
    windowMs: 5 * 60_000,
  });
  if (limited) return limited;

  try {
    const body = await request.json();
    const { mode, topic, total_questions, correct_count, time_spent_seconds, module, band_estimate, source, activity_type } = body;

    if (
      typeof correct_count !== "number" ||
      typeof total_questions !== "number" ||
      !Number.isInteger(correct_count) ||
      !Number.isInteger(total_questions) ||
      correct_count < 0 ||
      total_questions < 0 ||
      correct_count > total_questions ||
      total_questions > 200
    ) {
      return NextResponse.json({ error: "Invalid session data" }, { status: 400 });
    }

    // Optional IELTS fields (sent by the exam shells). band_estimate is the
    // estimated band (0–9); module is the skill ("listening"/"reading"/…).
    const hasBand =
      typeof band_estimate === "number" && band_estimate >= 0 && band_estimate <= 9;

    const xp_earned = correct_count * XP_PER_CORRECT;

    await adminDb.collection("practice_sessions").add({
      user_id: user.uid,
      mode,
      topic,
      total_questions,
      correct_count,
      xp_earned,
      time_spent_seconds: time_spent_seconds || 0,
      ...(typeof module === "string" && module ? { module } : {}),
      ...(hasBand ? { band_estimate } : {}),
      ...(typeof source === "string" && source ? { source } : {}),
      ...(typeof activity_type === "string" && activity_type ? { activity_type } : {}),
      completed_at: new Date().toISOString()
    });

    const userRef = adminDb.collection("profiles").doc(user.uid);
    const today = new Date().toISOString().split("T")[0];

    // Only update XP and last_active_date — streak is managed exclusively by /api/profile/daily
    // to avoid conflicting logic (streak freezes, 3-problem requirement, etc.)
    await userRef.set(
      {
        xp: FieldValue.increment(xp_earned),
        last_active_date: today,
      },
      { merge: true }
    );

    return NextResponse.json({ ok: true, xp_earned });
  } catch (error) {
    return NextResponse.json({ error: (error as Error).message }, { status: 500 });
  }
}

// GET /api/sessions — fetch user's session history
export async function GET(req: Request) {
  const user = await getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const limited = checkRateLimit(callerKey(req, user.uid), {
    scope: "sessions.get",
    limit: 60,
    windowMs: 60_000,
  });
  if (limited) return limited;

  try {
    const snapshot = await adminDb
      .collection("practice_sessions")
      .where("user_id", "==", user.uid)
      .orderBy("completed_at", "desc")
      .limit(50)
      .get();

    const data = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
    return NextResponse.json(data);
  } catch (error) {
    return NextResponse.json({ error: (error as Error).message }, { status: 500 });
  }
}
