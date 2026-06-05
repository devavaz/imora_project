import { NextResponse } from "next/server";
export const dynamic = "force-dynamic";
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

/** GET — fetch all passed checkpoints for the user */
export async function GET() {
  const user = await getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  try {
    const doc = await adminDb
      .collection("users")
      .doc(user.uid)
      .collection("meta")
      .doc("checkpoints")
      .get();

    const passed: string[] = doc.exists ? doc.data()?.passed || [] : [];
    return NextResponse.json({ passed });
  } catch (error) {
    return NextResponse.json({ error: (error as Error).message }, { status: 500 });
  }
}

/** POST — mark a checkpoint as passed */
export async function POST(request: Request) {
  const user = await getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  try {
    const { courseSlug, score, total } = await request.json();

    if (!courseSlug || score == null || total == null) {
      return NextResponse.json({ error: "Missing required fields" }, { status: 400 });
    }

    // Require at least 80% to pass
    if (score / total < 0.8) {
      return NextResponse.json({
        ok: false,
        message: "Score too low to pass",
        score,
        total,
        passed: false,
      });
    }

    const checkpointRef = adminDb
      .collection("users")
      .doc(user.uid)
      .collection("meta")
      .doc("checkpoints");

    const profileRef = adminDb.collection("profiles").doc(user.uid);

    // Check if already passed
    const doc = await checkpointRef.get();
    const alreadyPassed = doc.exists && (doc.data()?.passed || []).includes(courseSlug);

    const batch = adminDb.batch();

    batch.set(
      checkpointRef,
      { passed: FieldValue.arrayUnion(courseSlug) },
      { merge: true }
    );

    if (!alreadyPassed) {
      batch.set(
        profileRef,
        { xp: FieldValue.increment(100) },
        { merge: true }
      );
    }

    await batch.commit();

    return NextResponse.json({
      ok: true,
      message: "Checkpoint passed!",
      score,
      total,
      passed: true,
      xpEarned: alreadyPassed ? 0 : 100,
    });
  } catch (error) {
    return NextResponse.json({ error: (error as Error).message }, { status: 500 });
  }
}
