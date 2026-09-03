"use client";

import { useState } from "react";
import {
  GraduationCap,
  Package,
  UserCheck,
  type LucideIcon,
} from "lucide-react";

import Navbar from "@/components/Navbar";
import { PageHeader, PageShell } from "@/components/PageShell";
import { SegmentedTabs } from "@/components/PageTabs";
import { ADMISSION_PACKAGES } from "@/data/admission/packages";
import { usePro } from "@/hooks/usePro";
import { PackageCourseCard } from "./package-course-card";
import { StrategyPanel } from "./strategy-panel";

type TabId = "packages" | "strategy";

const TABS: Array<{ id: TabId; label: string; icon: LucideIcon }> = [
  { id: "packages", label: "Package Courses", icon: Package },
  { id: "strategy", label: "1-on-1 Strategy", icon: UserCheck },
];

export default function AdmissionPage() {
  const [activeTab, setActiveTab] = useState<TabId>("packages");
  const { hasAdmission } = usePro();

  return (
    <div className="min-h-screen bg-background text-foreground">
      <Navbar />
      <PageShell as="main" width="wide">
        <PageHeader
          title="Admission"
          description="A focused hub turning IELTS preparation into university applications, scholarships, and consultation planning."
        />

        {/* Universities is a link, not a tab pane: it is still a Coming Soon
            shell on its own route. It sits here because it lost its sidebar
            row — two Admission rows in a 180px rail pushed Job Map below the
            fold, and a permanent rail slot is too much to spend on a page with
            no content behind it. When the browser ships, this can become a
            real pane or take its rail row back. */}
        <SegmentedTabs
          items={[
            ...TABS.map((tab) => ({
              key: tab.id,
              label: tab.label,
              icon: tab.icon,
            })),
            {
              key: "universities",
              label: "Universities",
              icon: GraduationCap,
              href: "/admission/universities",
              badge: (
                <span className="tag !text-[9px] uppercase text-amber-600">
                  Soon
                </span>
              ),
            },
          ]}
          active={activeTab}
          onSelect={(id) => setActiveTab(id as TabId)}
        />

        {activeTab === "packages" ? (
          <div className="grid grid-cols-1 gap-x-6 gap-y-8 pt-2 sm:grid-cols-2 lg:grid-cols-3">
            {ADMISSION_PACKAGES.map((pkg) => (
              <PackageCourseCard
                key={pkg.slug}
                pkg={pkg}
                locked={!hasAdmission}
              />
            ))}
          </div>
        ) : (
          <StrategyPanel />
        )}
      </PageShell>
    </div>
  );
}
