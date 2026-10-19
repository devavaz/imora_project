import type { Metadata } from "next";

import Navbar from "@/components/Navbar";
import { PageShell } from "@/components/PageShell";
import { UniversitiesGate } from "@/components/admission/UniversitiesGate";
import { UniversitiesHero } from "@/components/admission/universities-hero";
import { getUniversityListRows, getUniversityStats } from "@/lib/content/universities";
import { todayIso } from "@/lib/admission/university-deadline";

import { SITE_URL } from "@/lib/seo";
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
    alternates: { canonical: `${SITE_URL}/admission/universities` },
    robots: source === "sample" ? { index: false, follow: false } : undefined,
  };
}

/**
 * Static, regenerated hourly. The list is Pro-only, and this used to read the
 * session cookie to decide — which made every visit a server render that
 * shipped all ~550 rows with their citations (~1.2 MB of JSON) and showed
 * `loading.tsx` first, on every open, because the client router does not keep
 * a dynamic page between navigations.
 *
 * Nothing here depends on who is asking any more. The page carries the hero
 * and the free preview (the first `PREVIEW_ROWS` rows, trimmed); a Pro
 * reader's full list is fetched by `UniversitiesGate` from
 * `/api/admission/universities`, which runs the same `canUseProFeature()`
 * gate. So the full list never enters the static HTML or RSC payload. Do not
 * call `cookies()` / `getUser()` / `canUseProFeature()` from here: that makes
 * the page dynamic again.
 *
 * Deadline overrides reach the preview through the hourly revalidate and the
 * `revalidatePath` in `setDeadlineOverride`; the Pro list reads them per
 * request through the API.
 */
export const revalidate = 3600;

const PREVIEW_ROWS = 6;

export default async function UniversitiesPage() {
  const { rows, source } = await getUniversityListRows();
  const stats = getUniversityStats();
  /* Computed here, not in the client component: a date read in the browser
     can disagree with the one the HTML was rendered with, which is a
     hydration mismatch. The full list gets its own from the API. */
  const today = todayIso();

  return (
    <div className="min-h-screen bg-background text-foreground">
      <Navbar />
      <PageShell as="main">
        <UniversitiesHero universities={stats.universities} countries={stats.countries} />
        <UniversitiesGate
          preview={rows.slice(0, PREVIEW_ROWS)}
          sample={source === "sample"}
          today={today}
        />
      </PageShell>
    </div>
  );
}
