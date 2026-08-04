"use client";

import { useState } from "react";
import {
  Package,
  UserCheck,
  Compass,
  type LucideIcon,
} from "lucide-react";

import Navbar from "@/components/Navbar";
import { PageHeader, PageShell } from "@/components/PageShell";
import { SegmentedTabs } from "@/components/PageTabs";
import { ADMISSION_PACKAGES } from "@/data/admission/packages";
import { PackageCourseCard } from "./package-course-card";
import { StrategyPanel } from "./strategy-panel";

type TabId = "roadmap" | "packages" | "strategy";

const TABS: Array<{ id: TabId; label: string; icon: LucideIcon }> = [
  { id: "roadmap", label: "Admission Roadmap", icon: Compass },
  { id: "packages", label: "Package Courses", icon: Package },
  { id: "strategy", label: "1-on-1 Strategy", icon: UserCheck },
];

export default function AdmissionPage() {
  const [activeTab, setActiveTab] = useState<TabId>("roadmap");

  return (
    <div className="min-h-screen bg-background text-foreground">
      <Navbar />
      <PageShell as="main" width="wide">
        <PageHeader
          title="Admission"
          description="A focused hub turning IELTS preparation into university applications, scholarships, and consultation planning."
        />

        <SegmentedTabs
          items={TABS.map((tab) => ({
            key: tab.id,
            label: tab.label,
            icon: tab.icon,
          }))}
          active={activeTab}
          onSelect={(id) => setActiveTab(id as TabId)}
        />

        {activeTab === "packages" ? (
          <div className="grid grid-cols-1 gap-x-5 gap-y-8 pt-2 sm:grid-cols-2 lg:grid-cols-3">
            {ADMISSION_PACKAGES.map((pkg) => (
              <PackageCourseCard key={pkg.slug} pkg={pkg} />
            ))}
          </div>
        ) : activeTab === "strategy" ? (
          <StrategyPanel />
        ) : (
          <div className="rounded-xl border border-dashed border-border bg-secondary/20 px-6 py-14 text-center">
            <p className="text-sm font-medium text-foreground">
              {TABS.find((t) => t.id === activeTab)?.label}
            </p>
            <p className="mt-1 text-xs text-muted-foreground">
              Explore university roadmaps, scholarship guides, and preparation requirements.
            </p>
          </div>
        )}
      </PageShell>
    </div>
  );
}
