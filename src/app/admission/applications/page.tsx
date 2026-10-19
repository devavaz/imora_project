import type { Metadata } from "next";

import Navbar from "@/components/Navbar";
import { PageShell } from "@/components/PageShell";
import { ApplicationsBoard } from "@/components/admission/applications/ApplicationsBoard";
import { getUniversitiesWithDeadlines } from "@/lib/content/universities";
import { todayIso, withNextDeadline } from "@/lib/admission/university-deadline";
import { buildCareerIndex } from "@/lib/admission/careers";

import { SITE_URL } from "@/lib/seo";
export const metadata: Metadata = {
  title: "My Applications — Admission",
  description:
    "Pick up to ten universities, see every deadline on one timeline, track each application's checklist and talk it through with a mentor.",
  alternates: { canonical: `${SITE_URL}/admission/applications` },
  /* A personal workspace: nothing on it is the same for two readers. */
  robots: { index: false, follow: true },
};

/**
 * Same data and the same hour of revalidation as `/admission/universities`:
 * the board needs the whole corpus in the browser to search and add from, and
 * the student's own list is read client-side, so nothing here is per-request.
 */
export const revalidate = 3600;

export default async function ApplicationsPage() {
  const { rows: researched, source } = await getUniversitiesWithDeadlines();
  const today = todayIso();
  /* Every row carries the date it can still be applied by — the next open
     round, or next year's expected one — so nothing on the board is a dead
     "passed". See `withNextDeadline`. */
  const rows = researched.map((r) => withNextDeadline(r, today));
  const careers = buildCareerIndex(rows);

  return (
    <div className="min-h-screen bg-background text-foreground">
      <Navbar />
      {/* `overflow-visible` so the mentor panel can stick: the shell's own
          `overflow-y-auto` makes it the scroll box sticky measures against,
          and that box never scrolls — the window does. */}
      <PageShell as="main" className="overflow-visible">
        <ApplicationsBoard rows={rows} careers={careers} today={today} sample={source === "sample"} />
      </PageShell>
    </div>
  );
}
