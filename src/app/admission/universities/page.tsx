import type { Metadata } from "next";

import Navbar from "@/components/Navbar";
import { PageShell } from "@/components/PageShell";
import { UniversityList } from "@/components/admission/UniversityList";
import { getUniversities, getUniversityStats } from "@/lib/content/universities";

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

export default function UniversitiesPage() {
  const { rows, source } = getUniversities();

  return (
    <div className="min-h-screen bg-background text-foreground">
      <Navbar />
      <PageShell as="main">
        <UniversityList universities={rows} sample={source === "sample"} />
      </PageShell>
    </div>
  );
}
