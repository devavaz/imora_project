import type { Metadata } from "next";

import Navbar from "@/components/Navbar";
import { PageHeader, PageShell } from "@/components/PageShell";
import { StrategyPanel } from "../strategy-panel";

import { SITE_URL } from "@/lib/seo";
export const metadata: Metadata = {
  title: "1-on-1 Strategy — Admission",
  description:
    "Book a consultant: a university shortlist that fits your band and budget, a written plan with real dates, and an answer to whatever is stuck.",
  alternates: { canonical: `${SITE_URL}/admission/strategy` },
};

/**
 * The strategy pane, promoted out of the hub's `useState` and onto its own
 * route so the sidebar row has something to point at. A server component: the
 * panel is the only client half, and it already carries its own Pro gate.
 *
 * It wears no tab strip. A route with its own sidebar row and its own URL is
 * not a pane, and a strip that highlights the page you are already standing on
 * spends the width above the fold restating the rail. The hub keeps the strip
 * — below 901px there is no rail, so `/admission` is the door to this page and
 * to Universities, and the bottom bar's Admission row lands there.
 */
export default function AdmissionStrategyPage() {
  return (
    <div className="min-h-screen bg-background text-foreground">
      <Navbar />
      <PageShell as="main" width="wide">
        <PageHeader
          title="1-on-1 Strategy"
          description="One call with a consultant who has been through it — a shortlist, a plan with dates, and the question you keep putting off."
        />

        <StrategyPanel />
      </PageShell>
    </div>
  );
}
