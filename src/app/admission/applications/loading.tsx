import Navbar from "@/components/Navbar";
import { PAGE_SHELL_WIDE_CLASS } from "@/components/PageShell";
import { ApplicationsSkeleton } from "@/components/admission/applications/ApplicationsSkeleton";

/**
 * Without this file the route fell through to `/admission/loading.tsx`, which
 * draws the hub's poster grid — ten 3:4 boards that became a list and a
 * checklist on arrival. Same column as the page (`width="wide"`).
 */
export default function ApplicationsLoading() {
  return (
    <div className="min-h-screen bg-background text-foreground">
      <Navbar />
      <div className={PAGE_SHELL_WIDE_CLASS}>
        <ApplicationsSkeleton />
      </div>
    </div>
  );
}
