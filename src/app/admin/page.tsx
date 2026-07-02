import { redirect } from "next/navigation";
import Navbar from "@/components/Navbar";
import { adminDb } from "@/lib/firebase/admin";
import { getUser } from "@/lib/auth-server";
import { isAdminUser, OWNER_EMAIL } from "@/lib/admin";
import { getSections } from "@/data/courses/ielts-curriculum.server";
import AdminDashboardClient from "./AdminDashboardClient";

export const dynamic = "force-dynamic";

export default async function AdminPage() {
  const user = await getUser();
  if (!isAdminUser(user)) redirect("/home");

  const [profilesC, sessionsC, feedbackC, feedbackSnap] = await Promise.all([
    adminDb.collection("profiles").count().get(),
    adminDb.collection("practice_sessions").count().get(),
    adminDb.collection("feedback").count().get(),
    adminDb.collection("feedback").orderBy("created_at", "desc").limit(100).get(), // larger limit for better filtering
  ]);

  const feedbackList = feedbackSnap.docs.map((d) => {
    const x = d.data() as Record<string, unknown>;
    return {
      id: d.id,
      category: typeof x.category === "string" ? x.category : "other",
      note: typeof x.note === "string" ? x.note : "",
      user_email: typeof x.user_email === "string" ? x.user_email : null,
      route: typeof x.route === "string" ? x.route : null,
      created_at: typeof x.created_at === "string" ? x.created_at : undefined,
    };
  });

  const sections = await getSections();
  const courseCount = sections.reduce((a, s) => a + s.courses.length, 0);
  const lessonCount = sections.reduce((a, s) => a + s.courses.reduce((b, c) => b + c.lessons.length, 0), 0);

  return (
    <div className="min-h-screen bg-background text-foreground">
      <Navbar />
      {/* Maximum space layout: max-w-7xl with reduced compact paddings */}
      <main className="mx-auto w-full max-w-7xl space-y-5 p-4 pb-20 md:p-6 max-md:p-3 max-md:pb-20">
        <AdminDashboardClient
          initialUsers={profilesC.data().count}
          initialSessions={sessionsC.data().count}
          initialFeedback={feedbackC.data().count}
          feedbackList={feedbackList}
          courseCount={courseCount}
          lessonCount={lessonCount}
          ownerEmail={OWNER_EMAIL}
        />
      </main>
    </div>
  );
}
