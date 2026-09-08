"use client";

import Navbar from "@/components/Navbar";
import { PageHeader, PageShell } from "@/components/PageShell";
import { ADMISSION_PACKAGES } from "@/data/admission/packages";
import { usePro } from "@/hooks/usePro";
import { AdmissionTabs } from "./admission-tabs";
import { PackageCourseCard } from "./package-course-card";

/**
 * The hub is the packages pane and nothing else. 1-on-1 Strategy used to be a
 * second pane held in `useState` here; it is `/admission/strategy` now, because
 * a surface with a sidebar row has to have a URL for that row to point at —
 * and a pane behind local state cannot be linked to, shared, or landed on.
 *
 * This page is the last one still rendering `AdmissionTabs`, and it renders it
 * as a departures row rather than a tab control: the other two routes stand on
 * their own. See that file for why the row cannot simply go.
 */
export default function AdmissionPage() {
  const { hasAdmission } = usePro();

  return (
    <div className="min-h-screen bg-background text-foreground">
      <Navbar />
      <PageShell as="main" width="wide">
        <PageHeader
          title="Admission"
          description="A focused hub turning IELTS preparation into university applications, scholarships, and consultation planning."
        />

        <AdmissionTabs />

        <div className="grid grid-cols-1 gap-x-6 gap-y-8 pt-2 sm:grid-cols-2 lg:grid-cols-3">
          {ADMISSION_PACKAGES.map((pkg) => (
            <PackageCourseCard key={pkg.slug} pkg={pkg} locked={!hasAdmission} />
          ))}
        </div>
      </PageShell>
    </div>
  );
}
