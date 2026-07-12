"use client";

import type { ReactNode } from "react";
import Navbar from "@/components/Navbar";
import { ProPaywall } from "@/components/ProPaywall";
import { usePro } from "@/hooks/usePro";
import { canAccess } from "@/lib/pro/access";

interface ProExamGateProps {
  /** True when this pack is the free sample for its category. */
  isFreeContent: boolean;
  children: ReactNode;
  /** Optional skill label for the paywall copy. */
  skillLabel?: string;
}

/**
 * Blocks non-Pro users from paid exam packs. Free sample packs always open.
 * Shows a soft loading state while the profile query settles so we don't flash
 * the paywall for Pro users.
 */
export function ProExamGate({
  isFreeContent,
  children,
  skillLabel = "this test",
}: ProExamGateProps) {
  const { isPro, loading } = usePro();

  if (canAccess(isPro, isFreeContent)) {
    return <>{children}</>;
  }

  // Still resolving profile — keep layout empty rather than a false paywall.
  if (loading) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <div className="h-8 w-8 rounded-full border-2 border-brand-primary/30 border-t-brand-primary animate-spin" />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background text-foreground flex">
      <Navbar />
      <div className="flex-1">
        <ProPaywall
          variant="page"
          title="Unlock the full exam library"
          description={`This ${skillLabel} is included with Get9 Pro. Free accounts get one full test from every category — upgrade for unlimited practice.`}
          freeHint="Free: 1 full test per category · Pro: every paper, every skill"
        />
      </div>
    </div>
  );
}
