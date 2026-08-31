"use client";

import type { ReactNode } from "react";
import Navbar from "@/components/Navbar";
import { ProPaywall } from "@/components/ProPaywall";
import { LoadingPane } from "@/components/ui/spinner";
import { usePro } from "@/hooks/usePro";
import { canAccess } from "@/lib/pro/access";

interface ProExamGateProps {
  /** True when this pack is the free sample for its category. */
  isFreeContent: boolean;
  /**
   * When set, used instead of `isPro || isFreeContent`. Admission packages
   * need this — 1-month Pro is Pro, but still outside the 6-month exclusive.
   */
  allowed?: boolean;
  children: ReactNode;
  /** Optional skill label for the paywall copy. */
  skillLabel?: string;
  title?: string;
  description?: string;
  freeHint?: string;
}

/**
 * Blocks non-Pro users from paid exam packs. Free sample packs always open.
 * Shows a soft loading state while the profile query settles so we don't flash
 * the paywall for Pro users.
 */
export function ProExamGate({
  isFreeContent,
  allowed,
  children,
  skillLabel = "this test",
  title,
  description,
  freeHint,
}: ProExamGateProps) {
  const { isPro, loading } = usePro();
  const open = allowed !== undefined ? allowed : canAccess(isPro, isFreeContent);

  if (open) {
    return <>{children}</>;
  }

  // Still resolving profile — keep layout empty rather than a false paywall.
  if (loading) {
    return (
      <div className="pane-full min-h-screen w-full bg-background">
        <LoadingPane className="min-h-screen" message="Checking your access…" />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background text-foreground">
      <Navbar />
      <div className="pane-content">
        <ProPaywall
          variant="page"
          className="min-h-screen"
          title={
            title ??
            (skillLabel.includes("course") || skillLabel.includes("lesson")
              ? "Unlock this course"
              : "Unlock the full exam library")
          }
          description={
            description ??
            (skillLabel.includes("course") || skillLabel.includes("lesson")
              ? "This course is included with Imora Pro. Free accounts get one course from each skill — upgrade for the full curriculum."
              : `This ${skillLabel} is included with Imora Pro. Free accounts get one full test from every category — upgrade for unlimited practice.`)
          }
          freeHint={
            freeHint ??
            (skillLabel.includes("course") || skillLabel.includes("lesson")
              ? "Free: 1 course per skill · Pro: full curriculum"
              : "Free: 1 full test per category · Pro: every paper, every skill")
          }
        />
      </div>
    </div>
  );
}
