"use client";

import { useState } from "react";
import {
  LayoutGrid,
  MapPin,
  GraduationCap,
  ClipboardCheck,
  Sparkles,
  type LucideIcon,
} from "lucide-react";

import Navbar from "@/components/Navbar";
import { PageHeader, PageShell } from "@/components/PageShell";
import { cn } from "@/lib/utils";

type TabId = "all" | "roadmaps" | "masterclasses" | "checklist" | "scholarships";

const TABS: Array<{ id: TabId; label: string; icon: LucideIcon }> = [
  { id: "all", label: "Overview", icon: LayoutGrid },
  { id: "roadmaps", label: "Country Roadmaps", icon: MapPin },
  { id: "masterclasses", label: "Masterclasses", icon: GraduationCap },
  { id: "checklist", label: "Checklist", icon: ClipboardCheck },
  { id: "scholarships", label: "Scholarships & Consultation", icon: Sparkles },
];

export default function AdmissionPage() {
  const [activeTab, setActiveTab] = useState<TabId>("all");

  return (
    <div className="min-h-screen bg-background text-foreground">
      <Navbar />
      <PageShell as="main" className="max-w-6xl space-y-6">
        <PageHeader
          title="Admission"
          description="A focused hub turning IELTS preparation into university applications, scholarships, and consultation planning."
        />

        {/* Category Tabs */}
        <div className="flex flex-wrap gap-1 rounded-lg border border-border p-1 w-fit">
          {TABS.map((tab) => {
            const isActive = activeTab === tab.id;
            const Icon = tab.icon;
            return (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={cn(
                  "text-sm font-semibold tracking-tight transition-all px-4 py-2 rounded-md cursor-pointer outline-none flex items-center gap-2",
                  isActive
                    ? "bg-card text-foreground shadow-2xs ring-1 ring-black/[0.03]"
                    : "text-foreground hover:bg-surface",
                )}
              >
                <Icon className="h-4 w-4 shrink-0" strokeWidth={1.75} />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>
      </PageShell>
    </div>
  );
}
