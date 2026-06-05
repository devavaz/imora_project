import { NextResponse } from "next/server";
export const dynamic = "force-dynamic";
import { adminAuth, adminDb } from "@/lib/firebase/admin";
import { cookies } from "next/headers";
import { getCourse } from "@/lib/courses";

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

export async function GET() {
  const user = await getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  try {
    const snapshot = await adminDb
      .collection("users")
      .doc(user.uid)
      .collection("courses")
      .get();
      
    if (snapshot.empty) {
      return NextResponse.json({ courses: [] });
    }

    const coursesArray = snapshot.docs.map(doc => {
      const data = doc.data();
      const courseDef = getCourse(data.courseSlug);
      const totalCount = courseDef?.lessons.length || 1;
      const completedCount = data.completedLessons?.length || 0;
      const progressPercent = Math.round((completedCount / totalCount) * 100);

      // Return structure easily digestible by Profile Overview Tab
      return {
        courseSlug: data.courseSlug,
        name: courseDef?.title || data.courseSlug,
        progress: progressPercent,
        completedCount,
        totalCount,
        completedLessons: data.completedLessons || []
      };
    });

    return NextResponse.json({ courses: coursesArray });
  } catch (error) {
    return NextResponse.json({ error: (error as Error).message }, { status: 500 });
  }
}
