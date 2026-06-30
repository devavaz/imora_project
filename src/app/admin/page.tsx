import { redirect } from "next/navigation";
import Navbar from "@/components/Navbar";
import { adminDb } from "@/lib/firebase/admin";
import { getUser } from "@/lib/auth-server";
import { isAdminUser, OWNER_EMAIL } from "@/lib/admin";
import CambridgeImagesManager from "./CambridgeImagesManager";
import ListeningPromptCard from "./ListeningPromptCard";
import { getSections } from "@/data/courses/ielts-curriculum.server";
import {
  ShieldCheck,
  UsersThree,
  ListChecks,
  ChatText,
  GraduationCap,
  BookOpen,
} from "@phosphor-icons/react/dist/ssr";

export const dynamic = "force-dynamic";

const CAT_TONE: Record<string, string> = {
  bug: "bg-red-50 text-red-700 ring-red-200/70",
  ui_bug: "bg-red-50 text-red-700 ring-red-200/70",
  idea: "bg-blue-50 text-blue-700 ring-blue-200/70",
  praise: "bg-emerald-50 text-emerald-700 ring-emerald-200/70",
  wrong_answer: "bg-amber-50 text-amber-700 ring-amber-200/70",
  bad_explanation: "bg-amber-50 text-amber-700 ring-amber-200/70",
  typo: "bg-amber-50 text-amber-700 ring-amber-200/70",
  other: "bg-secondary text-muted-foreground ring-border",
};

function timeAgo(iso?: string): string {
  if (!iso) return "";
  const mins = Math.floor((Date.now() - new Date(iso).getTime()) / 60000);
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins}m ago`;
  const h = Math.floor(mins / 60);
  if (h < 24) return `${h}h ago`;
  return `${Math.floor(h / 24)}d ago`;
}

export default async function AdminPage() {
  const user = await getUser();
  if (!isAdminUser(user)) redirect("/home");

  const [profilesC, sessionsC, feedbackC, feedbackSnap] = await Promise.all([
    adminDb.collection("profiles").count().get(),
    adminDb.collection("practice_sessions").count().get(),
    adminDb.collection("feedback").count().get(),
    adminDb.collection("feedback").orderBy("created_at", "desc").limit(30).get(),
  ]);

  const feedback = feedbackSnap.docs.map((d) => {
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

  const stats = [
    { icon: UsersThree, tint: "text-blue-500", value: profilesC.data().count, label: "Users" },
    { icon: ListChecks, tint: "text-primary", value: sessionsC.data().count, label: "Practice sessions" },
    { icon: ChatText, tint: "text-coral", value: feedbackC.data().count, label: "Feedback" },
    { icon: GraduationCap, tint: "text-emerald-500", value: courseCount, label: "Courses" },
    { icon: BookOpen, tint: "text-violet-500", value: lessonCount, label: "Lessons" },
  ];

  return (
    <div className="min-h-screen bg-background text-foreground">
      <Navbar />
      <main className="mx-auto w-full max-w-5xl space-y-6 p-6 pb-24 md:p-8 max-md:p-4 max-md:pb-28">
        <div>
          <div className="mb-1 flex items-center gap-2 text-foreground/70">
            <ShieldCheck size={15} weight="duotone" />
            <span className="text-[10px] font-semibold uppercase tracking-widest">Admin · {OWNER_EMAIL}</span>
          </div>
          <h1 className="text-2xl font-semibold tracking-tight text-foreground">Dashboard</h1>
          <p className="mt-0.5 text-xs text-muted-foreground">Owner-only overview of usage and feedback.</p>
        </div>

        {/* Overview */}
        <div className="grid grid-cols-5 gap-3 max-md:grid-cols-2">
          {stats.map((s) => {
            const Icon = s.icon;
            return (
              <div key={s.label} className="rounded-2xl border border-border bg-card p-4">
                <Icon size={18} weight="duotone" className={s.tint} />
                <p className="mt-2 text-2xl font-black tabular-nums text-foreground">{s.value}</p>
                <p className="text-[10px] text-muted-foreground">{s.label}</p>
              </div>
            );
          })}
        </div>

        {/* Feedback inbox */}
        <div className="overflow-hidden rounded-2xl border border-border bg-card">
          <div className="flex items-center justify-between border-b border-border/50 px-5 py-3">
            <span className="text-sm font-bold text-foreground">Feedback</span>
            <span className="text-[11px] text-muted-foreground">{feedback.length} most recent</span>
          </div>
          {feedback.length === 0 ? (
            <p className="px-5 py-10 text-center text-sm text-muted-foreground">No feedback yet.</p>
          ) : (
            <div className="divide-y divide-border/50">
              {feedback.map((f) => (
                <div key={f.id} className="flex items-start gap-3 px-5 py-3">
                  <span className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide ring-1 ${CAT_TONE[f.category] ?? CAT_TONE.other}`}>
                    {f.category.replace(/_/g, " ")}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm text-foreground">{f.note}</p>
                    <p className="mt-0.5 text-[11px] text-muted-foreground">
                      {f.user_email ?? "anonymous"}
                      {f.route ? ` · ${f.route}` : ""}
                    </p>
                  </div>
                  <span className="w-14 shrink-0 text-right font-mono text-[10px] text-muted-foreground">{timeAgo(f.created_at)}</span>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Listening drill generator — copy-paste prompts for the CLI */}
        <ListeningPromptCard />

        {/* Cambridge test images */}
        <CambridgeImagesManager />
      </main>
    </div>
  );
}
