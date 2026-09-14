"use client";

// TEMPORARY preview for the landing redesign passes. Lives under /pricing so
// AuthGate lets it through and proxy.ts does not bounce a signed-in session to
// /home the way it does for "/". Delete once the work is signed off.

import { Pillars } from "@/components/landing/pillars";
import { Screens } from "@/components/landing/screens";
import { Showcase } from "@/components/landing/showcase";
import { Testimonials } from "@/components/landing/testimonials";

export default function LandingPreviewPage() {
  return (
    <div className="imora-landing relative min-h-screen w-screen overflow-x-hidden rail-escape">
      <Pillars />
      {/* The screenshot gallery, in the seam it occupies on the real page —
          directly under the four Pillars cards. */}
      <Screens />
      <Testimonials />
      <Showcase />
      <div className="h-24" />
    </div>
  );
}
