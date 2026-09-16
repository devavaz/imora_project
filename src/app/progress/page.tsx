import Link from "next/link";
import type { Metadata } from "next";
import Navbar from "@/components/Navbar";
import { PageHeader, PageShell } from "@/components/PageShell";
import { getUser } from "@/lib/auth-server";
import {
  getAttemptCounts,
  getAttemptsPage,
  type AttemptCounts,
  type AttemptsPage,
} from "@/lib/progress/attempts";
import AttemptsList from "./attempts-list";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Your progress",
  description: "Review your completed IELTS tests and drills, skill by skill.",
};

const INITIAL_MODULE = "reading" as const;

/**
 * Server shell: verify the __session cookie and run the first page's queries
 * here, so the HTML already carries the reader's history. Before this the page
 * was client-only and gated on `onIdTokenChanged`, which meant the Firebase SDK
 * boot and a session sync sat in front of the first request — and the empty
 * state was what filled that gap.
 */
export default async function ProgressPage() {
  const user = await getUser();

  let initialPage: AttemptsPage | null = null;
  let initialCounts: AttemptCounts | null = null;

  if (user) {
    try {
      [initialPage, initialCounts] = await Promise.all([
        getAttemptsPage(user.uid, INITIAL_MODULE),
        getAttemptCounts(user.uid),
      ]);
    } catch (err) {
      console.error("progress SSR load failed:", err);
      // Client recovers via /api/progress/attempts, behind the skeleton.
    }
  }

  return (
    <div className="min-h-screen bg-background text-foreground">
      <Navbar />
      <PageShell as="main">
        <PageHeader
          title="Your progress"
          description="Review your completed tests, skill by skill."
        />

        {user ? (
          <AttemptsList
            initialModule={INITIAL_MODULE}
            initialPage={initialPage}
            initialCounts={initialCounts}
          />
        ) : (
          <div className="rounded-lg border border-dashed border-border px-6 py-14 text-center">
            <p className="text-sm font-semibold text-foreground">Sign in to see your progress</p>
            <p className="mt-0.5 text-xs text-muted-foreground">
              Your attempts are saved to your account.
            </p>
            <Link
              href="/login"
              className="btn-solid btn-solid-sm mt-4 inline-flex items-center gap-1.5 px-3.5 text-xs font-bold"
            >
              Sign in
            </Link>
          </div>
        )}
      </PageShell>
    </div>
  );
}
