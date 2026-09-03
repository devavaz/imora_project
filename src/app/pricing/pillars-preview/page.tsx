"use client";

// TEMPORARY preview for the landing redesign passes. Lives under /pricing so
// AuthGate lets it through and proxy.ts does not bounce a signed-in session to
// /home the way it does for "/". Delete once the work is signed off.

import { Pillars } from "@/components/landing/pillars";
import { Showcase } from "@/components/landing/showcase";

export default function LandingPreviewPage() {
  return (
    <div className="imora-landing relative min-h-screen w-screen overflow-x-hidden min-[901px]:-ml-[180px]">
      <Pillars />
      <Showcase />
      <div className="h-24" />
    </div>
  );
}
