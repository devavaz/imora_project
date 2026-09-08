import Navbar from "@/components/Navbar";
import { PAGE_SHELL_WIDE_CLASS } from "@/components/PageShell";
import { PlannerSkeleton } from "@/components/planner/planner-skeleton";

/** Same shell the planner page renders into, with the planner's own skeleton. */
export default function PlannerLoading() {
  return (
    <div className="min-h-screen bg-background text-foreground flex-col">
      <Navbar />
      <div className={PAGE_SHELL_WIDE_CLASS}>
        <PlannerSkeleton />
      </div>
    </div>
  );
}
