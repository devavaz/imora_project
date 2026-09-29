import type { Metadata } from "next";

import Navbar from "@/components/Navbar";
import { PageShell } from "@/components/PageShell";
import { ProPreviewLock } from "@/components/ProPreviewLock";
import { UniversityList } from "@/components/admission/UniversityList";
import { UniversitiesHero } from "@/components/admission/universities-hero";
import {
  getUniversitiesWithDeadlines,
  getUniversityStats,
} from "@/lib/content/universities";
import { todayIso } from "@/lib/admission/university-deadline";
import { canUseProFeature } from "@/lib/pro/session";

/**
 * Indexing follows the corpus, not a comment.
 *
 * The page stayed `noindex` while the list ran on `universities-mock.ts`,
 * whose figures are invented — indexing them would publish invented tuition
 * and deadlines as fact. That used to be a hand-set flag with a note saying
 * "flip this the day the researched corpus lands"; it is read from the loader
 * now, so the day `npm run uni:index` writes its first record is the day the
 * page becomes indexable, and nobody has to remember.
 */
export function generateMetadata(): Metadata {
  const { universities, countries, source } = getUniversityStats();
  return {
    title: "Universities — Admission Center",
    description:
      source === "sample"
        ? "Browse universities by IELTS band — entry requirement, tuition and next application deadline in one comparable list."
        : `Entry band, tuition and the next application deadline for bachelor's and master's entry at ${universities} universities across ${countries} countries — every figure cited to the university's own page.`,
    alternates: { canonical: "https://imora.uz/admission/universities" },
    robots: source === "sample" ? { index: false, follow: false } : undefined,
  };
}

/**
 * Rendered per request: the list is Pro-only, so the page reads the session
 * cookie. It used to be revalidated hourly and cost nothing to serve; that
 * ended with the gate. `setDeadlineOverride` still drops the cached read.
 */
const PREVIEW_ROWS = 6;

export default async function UniversitiesPage() {
  const { rows, source } = await getUniversitiesWithDeadlines();
  const stats = getUniversityStats();
  /* Computed here, not in the client component: a date read in the browser
     can disagree with the one the HTML was rendered with, which is a
     hydration mismatch. */
  const today = todayIso();

  return (
    <div className="min-h-screen bg-background text-foreground">
      <Navbar />
      <PageShell as="main">
        <UniversitiesHero universities={stats.universities} countries={stats.countries} />
        {(await canUseProFeature()) ? (
          <UniversityList universities={rows} sample={source === "sample"} today={today} />
        ) : (
          <ProPreviewLock
            title="The universities list is Pro"
            description="Entry band, tuition and the next application deadline for every university, in one comparable list."
          >
            <UniversityList universities={rows.slice(0, PREVIEW_ROWS)} sample={source === "sample"} today={today} />
          </ProPreviewLock>
        )}
      </PageShell>
    </div>
  );
}
