"use client";

// TEMPORARY design preview for the Today's Route card. Lives under /pricing so
// AuthGate lets it through without a session. Delete once the design is signed off.

import { useState } from "react";
import { BookOpen } from "@phosphor-icons/react";
import type { PlanTask } from "@/lib/planner/plan";
import TodayRoute, { type RouteFallback } from "@/app/home/today-route";

const fallback: RouteFallback = {
  key: "reading",
  label: "Reading",
  icon: BookOpen,
  tint: "text-blue-500",
  href: "/drills",
  verb: "Run Reading drills",
  band: 6,
};

const task = (over: Partial<PlanTask> & { id: string; title: string; type: PlanTask["type"] }): PlanTask => ({
  timeEstimate: "20 min",
  href: "/drills",
  ...over,
});

// Titles are written exactly as the planner stores them, so the preview shows
// what taskDisplayTitle() actually does to real data.
const partial: PlanTask[] = [
  task({ id: "1", title: "Reading: Coral reefs", type: "reading", href: "/drills/matching_headings?id=x", done: true, timeEstimate: "20m" }),
  task({ id: "2", title: "Listening: Campus tour", type: "listening", href: "/drills/note_completion?skill=listening", timeEstimate: "15m", count: 10 }),
  task({ id: "3", title: "Writing Task 2: Cambridge 18 Test 2", type: "writing", href: "/tests", timeEstimate: "40m" }),
  task({ id: "4", title: "Vocabulary review", type: "vocab", href: "/vocabulary", timeEstimate: "10m", done: true }),
];

const complete: PlanTask[] = partial.map((t) => ({ ...t, id: `c${t.id}`, done: true }));

const single: PlanTask[] = [partial[1]];

/**
 * The card is presentational — the real one is ticked by `usePlanTaskToggle`,
 * which writes the plan cache and PATCHes the server. The preview keeps the
 * same contract against local state, so clicking a checkbox here shows the
 * design without touching an account that has no such tasks.
 */
function PreviewCard({ label, tasks: initial }: { label: string; tasks: PlanTask[] }) {
  const [tasks, setTasks] = useState(initial);
  return (
    <section>
      <p className="mb-3 text-xs font-black uppercase tracking-wide text-muted">{label}</p>
      <TodayRoute
        loading={false}
        tasks={tasks}
        fallback={fallback}
        targetBand={7.5}
        lastSessionLabel="Reading drill · Matching Headings"
        onToggle={(task, done) =>
          setTasks((prev) => prev.map((t) => (t.id === task.id ? { ...t, done } : t)))
        }
      />
    </section>
  );
}

export default function RoutePreviewPage() {
  return (
    <main className="min-h-screen bg-surface/30 px-6 py-12">
      <div className="mx-auto flex max-w-3xl flex-col gap-10">
        {([
          ["Mid-route — 2 of 4 done", partial],
          ["All done", complete],
          ["Single task (no list)", single],
          ["No plan for today (unchanged fallback)", [] as PlanTask[]],
        ] as [string, PlanTask[]][]).map(([label, tasks]) => (
          <PreviewCard key={label} label={label} tasks={tasks} />
        ))}
      </div>
    </main>
  );
}
