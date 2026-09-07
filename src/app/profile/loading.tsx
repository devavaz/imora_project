import Navbar from "@/components/Navbar";
import { PageShell } from "@/components/PageShell";
import { ProfileSkeleton } from "./profile-skeleton";

/**
 * Route fallback for /profile. Same shell the page renders itself into
 * (`PageShell width="wide"`, `space-y-0`) and the same identity header, so the
 * only thing that changes on hydrate is the content of the cards. The body is
 * `ProfileSkeleton` — the page's own loading state — rather than a second copy
 * that drifts from it.
 */
export default function ProfileLoading() {
  return (
    <div className="min-h-screen bg-background text-foreground">
      <Navbar />

      <PageShell as="main" width="wide" className="space-y-0">
        <div className="mb-6 flex items-center gap-4 max-md:mb-5">
          <div className="h-12 w-12 rounded-2xl skeleton max-md:h-11 max-md:w-11 max-md:rounded-lg" />
          <div className="space-y-2">
            <div className="h-6 w-40 rounded-lg skeleton" />
            <div className="h-4 w-48 rounded skeleton" />
          </div>
        </div>

        <ProfileSkeleton />
      </PageShell>
    </div>
  );
}
