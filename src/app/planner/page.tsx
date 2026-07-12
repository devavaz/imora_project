"use client";

import dynamic from "next/dynamic";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";

const CalendarPlanner = dynamic(() => import("@/components/CalendarPlanner"), {
  ssr: false,
  loading: () => (
    <div className="h-[480px] w-full animate-pulse rounded-xl bg-muted/40" />
  ),
});

export default function PlannerPage() {
  return (
    <div className="min-h-screen bg-background text-foreground flex flex-col">
      <Navbar />

      <main className="mx-auto flex-1 max-w-[1200px] w-full px-8 pt-6 pb-24 max-md:px-4 max-md:pt-4 max-md:pb-28">
        <CalendarPlanner />
      </main>

      <Footer />
    </div>
  );
}
