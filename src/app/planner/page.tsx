"use client";

import dynamic from "next/dynamic";
import Navbar from "@/components/Navbar";
import { PageShell } from "@/components/PageShell";

const CalendarPlanner = dynamic(() => import("@/components/CalendarPlanner"), {
  ssr: false,
});

export default function PlannerPage() {
  return (
    <div className="min-h-screen bg-background text-foreground flex-col flex-col">
      <Navbar />

      <PageShell as="main" width="wide">
        <CalendarPlanner />
      </PageShell>
    </div>
  );
}
