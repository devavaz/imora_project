"use client";

import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import CalendarPlanner from "@/components/CalendarPlanner";

export default function StudyPlannerPage() {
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
