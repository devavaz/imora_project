import Navbar from "@/components/Navbar";
import { PageShell } from "@/components/PageShell";
import { ProfileSkeleton } from "./profile-skeleton";

/**
 * Route fallback for /profile. Same shell the page renders itself into
 * (the shell's default column at `md:px-6`), and the body is
 * `ProfileSkeleton` —
 * the page's own loading state — rather than a second copy that drifts from
 * it. Nothing is drawn outside the skeleton: identity and progress are one
 * card now, and a separate header block here would be a second copy of a
 * layout the page no longer has.
 */
export default function ProfileLoading() {
  return (
    <div className="min-h-screen bg-background text-foreground">
      <Navbar />

      <PageShell as="main" className="space-y-4 px-4 md:px-6">
        <ProfileSkeleton />
      </PageShell>
    </div>
  );
}
