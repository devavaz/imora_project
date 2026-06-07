import { NextResponse } from "next/server";
import { adminAuth, adminDb } from "@/lib/firebase/admin";
import { cookies } from "next/headers";
import { FieldValue } from "firebase-admin/firestore";

export const dynamic = "force-dynamic";

// XP granted the first time a curriculum lesson is completed.
const XP_PER_LESSON = 25;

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

// GET /api/courses/lesson-progress — the user's completion map ("skill/course/lesson": true)
export async function GET() {
  const user = await getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  try {
    const snap = await adminDb.collection("profiles").doc(user.uid).get();
    const progress = (snap.exists ? snap.data()?.courseProgress : null) || {};
    return NextResponse.json({ progress });
  } catch (error) {
    return NextResponse.json({ error: (error as Error).message }, { status: 500 });
  }
}

// POST /api/courses/lesson-progress — mark one lesson complete (idempotent; XP granted once)
export async function POST(request: Request) {
  const user = await getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  try {
    const { skill, course, lesson } = await request.json();
    if (
      typeof skill !== "string" ||
      typeof course !== "string" ||
      typeof lesson !== "string" ||
      !skill || !course || !lesson
    ) {
      return NextResponse.json({ error: "Missing fields" }, { status: 400 });
    }

    const key = `${skill}/${course}/${lesson}`;
    const today = new Date().toISOString().split("T")[0];
    const profileRef = adminDb.collection("profiles").doc(user.uid);
    const dailyRef = profileRef.collection("dailyActivity").doc(today);

    let xpEarned = 0;
    let firstTime = false;

    await adminDb.runTransaction(async (tx) => {
      const snap = await tx.get(profileRef);
      const cp = (snap.exists ? snap.data()?.courseProgress : null) || {};
      if (cp[key]) return; // already done — no double XP

      firstTime = true;
      xpEarned = XP_PER_LESSON;

      tx.set(
        profileRef,
        {
          courseProgress: { [key]: true },
          xp: FieldValue.increment(XP_PER_LESSON),
          completedLessons: FieldValue.increment(1),
          last_active_date: today,
        },
        { merge: true },
      );
      tx.set(dailyRef, { lessonsCompleted: FieldValue.increment(1), date: today }, { merge: true });
    });

    return NextResponse.json({ ok: true, firstTime, xpEarned });
  } catch (error) {
    return NextResponse.json({ error: (error as Error).message }, { status: 500 });
  }
}
