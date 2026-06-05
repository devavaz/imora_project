import { NextResponse } from "next/server";
export const dynamic = "force-dynamic";
import { adminAuth, adminDb } from "@/lib/firebase/admin";
import { cookies } from "next/headers";
import { FieldValue } from "firebase-admin/firestore";
import { getCourse, getLesson, getAdjacentLessons } from "@/lib/courses";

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

export async function GET(request: Request) {
  const user = await getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  try {
    const snapshot = await adminDb
      .collection("users")
      .doc(user.uid)
      .collection("courses")
      .orderBy("lastAccessedAt", "desc")
      .limit(1)
      .get();
      
    if (snapshot.empty) {
      return NextResponse.json({ course: null });
    }

    const progressData = snapshot.docs[0].data();
    const course = getCourse(progressData.courseSlug);
    
    if (!course) {
      return NextResponse.json({ course: progressData }); // fallback
    }

    const currentLesson = getLesson(progressData.courseSlug, progressData.lastLessonSlug);
    const adjacent = getAdjacentLessons(progressData.courseSlug, progressData.lastLessonSlug);

    // Calculate progress
    const completedCount = progressData.completedLessons?.length || 0;
    const totalCount = course.lessons.length;
    const progressPercent = Math.round((completedCount / totalCount) * 100);
    const remainingLessons = totalCount - completedCount;

    // Convert Firestore timestamp to ISO string for the client
    const lastAccessedAt = progressData.lastAccessedAt?.toDate?.()
      ? progressData.lastAccessedAt.toDate().toISOString()
      : null;

    return NextResponse.json({
      course: {
        ...progressData,
        courseTitle: course.title,
        lessonTitle: currentLesson?.title || "Next Lesson",
        lessonDuration: currentLesson?.duration || null,
        progressPercent,
        completedCount,
        totalCount,
        remainingLessons,
        lastAccessedAt,
        nextLesson: adjacent.next ? {
          slug: adjacent.next.lessonSlug,
          title: adjacent.next.title,
        } : null,
      }
    });
  } catch (error) {
    return NextResponse.json({ error: (error as Error).message }, { status: 500 });
  }
}

export async function POST(request: Request) {
  const user = await getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  try {
    const body = await request.json();
    const { action, courseSlug, lessonSlug } = body;

    if (!courseSlug || !lessonSlug || !action) {
      return NextResponse.json({ error: "Missing required fields" }, { status: 400 });
    }

    const courseRef = adminDb.collection("users").doc(user.uid).collection("courses").doc(courseSlug);

    if (action === "start_lesson") {
      // Create or update course progress
      await courseRef.set({
        courseSlug,
        lastLessonSlug: lessonSlug,
        lastAccessedAt: FieldValue.serverTimestamp(),
      }, { merge: true });
      
      return NextResponse.json({ ok: true, message: "Lesson started" });
    } 
    else if (action === "complete_lesson") {
      // Check if already completed to prevent XP farming
      const courseDoc = await courseRef.get();
      const courseData = courseDoc.exists ? courseDoc.data() : null;
      const alreadyCompleted = courseData?.completedLessons?.includes(lessonSlug);
      const wasAlreadyCourseComplete = courseData?.completedAt != null;

      if (!alreadyCompleted) {
        // Compute whether the course will be complete after this lesson — locally, no re-read needed
        const course = getCourse(courseSlug);
        const updatedCompleted = [...(courseData?.completedLessons || []), lessonSlug];
        const courseCompleted =
          !wasAlreadyCourseComplete &&
          !!course &&
          course.lessons.every((l) => updatedCompleted.includes(l.slug));

        const today = new Date().toISOString().split("T")[0];
        const profileRef = adminDb.collection("profiles").doc(user.uid);
        const dailyRef = profileRef.collection("dailyActivity").doc(today);

        // Single batch — one round trip instead of 4-6 sequential awaits
        const batch = adminDb.batch();

        batch.set(courseRef, {
          courseSlug,
          lastLessonSlug: lessonSlug,
          completedLessons: FieldValue.arrayUnion(lessonSlug),
          lastAccessedAt: FieldValue.serverTimestamp(),
          ...(courseCompleted ? { completedAt: FieldValue.serverTimestamp() } : {}),
        }, { merge: true });

        batch.set(profileRef, {
          xp: FieldValue.increment(courseCompleted ? 250 : 50),
          completedLessons: FieldValue.increment(1),
          ...(courseCompleted ? { completedCourses: FieldValue.increment(1) } : {}),
        }, { merge: true });

        batch.set(dailyRef, {
          lessonsCompleted: FieldValue.increment(1),
          date: today,
        }, { merge: true });

        await batch.commit();

        return NextResponse.json({
          ok: true,
          message: courseCompleted ? "Course completed!" : "Lesson completed",
          xpEarned: courseCompleted ? 250 : 50,
          courseCompleted,
        });
      } else {
        // Just update last accessed — single lightweight write
        await courseRef.set({
          lastAccessedAt: FieldValue.serverTimestamp(),
          lastLessonSlug: lessonSlug,
        }, { merge: true });

        return NextResponse.json({
          ok: true,
          message: "Lesson re-completed",
          xpEarned: 0,
          courseCompleted: false,
        });
      }
    }
    
    return NextResponse.json({ error: "Invalid action" }, { status: 400 });
    
  } catch (error) {
    return NextResponse.json({ error: (error as Error).message }, { status: 500 });
  }
}
